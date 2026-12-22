import { auth } from "@clerk/nextjs/server"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import { maxDuration, POST } from "@/app/api/ai-itinerary/route"
import { runGroqFinalItinerary } from "@/lib/ai/groq"
import {
  OpenRouterConfigurationError,
  runOpenRouterFinalItinerary,
} from "@/lib/ai/openrouter"
import type { FinalItineraryResponse } from "@/lib/ai/contract"

vi.mock("@clerk/nextjs/server", () => ({
  auth: {
    protect: vi.fn(),
  },
}))

vi.mock("@/lib/ai/groq", () => ({
  runGroqFinalItinerary: vi.fn(),
}))

vi.mock("@/lib/ai/openrouter", () => {
  class OpenRouterConfigurationError extends Error {
    readonly missingVariables: string[]

    constructor(missingVariables: string[]) {
      super("OpenRouter configuration is incomplete.")
      this.name = "OpenRouterConfigurationError"
      this.missingVariables = missingVariables
    }
  }

  return {
    OPENROUTER_FINAL_ITINERARY_TIMEOUT_MS: 90_000,
    OpenRouterConfigurationError,
    runOpenRouterFinalItinerary: vi.fn(),
  }
})

const originalProvider = process.env.AI_ITINERARY_PROVIDER

beforeEach(() => {
  delete process.env.AI_ITINERARY_PROVIDER
})

afterEach(() => {
  vi.clearAllMocks()

  if (originalProvider === undefined) {
    delete process.env.AI_ITINERARY_PROVIDER
  } else {
    process.env.AI_ITINERARY_PROVIDER = originalProvider
  }
})

describe("AI itinerary route provider selection", () => {
  test("declares a Vercel-compatible maximum duration", () => {
    expect(maxDuration).toBe(60)
  })

  test("routes to Groq by default for authenticated non-premium users", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runGroqFinalItinerary).mockResolvedValueOnce(groqSuccess())

    const response = await POST(jsonRequest(validRequestBody()))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(runGroqFinalItinerary).toHaveBeenCalledTimes(1)
    expect(runOpenRouterFinalItinerary).not.toHaveBeenCalled()
    expect(body).toMatchObject({ ok: true, access: { tier: "free" } })
    expect(body.quota).toBeUndefined()

    const [groqRequest, signal] = vi.mocked(runGroqFinalItinerary).mock.calls[0] ?? []
    expect(groqRequest?.durationDays).toBe(2)
    expect(groqRequest?.maxCompletionTokens).toBeUndefined()
    expect(groqRequest?.messages[0]?.content).toContain(
      "groq_final_itinerary_wire_response"
    )
    expect(groqRequest?.messages[1]?.content).toContain("Destination: Tokyo")
    expect(signal).toBeInstanceOf(AbortSignal)
  })

  test("preserves premium access on the Groq generation path", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(true))
    vi.mocked(runGroqFinalItinerary).mockResolvedValueOnce(groqSuccess())

    const response = await POST(jsonRequest(validRequestBody()))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toMatchObject({ ok: true, access: { tier: "premium" } })
  })

  test.each(["groq", " GROQ ", "", "unknown-provider"])(
    "uses Groq for AI_ITINERARY_PROVIDER=%j",
    async (value) => {
      process.env.AI_ITINERARY_PROVIDER = value
      vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
      vi.mocked(runGroqFinalItinerary).mockResolvedValueOnce(groqSuccess())

      const response = await POST(jsonRequest(validRequestBody()))

      expect(response.status).toBe(200)
      expect(runGroqFinalItinerary).toHaveBeenCalledTimes(1)
      expect(runOpenRouterFinalItinerary).not.toHaveBeenCalled()
    }
  )

  test("routes to OpenRouter only when AI_ITINERARY_PROVIDER=openrouter", async () => {
    process.env.AI_ITINERARY_PROVIDER = "openrouter"
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runOpenRouterFinalItinerary).mockResolvedValueOnce({
      ok: true,
      data: { response: generatedItinerary, model: "test-model" },
    })

    const response = await POST(jsonRequest(validRequestBody()))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toMatchObject({ ok: true, access: { tier: "free" } })
    expect(runOpenRouterFinalItinerary).toHaveBeenCalledTimes(1)
    expect(runGroqFinalItinerary).not.toHaveBeenCalled()

    const [openRouterRequest] =
      vi.mocked(runOpenRouterFinalItinerary).mock.calls[0] ?? []
    expect(openRouterRequest?.maxTokens).toBe(7_000)
    expect(openRouterRequest?.messages[0]?.content).toContain(
      "final_itinerary_response"
    )
  })

  test("never falls back to the other provider after a failure", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runGroqFinalItinerary).mockResolvedValueOnce(
      groqFailure("provider_error", 500)
    )

    const response = await POST(jsonRequest(validRequestBody()))

    expect(response.status).toBe(502)
    expect(runGroqFinalItinerary).toHaveBeenCalledTimes(1)
    expect(runOpenRouterFinalItinerary).not.toHaveBeenCalled()

    process.env.AI_ITINERARY_PROVIDER = "openrouter"
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runOpenRouterFinalItinerary).mockResolvedValueOnce({
      ok: false,
      code: "provider_error",
      error: "Raw provider details stay inside the adapter.",
    })

    await POST(jsonRequest(validRequestBody()))

    expect(runOpenRouterFinalItinerary).toHaveBeenCalledTimes(1)
    expect(runGroqFinalItinerary).toHaveBeenCalledTimes(1)
  })

  test("keeps unauthenticated final generation blocked before AI work", async () => {
    vi.mocked(auth.protect).mockRejectedValueOnce(new Error("Unauthenticated"))

    await expect(POST(jsonRequest(validRequestBody()))).rejects.toThrow(
      "Unauthenticated"
    )
    expect(runGroqFinalItinerary).not.toHaveBeenCalled()
    expect(runOpenRouterFinalItinerary).not.toHaveBeenCalled()
  })

  test("rejects malformed requests before AI work", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))

    const response = await POST(jsonRequest({ requirements: {} }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(runGroqFinalItinerary).not.toHaveBeenCalled()
    expect(runOpenRouterFinalItinerary).not.toHaveBeenCalled()
    expect(body).toMatchObject({
      ok: false,
      error: "Final itinerary request is invalid.",
      access: { tier: "free" },
    })
  })

  test("keeps final itinerary duration validation active for Groq", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runGroqFinalItinerary).mockResolvedValueOnce(
      groqSuccess({
        ...generatedItinerary,
        itinerary: generatedItinerary.itinerary.slice(0, 1),
      })
    )

    const response = await POST(jsonRequest(validRequestBody()))
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body).toEqual({
      ok: false,
      error: "generated itinerary day count did not match the requested duration",
      code: "validation_error",
      access: { tier: "free" },
    })
  })

  test("keeps final itinerary duration validation active for OpenRouter", async () => {
    process.env.AI_ITINERARY_PROVIDER = "openrouter"
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runOpenRouterFinalItinerary).mockResolvedValueOnce({
      ok: true,
      data: {
        response: {
          ...generatedItinerary,
          itinerary: generatedItinerary.itinerary.slice(0, 1),
        },
        model: "test-model",
      },
    })

    const response = await POST(jsonRequest(validRequestBody()))
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body).toMatchObject({ ok: false, code: "validation_error" })
  })
})

describe("AI itinerary route safe error mapping", () => {
  test.each([
    ["rate_limited", undefined, 429, "provider_rate_limited"],
    ["provider_timeout", undefined, 504, "provider_timeout"],
    ["provider_error", 402, 502, "provider_billing_error"],
    ["provider_error", 429, 429, "provider_rate_limited"],
    ["provider_error", 401, 502, "provider_error"],
    ["provider_error", 500, 502, "provider_error"],
    ["output_truncated", undefined, 502, "output_truncated"],
    ["invalid_json", undefined, 502, "invalid_json"],
    ["schema_validation", undefined, 502, "schema_validation"],
    ["empty_response", undefined, 502, "empty_response"],
  ] as const)(
    "maps Groq %s (HTTP %s) to %i %s",
    async (adapterCode, httpStatus, expectedStatus, expectedCode) => {
      vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
      vi.mocked(runGroqFinalItinerary).mockResolvedValueOnce(
        groqFailure(adapterCode, httpStatus)
      )

      const response = await POST(jsonRequest(validRequestBody()))
      const body = await response.json()

      expect(response.status).toBe(expectedStatus)
      expect(body).toMatchObject({
        ok: false,
        code: expectedCode,
        access: { tier: "free" },
      })
      expect(typeof body.error).toBe("string")
      expectNoProviderLeak(body)
    }
  )

  test("maps a Groq configuration failure to a 500 naming only missing variables", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runGroqFinalItinerary).mockResolvedValueOnce({
      ok: false,
      code: "configuration",
      error: "Groq configuration is incomplete.",
      missingVariables: ["GROQ_API_KEY"],
    })

    const response = await POST(jsonRequest(validRequestBody()))
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body).toEqual({
      ok: false,
      code: "configuration_error",
      error: "Server Groq configuration is incomplete.",
      missingVariables: ["GROQ_API_KEY"],
      access: { tier: "free" },
    })
  })

  test.each([
    ["provider_error", 402, 502, "provider_billing_error"],
    ["provider_error", 429, 429, "provider_rate_limited"],
    ["provider_error", undefined, 502, "provider_error"],
    ["provider_error", 500, 502, "provider_error"],
    ["provider_timeout", undefined, 504, "provider_timeout"],
    ["output_truncated", undefined, 502, "output_truncated"],
    ["invalid_json", undefined, 502, "invalid_json"],
    ["schema_validation", undefined, 502, "schema_validation"],
    ["empty_response", undefined, 502, "empty_response"],
  ] as const)(
    "maps OpenRouter %s (HTTP %s) to %i %s",
    async (adapterCode, httpStatus, expectedStatus, expectedCode) => {
      process.env.AI_ITINERARY_PROVIDER = "openrouter"
      vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
      vi.mocked(runOpenRouterFinalItinerary).mockResolvedValueOnce({
        ok: false,
        code: adapterCode,
        error: "Raw provider details stay inside the adapter.",
        ...(httpStatus !== undefined ? { httpStatus } : {}),
      })

      const response = await POST(jsonRequest(validRequestBody()))
      const body = await response.json()

      expect(response.status).toBe(expectedStatus)
      expect(body).toMatchObject({ ok: false, code: expectedCode })
      expectNoProviderLeak(body)
    }
  )

  test("keeps the legacy sanitized body for a generic provider error", async () => {
    process.env.AI_ITINERARY_PROVIDER = "openrouter"
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runOpenRouterFinalItinerary).mockResolvedValueOnce({
      ok: false,
      code: "provider_error",
      error: "Raw provider details stay inside the adapter.",
    })

    const response = await POST(jsonRequest(validRequestBody()))

    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({
      ok: false,
      error: "Final itinerary generation failed.",
      code: "provider_error",
      access: { tier: "free" },
    })
  })

  test("maps a thrown OpenRouter configuration error to a 500", async () => {
    process.env.AI_ITINERARY_PROVIDER = "openrouter"
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runOpenRouterFinalItinerary).mockRejectedValueOnce(
      new OpenRouterConfigurationError(["OPEN_ROUTER_API_KEY"])
    )

    const response = await POST(jsonRequest(validRequestBody()))
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body).toMatchObject({
      ok: false,
      code: "configuration_error",
      missingVariables: ["OPEN_ROUTER_API_KEY"],
    })
  })

  test("returns a sanitized 500 for an unexpected route failure", async () => {
    vi.mocked(auth.protect).mockResolvedValueOnce(clerkAuth(false))
    vi.mocked(runGroqFinalItinerary).mockRejectedValueOnce(
      new Error("secret-ish internal detail")
    )

    const response = await POST(jsonRequest(validRequestBody()))
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body).toEqual({
      ok: false,
      error: "Final itinerary route failed.",
      access: { tier: "free" },
    })
  })
})

function groqSuccess(response: FinalItineraryResponse = generatedItinerary) {
  return {
    ok: true,
    data: {
      response,
      modelReturned: true,
      diagnostic: {
        normalizedFailureCode: "success",
        stage: "SUCCESS",
        strictSchemaReachedProvider: true,
        providerContentReturned: true,
        jsonParsed: true,
        wireNormalized: true,
        runtimeValidated: true,
        durationValidated: true,
      },
    },
  } satisfies Awaited<ReturnType<typeof runGroqFinalItinerary>>
}

function groqFailure(
  code:
    | "rate_limited"
    | "provider_timeout"
    | "provider_error"
    | "output_truncated"
    | "invalid_json"
    | "schema_validation"
    | "empty_response",
  httpStatus?: number
) {
  return {
    ok: false,
    code,
    error: "Raw Groq details stay inside the adapter. gsk_secret_value",
    ...(httpStatus !== undefined
      ? {
          diagnostic: {
            normalizedFailureCode: "provider_error",
            stage: "PROVIDER_REQUEST",
            strictSchemaReachedProvider: true,
            providerContentReturned: false,
            httpStatus,
            jsonParsed: false,
            wireNormalized: false,
            runtimeValidated: false,
            durationValidated: false,
          },
        }
      : {}),
  } satisfies Awaited<ReturnType<typeof runGroqFinalItinerary>>
}

function expectNoProviderLeak(body: unknown) {
  const serialized = JSON.stringify(body)

  expect(serialized).not.toContain("Raw ")
  expect(serialized).not.toContain("gsk_")
  expect(serialized).not.toContain("diagnostic")
  expect(serialized).not.toContain("httpStatus")
}

function clerkAuth(hasPremium: boolean) {
  return {
    userId: "user_test",
    has: vi.fn(() => hasPremium),
  } as unknown as Awaited<ReturnType<typeof auth.protect>>
}

function jsonRequest(body: unknown) {
  return new Request("http://localhost/api/ai-itinerary", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  })
}

function validRequestBody() {
  return {
    requirements: {
      source: "Dhaka",
      destination: "Tokyo",
      durationDays: 2,
      budgetTier: "mid-range",
      groupSize: 2,
      groupType: "couple",
    },
  }
}

const generatedItinerary = {
  travelPlan: {
    source: "Dhaka",
    destination: "Tokyo",
    durationDays: 2,
    budgetTier: "mid-range",
    groupSize: 2,
    groupType: "couple",
  },
  summary: "Generated summary.",
  hotels: [
    {
      name: "Sample Hotel",
      description: "A generated hotel option.",
      area: "Shinjuku",
      priceTier: "mid-range",
      estimatedPriceText: "Generated estimate.",
    },
  ],
  itinerary: [
    {
      dayNumber: 1,
      title: "Arrival",
      activities: [
        {
          title: "Arrive in Tokyo",
          description: "Settle in after arrival.",
          timeWindow: "Evening",
          estimatedPriceText: "Generated estimate.",
          place: {
            kind: "generic_activity",
            name: null,
            addressHint: null,
            areaHint: null,
            originHint: null,
            destinationHint: null,
          },
        },
      ],
    },
    {
      dayNumber: 2,
      title: "Explore",
      activities: [
        {
          title: "Visit Tokyo Tower",
          description: "Visit Tokyo Tower.",
          timeWindow: "Morning",
          estimatedPriceText: "Generated estimate.",
          place: {
            kind: "specific_place",
            name: "Tokyo Tower",
            addressHint: null,
            areaHint: "Minato City",
            originHint: null,
            destinationHint: null,
          },
        },
      ],
    },
  ],
} satisfies FinalItineraryResponse
