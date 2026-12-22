import { describe, expect, test } from "vitest"

import { formatFinalItineraryFailureMessage } from "@/components/create-trip/final-itinerary-error"
import { buildFinalItineraryMessages } from "@/lib/ai/final-itinerary-prompt"
import {
  getFinalItineraryErrorHttpStatus,
  normalizeGroqFinalFailure,
  normalizeOpenRouterFinalFailure,
  resolveAiItineraryProvider,
} from "@/lib/ai/final-itinerary-provider"
import { parseFinalItineraryResponseEnvelope } from "@/lib/ai/itinerary"

describe("final itinerary client failure messages", () => {
  test("shows the tailored busy message for provider_rate_limited", () => {
    const message = formatFinalItineraryFailureMessage({
      status: 429,
      code: "provider_rate_limited",
    })

    expect(message).toContain("AI service is busy—wait a few seconds and retry")
    expect(message).toContain("confirmed brief is preserved")
  })

  test.each([
    ["provider_billing_error", "provider account issue"],
    ["provider_timeout", "took too long"],
    ["output_truncated", "too long to finish"],
    ["configuration_error", "not configured"],
  ] as const)("tailors the %s message", (code, expected) => {
    const message = formatFinalItineraryFailureMessage({ code })

    expect(message).toContain(expected)
    expect(message).toContain("confirmed brief is preserved")
  })

  test("falls back to HTTP status for non-JSON platform responses", () => {
    expect(formatFinalItineraryFailureMessage({ status: 504 })).toContain(
      "took too long"
    )
    expect(formatFinalItineraryFailureMessage({ status: 429 })).toContain(
      "AI service is busy"
    )
  })

  test("uses a generic retry message for other codes and never echoes raw detail", () => {
    const message = formatFinalItineraryFailureMessage({
      status: 502,
      code: "invalid_json",
    })

    expect(message).toContain("Itinerary generation unavailable")
    expect(message).toContain("without re-entering the trip details")
  })

  test("parses the structured error envelope codes returned by the route", () => {
    for (const code of ["provider_rate_limited", "provider_billing_error"]) {
      expect(
        parseFinalItineraryResponseEnvelope({
          ok: false,
          error: "Failure.",
          code,
          access: { tier: "free" },
        })
      ).toMatchObject({ ok: false, code })
    }
  })
})

describe("final itinerary provider helpers", () => {
  test("defaults to Groq and only honors the openrouter override", () => {
    expect(resolveAiItineraryProvider(undefined)).toBe("groq")
    expect(resolveAiItineraryProvider("")).toBe("groq")
    expect(resolveAiItineraryProvider("groq")).toBe("groq")
    expect(resolveAiItineraryProvider("something-else")).toBe("groq")
    expect(resolveAiItineraryProvider(" OpenRouter ")).toBe("openrouter")
  })

  test("maps HTTP statuses to user-safe codes and response statuses", () => {
    expect(
      normalizeOpenRouterFinalFailure({ code: "provider_error", httpStatus: 402 })
    ).toEqual({ code: "provider_billing_error" })
    expect(
      normalizeGroqFinalFailure({ code: "provider_error", httpStatus: 429 })
    ).toEqual({ code: "provider_rate_limited" })
    expect(getFinalItineraryErrorHttpStatus("provider_billing_error")).toBe(502)
    expect(getFinalItineraryErrorHttpStatus("provider_rate_limited")).toBe(429)
    expect(getFinalItineraryErrorHttpStatus("provider_timeout")).toBe(504)
  })

  test("adds concise-output instructions for Groq trips of five or more days", () => {
    const requirements = {
      source: "Dhaka",
      destination: "Tokyo",
      budgetTier: "mid-range",
      groupSize: 2,
      groupType: "couple",
    } as const
    const shortTrip = buildFinalItineraryMessages(
      { ...requirements, durationDays: 3 },
      "groq"
    )
    const longTrip = buildFinalItineraryMessages(
      { ...requirements, durationDays: 5 },
      "groq"
    )

    expect(shortTrip[0]?.content).toContain("valid JSON object")
    expect(shortTrip[0]?.content).not.toContain("one short sentence")
    expect(longTrip[0]?.content).toContain("one short sentence")
    expect(longTrip[0]?.content).toContain("at most 3 activities per day")
    expect(longTrip[1]?.content).toContain("Duration days: 5")
  })
})
