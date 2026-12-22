import type { FinalItineraryErrorCode } from "./itinerary"

type AiItineraryProvider = "groq" | "openrouter"

type ProviderFailureInput = {
  code: string
  httpStatus?: number
  missingVariables?: string[]
}

type NormalizedFinalItineraryFailure = {
  code: FinalItineraryErrorCode
  missingVariables?: string[]
}

const DEFAULT_AI_ITINERARY_PROVIDER: AiItineraryProvider = "groq"

/**
 * Selects the final-itinerary provider from `AI_ITINERARY_PROVIDER`. Only the
 * exact value `openrouter` (case-insensitive) opts into the OpenRouter rollback
 * path; unset, blank, `groq`, and unknown values use the Groq default. The
 * selection never triggers an automatic cross-provider fallback.
 */
function resolveAiItineraryProvider(
  value: string | undefined
): AiItineraryProvider {
  return value?.trim().toLowerCase() === "openrouter"
    ? "openrouter"
    : DEFAULT_AI_ITINERARY_PROVIDER
}

function normalizeGroqFinalFailure(
  failure: ProviderFailureInput
): NormalizedFinalItineraryFailure {
  switch (failure.code) {
    case "configuration":
      return {
        code: "configuration_error",
        ...(failure.missingVariables !== undefined
          ? { missingVariables: failure.missingVariables }
          : {}),
      }
    case "rate_limited":
      return { code: "provider_rate_limited" }
    case "provider_timeout":
      return { code: "provider_timeout" }
    case "invalid_json":
    case "schema_validation":
    case "empty_response":
    case "output_truncated":
      return { code: failure.code }
    default:
      return { code: mapProviderHttpStatus(failure.httpStatus) }
  }
}

function normalizeOpenRouterFinalFailure(
  failure: ProviderFailureInput
): NormalizedFinalItineraryFailure {
  switch (failure.code) {
    case "provider_timeout":
    case "empty_response":
    case "invalid_json":
    case "schema_validation":
    case "output_truncated":
      return { code: failure.code }
    default:
      return { code: mapProviderHttpStatus(failure.httpStatus) }
  }
}

function mapProviderHttpStatus(
  httpStatus: number | undefined
): FinalItineraryErrorCode {
  if (httpStatus === 402) {
    return "provider_billing_error"
  }

  if (httpStatus === 429) {
    return "provider_rate_limited"
  }

  return "provider_error"
}

function getFinalItineraryErrorHttpStatus(code: FinalItineraryErrorCode) {
  switch (code) {
    case "provider_rate_limited":
      return 429
    case "provider_timeout":
      return 504
    case "configuration_error":
      return 500
    default:
      return 502
  }
}

function getFinalItineraryErrorMessage(code: FinalItineraryErrorCode) {
  switch (code) {
    case "provider_rate_limited":
      return "The AI service is busy. Wait a few seconds and retry."
    case "provider_billing_error":
      return "The AI service is temporarily unavailable."
    case "provider_timeout":
      return "Final itinerary generation timed out."
    case "output_truncated":
      return "The generated itinerary was too long to complete."
    default:
      return "Final itinerary generation failed."
  }
}

export {
  getFinalItineraryErrorHttpStatus,
  getFinalItineraryErrorMessage,
  normalizeGroqFinalFailure,
  normalizeOpenRouterFinalFailure,
  resolveAiItineraryProvider,
  type AiItineraryProvider,
  type NormalizedFinalItineraryFailure,
}
