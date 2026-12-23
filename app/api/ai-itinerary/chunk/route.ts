import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

import {
  getFinalItineraryErrorHttpStatus,
  getFinalItineraryErrorMessage,
} from "@/lib/ai/final-itinerary-provider"
import type { FinalItineraryErrorCode } from "@/lib/ai/itinerary"
import {
  buildChunkPrompts,
  parseChunkRequest,
  validateItineraryChunkResponse,
  type ItineraryChunkResponseEnvelope,
} from "@/lib/ai/itinerary-chunks"
import {
  ProviderPoolError,
  runPooledJsonCompletion,
} from "@/lib/ai/provider-pool"

export const runtime = "nodejs"
export const maxDuration = 60

const CHUNK_MAX_OUTPUT_TOKENS = 2_400
const CHUNK_PER_ATTEMPT_TIMEOUT_MS = 20_000

export async function POST(request: Request) {
  await auth.protect()

  let body: unknown

  try {
    body = await request.json()
  } catch {
    return chunkError(
      "Request body must be valid JSON.",
      400,
      "validation_error"
    )
  }

  const parsedRequest = parseChunkRequest(body)

  if (!parsedRequest.ok) {
    return chunkError(parsedRequest.error, 400, "validation_error")
  }

  const chunkRequest = parsedRequest.data
  const prompts = buildChunkPrompts(chunkRequest)

  try {
    const result = await runPooledJsonCompletion({
      taskLabel: `itinerary-chunk-${chunkRequest.startDay}-${chunkRequest.endDay}`,
      systemPrompt: prompts.systemPrompt,
      userPrompt: prompts.userPrompt,
      maxOutputTokens: CHUNK_MAX_OUTPUT_TOKENS,
      preferredSlotIndex: chunkRequest.chunkIndex + 1,
      perAttemptTimeoutMs: CHUNK_PER_ATTEMPT_TIMEOUT_MS,
      signal: request.signal,
      validate: (parsed) =>
        validateItineraryChunkResponse(
          parsed,
          chunkRequest.startDay,
          chunkRequest.endDay
        ),
    })

    return NextResponse.json({
      ok: true,
      days: result.data.days,
      providerUsed: result.provider,
    } satisfies ItineraryChunkResponseEnvelope)
  } catch (error) {
    if (error instanceof ProviderPoolError) {
      if (process.env.NODE_ENV === "development") {
        console.warn("Itinerary chunk pool diagnostic", {
          task: error.taskLabel,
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

      return chunkError(message, status, error.code)
    }

    if (process.env.NODE_ENV === "development") {
      console.warn("Itinerary chunk route diagnostic", {
        name: error instanceof Error ? error.name : "UnknownError",
      })
    }

    return chunkError(
      "Final itinerary chunk generation failed.",
      500,
      "provider_error"
    )
  }
}

function chunkError(
  error: string,
  status: number,
  code: FinalItineraryErrorCode
) {
  return NextResponse.json(
    {
      ok: false,
      error,
      code,
    } satisfies ItineraryChunkResponseEnvelope,
    { status }
  )
}
