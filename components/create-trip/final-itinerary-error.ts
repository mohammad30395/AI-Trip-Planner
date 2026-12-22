import type { FinalItineraryErrorCode } from "@/lib/ai/itinerary"
import {
  createUserSafeError,
  formatUserSafeErrorMessage,
} from "@/lib/errors/user-safe-error"

const BRIEF_PRESERVED_MESSAGE =
  "Your confirmed brief is preserved, so you do not need to re-enter any trip details."

type FinalItineraryFailureInput = {
  /** HTTP status of the `/api/ai-itinerary` response, when one was received. */
  status?: number
  /** Structured error code parsed from the `{ error, code }` response envelope. */
  code?: FinalItineraryErrorCode
  /** Safe client-side reason name for diagnostics when no response arrived. */
  reason?: string
}

/**
 * Builds the user-safe message shown when final itinerary generation fails.
 * Prefers the structured server code and falls back to the HTTP status for
 * non-JSON platform responses (for example a gateway timeout page).
 */
function formatFinalItineraryFailureMessage({
  status,
  code,
  reason,
}: FinalItineraryFailureInput) {
  const effectiveCode = code ?? inferCodeFromStatus(status)

  switch (effectiveCode) {
    case "provider_rate_limited":
      return format(
        "provider_rate_limited",
        "AI service is busy",
        `AI service is busy—wait a few seconds and retry. ${BRIEF_PRESERVED_MESSAGE}`,
        effectiveCode
      )
    case "provider_billing_error":
      return format(
        "provider_billing_error",
        "AI service unavailable",
        `The AI service is temporarily unavailable because of a provider account issue on our side. Retrying will not help right now; please try again later. ${BRIEF_PRESERVED_MESSAGE}`,
        effectiveCode
      )
    case "provider_timeout":
      return format(
        "provider_timeout",
        "Generation timed out",
        `Itinerary generation took too long. Retry now; shorter trips finish faster. ${BRIEF_PRESERVED_MESSAGE}`,
        effectiveCode
      )
    case "output_truncated":
      return format(
        "output_truncated",
        "Itinerary was too long",
        `The generated itinerary was too long to finish. Retry, or shorten the trip duration. ${BRIEF_PRESERVED_MESSAGE}`,
        effectiveCode
      )
    case "configuration_error":
      return format(
        "configuration_error",
        "AI service not configured",
        `Itinerary generation is not configured on the server yet. ${BRIEF_PRESERVED_MESSAGE}`,
        effectiveCode
      )
    default:
      return format(
        "model_output_invalid",
        "Itinerary generation unavailable",
        `${BRIEF_PRESERVED_MESSAGE} Retry generation without re-entering the trip details.`,
        effectiveCode ?? reason
      )
  }
}

function inferCodeFromStatus(
  status: number | undefined
): FinalItineraryErrorCode | undefined {
  if (status === 429) {
    return "provider_rate_limited"
  }

  if (status === 504) {
    return "provider_timeout"
  }

  return undefined
}

function format(
  code: Parameters<typeof createUserSafeError>[0]["code"],
  title: string,
  message: string,
  diagnosticReason: string | undefined
) {
  return formatUserSafeErrorMessage(
    createUserSafeError({
      code,
      title,
      message,
      retry: "same_stage",
      diagnostic: {
        source: "ai-itinerary",
        ...(diagnosticReason !== undefined ? { reason: diagnosticReason } : {}),
      },
    })
  )
}

export { formatFinalItineraryFailureMessage }
