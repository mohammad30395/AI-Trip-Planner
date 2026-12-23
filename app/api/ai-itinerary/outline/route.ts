import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

import {
  getFinalItineraryErrorHttpStatus,
  getFinalItineraryErrorMessage,
} from "@/lib/ai/final-itinerary-provider"
import type {
  FinalItineraryErrorCode,
  TripGenerationAccessStatus,
} from "@/lib/ai/itinerary"
import {
  buildOutlinePrompts,
  parseOutlineRequest,
  validateItineraryOutlineResponse,
  type ItineraryOutlineResponseEnvelope,
} from "@/lib/ai/itinerary-chunks"
import {
  ProviderPoolError,
  runPooledJsonCompletion,
} from "@/lib/ai/provider-pool"
import {
  PREMIUM_TRIP_GENERATION_FEATURE,
  getTripGenerationAccessStatus,
} from "@/lib/billing/trip-generation-access"

export const runtime = "nodejs"
export const maxDuration = 60

const OUTLINE_MAX_OUTPUT_TOKENS = 2_200
const OUTLINE_PER_ATTEMPT_TIMEOUT_MS = 20_000

export async function POST(request: Request) {
  const authObject = await auth.protect()
  const access = resolveSafeAccessStatus(authObject)

  let body: unknown

  try {
    body = await request.json()
  } catch {
    return outlineError(
      "Request body must be valid JSON.",
      400,
      "validation_error",
      access
    )
  }

  const parsedRequest = parseOutlineRequest(body)

  if (!parsedRequest.ok) {
    return outlineError(parsedRequest.error, 400, "validation_error", access)
  }

  const { requirements } = parsedRequest.data
  const prompts = buildOutlinePrompts(requirements)

  try {
    const result = await runPooledJsonCompletion({
      taskLabel: "itinerary-outline",
      systemPrompt: prompts.systemPrompt,
      userPrompt: prompts.userPrompt,
      maxOutputTokens: OUTLINE_MAX_OUTPUT_TOKENS,
      preferredProvider: "gemini",
      preferredSlotIndex: 0,
      perAttemptTimeoutMs: OUTLINE_PER_ATTEMPT_TIMEOUT_MS,
      signal: request.signal,
      validate: (parsed) =>
        validateItineraryOutlineResponse(parsed, requirements.durationDays),
    })

    return NextResponse.json({
      ok: true,
      outline: result.data,
      providerUsed: result.provider,
      access,
    } satisfies ItineraryOutlineResponseEnvelope)
  } catch (error) {
    if (error instanceof ProviderPoolError) {
      if (process.env.NODE_ENV === "development") {
        console.warn("Itinerary outline pool diagnostic", {
          code: error.code,
          attemptCount: error.attempts.length,
          aborted: error.aborted,
        })
      }

      const status = getFinalItineraryErrorHttpStatus(error.code)
      const message =
        error.code === "configuration_error"
          ? "Server AI provider pool configuration is incomplete."
          : getFinalItineraryErrorMessage(error.code)

      return outlineError(message, status, error.code, access)
    }

    if (process.env.NODE_ENV === "development") {
      console.warn("Itinerary outline route diagnostic", {
        name: error instanceof Error ? error.name : "UnknownError",
      })
    }

    return outlineError(
      "Final itinerary outline generation failed.",
      500,
      "provider_error",
      access
    )
  }
}

function outlineError(
  error: string,
  status: number,
  code: FinalItineraryErrorCode,
  access: TripGenerationAccessStatus
) {
  return NextResponse.json(
    {
      ok: false,
      error,
      code,
      access,
    } satisfies ItineraryOutlineResponseEnvelope,
    { status }
  )
}

function resolveSafeAccessStatus(
  authObject: unknown
): TripGenerationAccessStatus {
  if (
    typeof authObject === "object" &&
    authObject !== null &&
    "has" in authObject &&
    typeof (authObject as { has?: unknown }).has === "function"
  ) {
    try {
      const hasPremium = (
        authObject as { has: (params: { feature: string }) => boolean }
      ).has({ feature: PREMIUM_TRIP_GENERATION_FEATURE })

      return getTripGenerationAccessStatus(Boolean(hasPremium))
    } catch (error) {
      if (process.env.NODE_ENV === "development") {
        console.warn("Clerk billing entitlement diagnostic", {
          name: error instanceof Error ? error.name : "UnknownError",
        })
      }

      return getTripGenerationAccessStatus(
        false,
        "Premium access could not be verified, so generation continued with authenticated access."
      )
    }
  }

  return getTripGenerationAccessStatus(false)
}
