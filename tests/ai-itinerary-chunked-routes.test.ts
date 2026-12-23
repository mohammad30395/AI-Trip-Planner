import { auth } from "@clerk/nextjs/server"
import { afterEach, describe, expect, test, vi } from "vitest"

vi.mock("@clerk/nextjs/server", () => ({
  auth: {
    protect: vi.fn(),
  },
}))

vi.mock("@/lib/ai/provider-pool", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ai/provider-pool")>(
    "@/lib/ai/provider-pool"
  )

  return {
    ...actual,
    runPooledJsonCompletion: vi.fn(),
  }
})

import {
  maxDuration as chunkMaxDuration,
  POST as postChunk,
} from "@/app/api/ai-itinerary/chunk/route"
import {
  maxDuration as outlineMaxDuration,
  POST as postOutline,
} from "@/app/api/ai-itinerary/outline/route"
import type { ItineraryDay } from "@/lib/ai/contract"
import type {
  ItineraryDayOutline,
  ItineraryOutlineResponse,
} from "@/lib/ai/itinerary-chunks"
import {
  ProviderPoolError,
  runPooledJsonCompletion,
  type PoolAggregateErrorCode,
} from "@/lib/ai/provider-pool"

function clerkAuth(hasPremium = false) {
  return {
    userId: "user_chunk_test",
    has: vi.fn(() => hasPremium),
  } as unknown as Awaited<ReturnType<typeof auth.protect>>
}

function jsonPost(url: string, body: unknown) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

function validRequirements(durationDays = 4) {
  return {
    source: "Dhaka",
    destination: "Tokyo",
    durationDays,
    budgetTier: "mid-range" as const,
    groupSize: 2,
    groupType: "couple" as const,
  }
}

function dayOutline(day: number): ItineraryDayOutline {
  return {
    day,
    theme: `Day ${day} Theme`,
    focusArea: `District ${day}`,
    plannedStops: [`Stop ${day}A`, `Stop ${day}B`],
  }
}

function validOutlinePayload(durationDays = 4): ItineraryOutlineResponse {
  return {
    travelPlan: validRequirements(durationDays),
    summary: "Four well-paced days across Tokyo.",
    hotels: [
      {
        name: "Tokyo Central Stay",
        description: "Convenient base near major rail lines.",
        area: "Marunouchi",
        priceTier: "mid-range",
        estimatedPriceText: "Estimated $160/night",
      },
    ],
    practicalNotes: ["Carry an IC card for metro rides."],
    dayOutlines: Array.from({ length: durationDays }, (_, index) =>
      dayOutline(index + 1)
    ),
  }
}

function validChunkDay(dayNumber: number): ItineraryDay {
  return {
    dayNumber,
    title: `Day ${dayNumber} Exploration`,
    activities: [
      {
        title: `Visit Stop ${dayNumber}A`,
        description: "Explore the landmark during morning hours.",
        timeOfDay: "morning",
        timeWindow: "09:00 - 11:30",
        duration: "2.5 hours",
        estimatedPriceText: "Estimated $10 entry",
        place: {
          kind: "specific_place",
          name: `Stop ${dayNumber}A`,
          addressHint: null,
          areaHint: `District ${dayNumber}`,
          originHint: null,
          destinationHint: null,
        },
      },
    ],
  }
}

afterEach(() => {
  vi.clearAllMocks()
})

describe("chunked itinerary API routes (/outline and /chunk)", () => {
  test("exports maxDuration = 60 on both routes", () => {
    expect(outlineMaxDuration).toBe(60)
    expect(chunkMaxDuration).toBe(60)
  })

  test("enforces Clerk auth.protect() before request parsing or pool execution on both routes", async () => {
    vi.mocked(auth.protect).mockRejectedValueOnce(new Error("Unauthenticated"))

    await expect(
      postOutline(
        jsonPost("http://localhost/api/ai-itinerary/outline", {
          requirements: validRequirements(4),
        })
      )
    ).rejects.toThrow("Unauthenticated")

    vi.mocked(auth.protect).mockRejectedValueOnce(new Error("Unauthenticated"))

    await expect(
      postChunk(
        jsonPost("http://localhost/api/ai-itinerary/chunk", {
          requirements: validRequirements(4),
          startDay: 1,
          endDay: 2,
          chunkIndex: 0,
          dayOutlines: [dayOutline(1), dayOutline(2)],
          usedPlaceNames: [],
        })
      )
    ).rejects.toThrow("Unauthenticated")

    expect(runPooledJsonCompletion).not.toHaveBeenCalled()
  })

  test("rejects durationDays > 10 and >2-day chunk slices with HTTP 400 before calling provider pool", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))

    const outlineRes = await postOutline(
      jsonPost("http://localhost/api/ai-itinerary/outline", {
        requirements: validRequirements(11),
      })
    )
    const outlineBody = await outlineRes.json()

    expect(outlineRes.status).toBe(400)
    expect(outlineBody).toMatchObject({
      ok: false,
      code: "validation_error",
    })

    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))

    const chunkRes = await postChunk(
      jsonPost("http://localhost/api/ai-itinerary/chunk", {
        requirements: validRequirements(6),
        startDay: 1,
        endDay: 3,
        chunkIndex: 0,
        dayOutlines: [dayOutline(1), dayOutline(2), dayOutline(3)],
        usedPlaceNames: [],
      })
    )
    const chunkBody = await chunkRes.json()

    expect(chunkRes.status).toBe(400)
    expect(chunkBody).toMatchObject({
      ok: false,
      code: "validation_error",
    })
    expect(runPooledJsonCompletion).not.toHaveBeenCalled()
  })

  test("routes /outline through runPooledJsonCompletion with preferredProvider='gemini' and strict outline validator", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(true))
    const outlinePayload = validOutlinePayload(4)

    vi.mocked(runPooledJsonCompletion).mockImplementationOnce(
      async (options) => {
        const validation = options.validate(outlinePayload)
        expect(validation.ok).toBe(true)

        const invalidValidation = options.validate({
          ...outlinePayload,
          hotels: [{ ...outlinePayload.hotels[0], lat: 35.68 }],
        })
        expect(invalidValidation.ok).toBe(false)

        return {
          data: outlinePayload,
          provider: "gemini",
          slotId: "gemini",
          model: "gemini-3.5-flash-lite",
          attemptCount: 1,
          failedAttempts: [],
        }
      }
    )

    const request = jsonPost("http://localhost/api/ai-itinerary/outline", {
      requirements: validRequirements(4),
    })
    const response = await postOutline(request)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(runPooledJsonCompletion).toHaveBeenCalledTimes(1)

    const callOptions = vi.mocked(runPooledJsonCompletion).mock.calls[0]?.[0]
    expect(callOptions).toMatchObject({
      taskLabel: "itinerary-outline",
      preferredProvider: "gemini",
      preferredSlotIndex: 0,
      maxOutputTokens: 2_200,
      perAttemptTimeoutMs: 20_000,
      signal: request.signal,
    })

    expect(body).toEqual({
      ok: true,
      outline: outlinePayload,
      providerUsed: "gemini",
      access: { tier: "premium" },
    })
  })

  test("routes /chunk through runPooledJsonCompletion with preferredSlotIndex = chunkIndex + 1 and no pinned provider", async () => {
    for (const [chunkIndex, startDay, endDay, provider] of [
      [0, 1, 2, "groq"],
      [1, 3, 4, "openrouter"],
      [2, 5, 5, "cloudflare"],
    ] as const) {
      vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))

      const expectedDays = Array.from(
        { length: endDay - startDay + 1 },
        (_, offset) => validChunkDay(startDay + offset)
      )

      vi.mocked(runPooledJsonCompletion).mockImplementationOnce(
        async (options) => {
          const validation = options.validate({ days: expectedDays })
          expect(validation.ok).toBe(true)

          return {
            data: { days: expectedDays },
            provider,
            slotId: provider,
            model: `${provider}-model`,
            attemptCount: 1,
            failedAttempts: [],
          }
        }
      )

      const request = jsonPost("http://localhost/api/ai-itinerary/chunk", {
        requirements: validRequirements(5),
        startDay,
        endDay,
        chunkIndex,
        dayOutlines: Array.from(
          { length: endDay - startDay + 1 },
          (_, offset) => dayOutline(startDay + offset)
        ),
        usedPlaceNames: ["Senso-ji"],
      })

      const response = await postChunk(request)
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body).toEqual({
        ok: true,
        days: expectedDays,
        providerUsed: provider,
      })

      const callOptions =
        vi.mocked(runPooledJsonCompletion).mock.calls[chunkIndex]?.[0]
      expect(callOptions).toMatchObject({
        taskLabel: `itinerary-chunk-${startDay}-${endDay}`,
        preferredSlotIndex: chunkIndex + 1,
        maxOutputTokens: 2_400,
        perAttemptTimeoutMs: 20_000,
        signal: request.signal,
      })
      expect(callOptions?.preferredProvider).toBeUndefined()
    }
  })

  test.each([
    ["provider_rate_limited", 429],
    ["provider_timeout", 504],
    ["provider_billing_error", 502],
    ["provider_error", 502],
    ["configuration_error", 500],
  ] as const satisfies ReadonlyArray<readonly [PoolAggregateErrorCode, number]>)(
    "maps ProviderPoolError(%s) to HTTP %i without leaking internal diagnostics or secrets",
    async (poolCode, expectedHttpStatus) => {
      const simulatedPoolError = new ProviderPoolError({
        code: poolCode,
        taskLabel: "secret-check",
        attempts: [
          {
            provider: "gemini",
            slotId: "gemini",
            model: "gemini-3.5-flash-lite",
            status: expectedHttpStatus === 429 ? 429 : 503,
            code:
              expectedHttpStatus === 429
                ? "provider_rate_limited"
                : "provider_server_error",
          },
        ],
      })

      vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
      vi.mocked(runPooledJsonCompletion).mockRejectedValueOnce(
        simulatedPoolError
      )

      const outlineResponse = await postOutline(
        jsonPost("http://localhost/api/ai-itinerary/outline", {
          requirements: validRequirements(2),
        })
      )
      const outlineJson = await outlineResponse.json()

      expect(outlineResponse.status).toBe(expectedHttpStatus)
      expect(outlineJson).toMatchObject({
        ok: false,
        code: poolCode,
      })
      expect(JSON.stringify(outlineJson)).not.toContain("attempts")
      expect(JSON.stringify(outlineJson)).not.toContain("gemini-3.5-flash-lite")

      vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
      vi.mocked(runPooledJsonCompletion).mockRejectedValueOnce(
        simulatedPoolError
      )

      const chunkResponse = await postChunk(
        jsonPost("http://localhost/api/ai-itinerary/chunk", {
          requirements: validRequirements(2),
          startDay: 1,
          endDay: 2,
          chunkIndex: 0,
          dayOutlines: [dayOutline(1), dayOutline(2)],
          usedPlaceNames: [],
        })
      )
      const chunkJson = await chunkResponse.json()

      expect(chunkResponse.status).toBe(expectedHttpStatus)
      expect(chunkJson).toMatchObject({
        ok: false,
        code: poolCode,
      })
      expect(JSON.stringify(chunkJson)).not.toContain("attempts")
    }
  )

  test("sanitizes unexpected non-pool exceptions into a safe 500 response", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runPooledJsonCompletion).mockRejectedValueOnce(
      new Error("Bearer sk-live-secret-token leaked in unexpected crash")
    )

    const response = await postChunk(
      jsonPost("http://localhost/api/ai-itinerary/chunk", {
        requirements: validRequirements(2),
        startDay: 1,
        endDay: 2,
        chunkIndex: 0,
        dayOutlines: [dayOutline(1), dayOutline(2)],
        usedPlaceNames: [],
      })
    )
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body).toEqual({
      ok: false,
      error: "Final itinerary chunk generation failed.",
      code: "provider_error",
    })
    expect(JSON.stringify(body)).not.toContain("sk-live-secret-token")
  })
})
