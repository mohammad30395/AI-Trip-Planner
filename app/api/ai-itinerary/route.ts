import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

import {
  parseFinalItineraryRequest,
  getFinalItineraryMaxTokensForDuration,
  type TripGenerationAccessStatus,
  validateItineraryDuration,
  type FinalItineraryErrorCode,
  type FinalItineraryRequirements,
  type FinalItineraryResponseEnvelope,
} from "@/lib/ai/itinerary"
import type { FinalItineraryResponse } from "@/lib/ai/contract"
import {
  PREMIUM_TRIP_GENERATION_FEATURE,
  getTripGenerationAccessStatus,
} from "@/lib/billing/trip-generation-access"
import { buildFinalItineraryMessages } from "@/lib/ai/final-itinerary-prompt"
import {
  getFinalItineraryErrorHttpStatus,
  getFinalItineraryErrorMessage,
  normalizeGroqFinalFailure,
  normalizeOpenRouterFinalFailure,
  resolveAiItineraryProvider,
  type AiItineraryProvider,
  type NormalizedFinalItineraryFailure,
} from "@/lib/ai/final-itinerary-provider"
import { runGroqFinalItinerary } from "@/lib/ai/groq"
import {
  OpenRouterConfigurationError,
  runOpenRouterFinalItinerary,
} from "@/lib/ai/openrouter"

export const runtime = "nodejs"
// Vercel function ceiling for final generation. The route deadline below stays
// under it so slow generations fail with a clean 504 envelope instead of a
// platform-level timeout page.
export const maxDuration = 60

const FINAL_ITINERARY_ROUTE_DEADLINE_MS = 55_000

type FinalGenerationOutcome =
  | { ok: true; response: FinalItineraryResponse }
  | ({ ok: false } & NormalizedFinalItineraryFailure)

export async function POST(request: Request) {
  const authObject = await auth.protect()
  const premiumEntitlement = safelyCheckPremiumEntitlement(() =>
    authObject.has({ feature: PREMIUM_TRIP_GENERATION_FEATURE })
  )
  const access = getTripGenerationAccessStatus(
    premiumEntitlement.hasPremiumEntitlement,
    premiumEntitlement.notice
  )

  let body: unknown

  try {
    body = await request.json()
  } catch {
    return itineraryError("Request body must be valid JSON.", 400, access)
  }

  const parsedRequest = parseFinalItineraryRequest(body)

  if (!parsedRequest.ok) {
    return itineraryError("Final itinerary request is invalid.", 400, access)
  }

  const provider = resolveAiItineraryProvider(process.env.AI_ITINERARY_PROVIDER)

  try {
    const { requirements } = parsedRequest.data
    const outcome = await generateFinalItinerary(
      provider,
      requirements,
      AbortSignal.any([
        request.signal,
        AbortSignal.timeout(FINAL_ITINERARY_ROUTE_DEADLINE_MS),
      ])
    )

    if (!outcome.ok) {
      if (process.env.NODE_ENV === "development") {
        console.warn("Final itinerary generation diagnostic", {
          stage: provider,
          code: outcome.code,
        })
      }

      if (outcome.code === "configuration_error") {
        return configurationError(provider, outcome.missingVariables, access)
      }

      return itineraryError(
        getFinalItineraryErrorMessage(outcome.code),
        getFinalItineraryErrorHttpStatus(outcome.code),
        access,
        outcome.code
      )
    }

    const validatedItinerary = validateItineraryDuration(
      outcome.response,
      requirements.durationDays
    )

    if (!validatedItinerary.ok) {
      if (process.env.NODE_ENV === "development") {
        console.warn("Final itinerary generation diagnostic", {
          stage: "duration_validation",
          code: "validation_error",
        })
      }

      return itineraryError(validatedItinerary.error, 502, access, "validation_error")
    }

    return NextResponse.json({
      ok: true,
      itinerary: validatedItinerary.data,
      access,
    } satisfies FinalItineraryResponseEnvelope)
  } catch (error) {
    if (error instanceof OpenRouterConfigurationError) {
      return configurationError("openrouter", error.missingVariables, access)
    }

    if (process.env.NODE_ENV === "development") {
      console.warn("Final itinerary route diagnostic", {
        name: error instanceof Error ? error.name : "UnknownError",
      })
    }

    return itineraryError("Final itinerary route failed.", 500, access)
  }
}

async function generateFinalItinerary(
  provider: AiItineraryProvider,
  requirements: FinalItineraryRequirements,
  signal: AbortSignal
): Promise<FinalGenerationOutcome> {
  const messages = buildFinalItineraryMessages(requirements, provider)

  if (provider === "openrouter") {
    const result = await runOpenRouterFinalItinerary(
      {
        messages,
        maxTokens: getFinalItineraryMaxTokensForDuration(
          requirements.durationDays
        ),
      },
      signal
    )

    return result.ok
      ? { ok: true, response: result.data.response }
      : {
          ok: false,
          ...normalizeOpenRouterFinalFailure({
            code: result.code,
            ...(result.httpStatus !== undefined
              ? { httpStatus: result.httpStatus }
              : {}),
          }),
        }
  }

  const result = await runGroqFinalItinerary(
    {
      messages,
      durationDays: requirements.durationDays,
    },
    signal
  )

  return result.ok
    ? { ok: true, response: result.data.response }
    : {
        ok: false,
        ...normalizeGroqFinalFailure({
          code: result.code,
          ...(result.diagnostic?.httpStatus !== undefined
            ? { httpStatus: result.diagnostic.httpStatus }
            : {}),
          ...(result.missingVariables !== undefined
            ? { missingVariables: result.missingVariables }
            : {}),
        }),
      }
}

function configurationError(
  provider: AiItineraryProvider,
  missingVariables: string[] | undefined,
  access: TripGenerationAccessStatus
) {
  return NextResponse.json(
    {
      ok: false,
      code: "configuration_error",
      error:
        provider === "openrouter"
          ? "Server OpenRouter configuration is incomplete."
          : "Server Groq configuration is incomplete.",
      ...(missingVariables !== undefined ? { missingVariables } : {}),
      access,
    } satisfies FinalItineraryResponseEnvelope,
    { status: 500 }
  )
}

function itineraryError(
  error: string,
  status: number,
  access: TripGenerationAccessStatus,
  code?: FinalItineraryErrorCode
) {
  return NextResponse.json(
    {
      ok: false,
      error,
      ...(code !== undefined ? { code } : {}),
      access,
    } satisfies FinalItineraryResponseEnvelope,
    { status }
  )
}

function safelyCheckPremiumEntitlement(checkEntitlement: () => boolean) {
  try {
    return {
      hasPremiumEntitlement: checkEntitlement(),
    }
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.warn("Clerk billing entitlement diagnostic", {
        name: error instanceof Error ? error.name : "UnknownError",
      })
    }

    return {
      hasPremiumEntitlement: false,
      notice:
        "Premium access could not be verified, so generation continued with authenticated access.",
    }
  }
}
