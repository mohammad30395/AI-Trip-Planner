import { describe, expect, test, vi } from "vitest"

import {
  parseFinalItineraryResponse,
  type ItineraryDay,
} from "@/lib/ai/contract"
import {
  validateItineraryDuration,
  type FinalItineraryRequirements,
} from "@/lib/ai/itinerary"
import type {
  ItineraryDayOutline,
  ItineraryOutlineResponse,
} from "@/lib/ai/itinerary-chunks"
import { toStoredFinalItineraryPayload } from "@/lib/ai/itinerary-storage"
import {
  buildBriefFingerprint,
  createEmptyCheckpoint,
  getCheckpointPreservationNote,
  resolveCheckpointForBrief,
  runChunkedItineraryGeneration,
  type ChunkedGenerationCheckpoint,
  type ChunkedGenerationProgress,
} from "@/components/create-trip/chunked-generation"
import {
  MAX_CREATE_TRIP_DURATION_DAYS,
  MIN_CREATE_TRIP_DURATION_DAYS,
  areRequirementsComplete,
  createTripReducer,
  durationPresetOptions,
  getFinalItineraryRequirements,
  initialCreateTripState,
  validateCurrentStep,
} from "@/components/create-trip/create-trip-flow"

function makeRequirements(durationDays = 10): FinalItineraryRequirements {
  return {
    source: "Dhaka",
    destination: "Tokyo",
    durationDays,
    budgetTier: "mid-range",
    groupSize: 2,
    groupType: "couple",
  }
}

function makeDayOutline(day: number): ItineraryDayOutline {
  return {
    day,
    theme: `Day ${day} Neighborhood Immersion`,
    focusArea: `Zone ${day}`,
    plannedStops: [`Stop ${day}A`, `Stop ${day}B`],
  }
}

function makeOutline(durationDays = 10): ItineraryOutlineResponse {
  return {
    travelPlan: makeRequirements(durationDays),
    summary: "A thoughtfully paced multi-day Tokyo itinerary.",
    hotels: [
      {
        name: "Shinjuku Park Hotel",
        description: "Well-connected mid-range stay near major rail lines.",
        area: "Shinjuku",
        priceTier: "mid-range",
        estimatedPriceText: "Estimated $160-$200/night",
      },
      {
        name: "Ginza Courtyard Inn",
        description: "Quiet central rooms close to dining and subway access.",
        area: "Ginza",
        priceTier: "mid-range",
        estimatedPriceText: "Estimated $175-$220/night",
      },
    ],
    practicalNotes: [
      "Use a reloadable IC card across Tokyo rail and metro lines.",
      "Book timed museum entries ahead of peak weekend hours.",
    ],
    dayOutlines: Array.from({ length: durationDays }, (_, index) =>
      makeDayOutline(index + 1)
    ),
  }
}

function makeChunkDay(dayNumber: number): ItineraryDay {
  return {
    dayNumber,
    title: `Day ${dayNumber}: Zone ${dayNumber} Discovery`,
    activities: [
      {
        title: `Explore Stop ${dayNumber}A`,
        description: "Begin the morning at this anchor landmark.",
        timeOfDay: "morning",
        timeWindow: "09:00 - 11:30",
        duration: "2.5 hours",
        estimatedPriceText: "Estimated $12 entry",
        place: {
          kind: "specific_place",
          name: `Stop ${dayNumber}A`,
          addressHint: null,
          areaHint: `Zone ${dayNumber}`,
          originHint: null,
          destinationHint: null,
        },
      },
      {
        title: "Local Neighborhood Lunch",
        description: "Take a midday meal break at a casual nearby restaurant.",
        timeOfDay: "afternoon",
        timeWindow: "12:00 - 13:30",
        duration: "1.5 hours",
        estimatedPriceText: "Estimated $18 per person",
        place: {
          kind: "generic_activity",
          name: null,
          addressHint: null,
          areaHint: `Zone ${dayNumber}`,
          originHint: null,
          destinationHint: null,
        },
      },
      {
        title: `Afternoon at Stop ${dayNumber}B`,
        description: "Continue exploring the afternoon highlight.",
        timeOfDay: "afternoon",
        timeWindow: "14:30 - 17:00",
        duration: "2.5 hours",
        estimatedPriceText: "Estimated $15 entry",
        place: {
          kind: "specific_place",
          name: `Stop ${dayNumber}B`,
          addressHint: null,
          areaHint: `Zone ${dayNumber}`,
          originHint: null,
          destinationHint: null,
        },
      },
    ],
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

describe("client chunked itinerary orchestrator", () => {
  test("orchestrates a full 10-day trip (1 outline + 5 chunk calls), forwards cumulative usedPlaceNames, and produces a Convex-compatible FinalItineraryResponse", async () => {
    const requirements = makeRequirements(10)
    const outline = makeOutline(10)
    const progressEvents: ChunkedGenerationProgress[] = []
    const chunkCalls: Array<{
      startDay: number
      endDay: number
      chunkIndex: number
      usedPlaceNames: string[]
    }> = []

    const providerCycle = [
      "groq",
      "openrouter",
      "cloudflare",
      "cohere",
      "gemini",
    ] as const

    const mockFetch = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input)
      const parsedBody = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >

      if (url === "/api/ai-itinerary/outline") {
        return jsonResponse({
          ok: true,
          outline,
          providerUsed: "gemini",
          access: { tier: "premium" },
        })
      }

      if (url === "/api/ai-itinerary/chunk") {
        const startDay = parsedBody.startDay as number
        const endDay = parsedBody.endDay as number
        const chunkIndex = parsedBody.chunkIndex as number
        const usedPlaceNames = parsedBody.usedPlaceNames as string[]

        chunkCalls.push({
          startDay,
          endDay,
          chunkIndex,
          usedPlaceNames,
        })

        const days: ItineraryDay[] = []
        for (let day = startDay; day <= endDay; day += 1) {
          days.push(makeChunkDay(day))
        }

        return jsonResponse({
          ok: true,
          days,
          providerUsed: providerCycle[chunkIndex] ?? "groq",
        })
      }

      throw new Error(`Unexpected URL ${url}`)
    })

    const outcome = await runChunkedItineraryGeneration({
      requirements,
      fetchImpl: mockFetch,
      onProgress: (progress) => progressEvents.push(progress),
    })

    expect(outcome.ok).toBe(true)
    expect(mockFetch).toHaveBeenCalledTimes(6)
    expect(chunkCalls.map((call) => [call.startDay, call.endDay, call.chunkIndex])).toEqual([
      [1, 2, 0],
      [3, 4, 1],
      [5, 6, 2],
      [7, 8, 3],
      [9, 10, 4],
    ])

    // Verify cumulative usedPlaceNames deduplication forwarding across chunks
    expect(chunkCalls[0]?.usedPlaceNames).toEqual([])
    expect(chunkCalls[1]?.usedPlaceNames).toEqual([
      "Stop 1A",
      "Stop 1B",
      "Stop 2A",
      "Stop 2B",
    ])
    expect(chunkCalls[2]?.usedPlaceNames).toEqual([
      "Stop 1A",
      "Stop 1B",
      "Stop 2A",
      "Stop 2B",
      "Stop 3A",
      "Stop 3B",
      "Stop 4A",
      "Stop 4B",
    ])
    expect(chunkCalls[4]?.usedPlaceNames).toHaveLength(16)

    // Verify live step progress reporting
    expect(progressEvents.map((event) => event.statusLabel)).toEqual([
      "Planning hotels & 10-day route...",
      "Generating Days 1–2 of 10...",
      "Generating Days 3–4 of 10...",
      "Generating Days 5–6 of 10...",
      "Generating Days 7–8 of 10...",
      "Generating Days 9–10 of 10...",
      "Finalizing & saving itinerary...",
    ])

    if (outcome.ok) {
      expect(outcome.access).toEqual({ tier: "premium" })
      expect(outcome.itinerary.itinerary).toHaveLength(10)
      expect(parseFinalItineraryResponse(outcome.itinerary).ok).toBe(true)
      expect(validateItineraryDuration(outcome.itinerary, 10).ok).toBe(true)

      // Confirm Convex storage payload transformer accepts assembled 10-day output cleanly
      const storedPayload = toStoredFinalItineraryPayload(outcome.itinerary)
      expect(storedPayload.itinerary).toHaveLength(10)
      expect(storedPayload.hotels).toHaveLength(2)
    }
  })

  test("preserves outline and completed chunks on chunk 3 failure (Days 5–6) and resumes strictly from chunk 3 on retry", async () => {
    const requirements = makeRequirements(10)
    const outline = makeOutline(10)
    const calledEndpoints: string[] = []
    let failDays5To6Once = true

    const mockFetch = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input)
      const parsedBody = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >

      if (url === "/api/ai-itinerary/outline") {
        calledEndpoints.push("outline")
        return jsonResponse({
          ok: true,
          outline,
          providerUsed: "gemini",
          access: { tier: "premium" },
        })
      }

      const startDay = parsedBody.startDay as number
      const endDay = parsedBody.endDay as number
      calledEndpoints.push(`chunk:${startDay}-${endDay}`)

      if (startDay === 5 && endDay === 6 && failDays5To6Once) {
        failDays5To6Once = false
        return jsonResponse(
          {
            ok: false,
            error: "The AI service is busy. Wait a few seconds and retry.",
            code: "provider_rate_limited",
          },
          429
        )
      }

      const days: ItineraryDay[] = []
      for (let day = startDay; day <= endDay; day += 1) {
        days.push(makeChunkDay(day))
      }

      return jsonResponse({
        ok: true,
        days,
        providerUsed: "groq",
      })
    })

    // First run fails on chunk 3 (Days 5-6)
    const firstAttempt = await runChunkedItineraryGeneration({
      requirements,
      fetchImpl: mockFetch,
    })

    expect(firstAttempt.ok).toBe(false)
    if (!firstAttempt.ok) {
      expect(firstAttempt.code).toBe("provider_rate_limited")
      expect(firstAttempt.status).toBe(429)
      expect(firstAttempt.errorMessage).toContain(
        "AI service is busy—wait a few seconds and retry"
      )
      expect(firstAttempt.checkpoint.access).toEqual({ tier: "premium" })
      expect(firstAttempt.checkpoint.partialOutline).not.toBeNull()
      expect(Object.keys(firstAttempt.checkpoint.completedChunks)).toEqual([
        "1-2",
        "3-4",
      ])
      expect(
        getCheckpointPreservationNote(firstAttempt.checkpoint, requirements)
      ).toBe("Outline & Days 1–4 saved — Retry will resume from Days 5–6")
    }

    expect(calledEndpoints).toEqual([
      "outline",
      "chunk:1-2",
      "chunk:3-4",
      "chunk:5-6",
    ])

    // Retry with preserved checkpoint resumes directly at chunk:5-6
    calledEndpoints.length = 0
    const retryProgress: ChunkedGenerationProgress[] = []

    const secondAttempt = await runChunkedItineraryGeneration({
      requirements,
      checkpoint: firstAttempt.checkpoint,
      fetchImpl: mockFetch,
      onProgress: (progress) => retryProgress.push(progress),
    })

    expect(secondAttempt.ok).toBe(true)
    // Outline and chunks 1-2 & 3-4 were NOT re-fetched
    expect(calledEndpoints).toEqual([
      "chunk:5-6",
      "chunk:7-8",
      "chunk:9-10",
    ])
    expect(retryProgress[0]).toMatchObject({
      stage: "chunk",
      completedSteps: 3,
      totalSteps: 7,
      statusLabel: "Generating Days 5–6 of 10...",
    })

    if (secondAttempt.ok) {
      expect(secondAttempt.access).toEqual({ tier: "premium" })
      expect(secondAttempt.itinerary.itinerary).toHaveLength(10)
    }
  })

  test("maps non-2xx and non-JSON gateway timeout responses cleanly while keeping access metadata", async () => {
    const requirements = makeRequirements(3)

    const nonJson504Fetch = vi.fn<typeof fetch>(async () => {
      return new Response("<html>504 Gateway Time-out</html>", {
        status: 504,
        headers: { "Content-Type": "text/html" },
      })
    })

    const timeoutOutcome = await runChunkedItineraryGeneration({
      requirements,
      fetchImpl: nonJson504Fetch,
    })

    expect(timeoutOutcome.ok).toBe(false)
    if (!timeoutOutcome.ok) {
      expect(timeoutOutcome.status).toBe(504)
      expect(timeoutOutcome.errorMessage).toContain("took too long")
    }

    const billing502Fetch = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        {
          ok: false,
          error: "Temporarily unavailable.",
          code: "provider_billing_error",
          access: {
            tier: "free",
            notice: "Authenticated access active.",
          },
        },
        502
      )
    )

    const billingOutcome = await runChunkedItineraryGeneration({
      requirements,
      fetchImpl: billing502Fetch,
    })

    expect(billingOutcome.ok).toBe(false)
    if (!billingOutcome.ok) {
      expect(billingOutcome.code).toBe("provider_billing_error")
      expect(billingOutcome.errorMessage).toContain("provider account issue")
      expect(billingOutcome.checkpoint.access).toEqual({
        tier: "free",
        notice: "Authenticated access active.",
      })
    }
  })

  test("stops immediately on AbortSignal and invalidates stale checkpoints on brief changes or reset", async () => {
    const requirements = makeRequirements(5)
    const outline = makeOutline(5)
    const controller = new AbortController()
    const capturedCheckpoints: ChunkedGenerationCheckpoint[] = []

    const abortingFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input)
      if (url === "/api/ai-itinerary/outline") {
        return jsonResponse({
          ok: true,
          outline,
          providerUsed: "gemini",
          access: { tier: "free" },
        })
      }

      controller.abort()
      const abortErr = new Error("Aborted by user")
      abortErr.name = "AbortError"
      throw abortErr
    })

    const abortedOutcome = await runChunkedItineraryGeneration({
      requirements,
      signal: controller.signal,
      fetchImpl: abortingFetch,
      onCheckpoint: (cp) => {
        capturedCheckpoints.push(cp)
      },
    })

    expect(abortedOutcome.ok).toBe(false)
    if (!abortedOutcome.ok) {
      expect(abortedOutcome.aborted).toBe(true)
    }
    expect(abortingFetch).toHaveBeenCalledTimes(2)
    const latestCheckpoint =
      capturedCheckpoints[capturedCheckpoints.length - 1] ?? null
    expect(latestCheckpoint?.partialOutline).not.toBeNull()

    // Editing the brief (e.g. changing destination or duration) clears the stale checkpoint
    const editedBrief: FinalItineraryRequirements = {
      ...requirements,
      destination: "Kyoto",
    }
    const resolvedForEditedBrief = resolveCheckpointForBrief(
      latestCheckpoint,
      editedBrief
    )
    expect(resolvedForEditedBrief.partialOutline).toBeNull()
    expect(resolvedForEditedBrief.completedChunks).toEqual({})
    expect(resolvedForEditedBrief.briefFingerprint).toBe(
      buildBriefFingerprint(editedBrief)
    )

    // Reducer reset clears progress and partialRetryNote cleanly
    const failedState = createTripReducer(
      {
        ...initialCreateTripState,
        currentStep: "readyForFinal",
      },
      {
        type: "finalGenerationFailed",
        error: "Busy",
        partialRetryNote:
          "Outline & Days 1–2 saved — Retry will resume from Days 3–4",
      }
    )
    expect(failedState.partialRetryNote).toContain("Days 3–4")

    const resetState = createTripReducer(failedState, { type: "reset" })
    expect(resetState.partialRetryNote).toBeNull()
    expect(resetState.generationProgress).toBeNull()
    expect(createEmptyCheckpoint(requirements).partialOutline).toBeNull()
  })

  test("enforces the 1..10 day cap in Create Trip validation and chunked orchestrator", async () => {
    expect(MIN_CREATE_TRIP_DURATION_DAYS).toBe(1)
    expect(MAX_CREATE_TRIP_DURATION_DAYS).toBe(10)
    expect(durationPresetOptions).toEqual([1, 3, 5, 7, 10])

    expect(
      validateCurrentStep("duration", {
        ...initialCreateTripState.requirements,
        durationDays: 10,
      })
    ).toBeNull()
    expect(
      validateCurrentStep("duration", {
        ...initialCreateTripState.requirements,
        durationDays: 11,
      })
    ).toContain("Up to 10 days are supported")

    const elevenDayBrief = {
      source: "Dhaka",
      destination: "Tokyo",
      durationDays: 11,
      budgetTier: "mid-range" as const,
      groupSize: 2,
      groupType: "couple" as const,
    }
    expect(areRequirementsComplete(elevenDayBrief)).toBe(false)
    expect(getFinalItineraryRequirements(elevenDayBrief)).toBeNull()

    const unusedFetch = vi.fn<typeof fetch>()
    const outcome = await runChunkedItineraryGeneration({
      requirements: makeRequirements(11),
      fetchImpl: unusedFetch,
    })

    expect(outcome.ok).toBe(false)
    expect(unusedFetch).not.toHaveBeenCalled()
    if (!outcome.ok) {
      expect(outcome.code).toBe("validation_error")
      expect(outcome.errorMessage).toContain("Up to 10 days are supported")
    }
  })
})
