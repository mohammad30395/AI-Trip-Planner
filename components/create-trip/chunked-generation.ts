import type { FinalItineraryResponse, ItineraryDay } from "@/lib/ai/contract"
import type {
  FinalItineraryErrorCode,
  FinalItineraryRequirements,
  TripGenerationAccessStatus,
} from "@/lib/ai/itinerary"
import {
  MAX_CHUNKED_DURATION_DAYS,
  MAX_DAYS_PER_CHUNK,
  MIN_CHUNKED_DURATION_DAYS,
  assembleChunkedItinerary,
  extractUsedPlaceNamesFromDays,
  parseChunkResponseEnvelope,
  parseOutlineResponseEnvelope,
  planItineraryChunkSlices,
  type ItineraryOutlineResponse,
  type PlannedChunkSlice,
} from "@/lib/ai/itinerary-chunks"
import type { PoolProviderId } from "@/lib/ai/provider-pool"

import { formatFinalItineraryFailureMessage } from "./final-itinerary-error"

export type ChunkedGenerationStage =
  | "outline"
  | "chunk"
  | "assembling"
  | "saving"

export type ChunkedGenerationProgress = {
  stage: ChunkedGenerationStage
  completedSteps: number
  totalSteps: number
  statusLabel: string
}

export type ChunkedGenerationCheckpoint = {
  briefFingerprint: string
  partialOutline: ItineraryOutlineResponse | null
  access: TripGenerationAccessStatus | null
  completedChunks: Record<string, ItineraryDay[]>
  providersUsed: PoolProviderId[]
}

export type RunChunkedItineraryGenerationOptions = {
  requirements: FinalItineraryRequirements
  checkpoint?: ChunkedGenerationCheckpoint | null
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  onProgress?: (progress: ChunkedGenerationProgress) => void
  onCheckpoint?: (checkpoint: ChunkedGenerationCheckpoint) => void
}

export type ChunkedGenerationOutcome =
  | {
      ok: true
      itinerary: FinalItineraryResponse
      access: TripGenerationAccessStatus
      checkpoint: ChunkedGenerationCheckpoint
    }
  | {
      ok: false
      aborted: boolean
      errorMessage: string
      code?: FinalItineraryErrorCode
      status?: number
      checkpoint: ChunkedGenerationCheckpoint
    }

export function buildBriefFingerprint(
  requirements: FinalItineraryRequirements
): string {
  return JSON.stringify([
    requirements.source.trim(),
    requirements.destination.trim(),
    requirements.durationDays,
    requirements.budgetTier,
    requirements.groupSize,
    requirements.groupType,
  ])
}

export function buildChunkSliceKey(startDay: number, endDay: number): string {
  return `${startDay}-${endDay}`
}

export function createEmptyCheckpoint(
  requirements: FinalItineraryRequirements
): ChunkedGenerationCheckpoint {
  return {
    briefFingerprint: buildBriefFingerprint(requirements),
    partialOutline: null,
    access: null,
    completedChunks: {},
    providersUsed: [],
  }
}

export function resolveCheckpointForBrief(
  existing: ChunkedGenerationCheckpoint | null | undefined,
  requirements: FinalItineraryRequirements
): ChunkedGenerationCheckpoint {
  const fingerprint = buildBriefFingerprint(requirements)

  if (existing !== undefined && existing !== null) {
    if (existing.briefFingerprint === fingerprint) {
      return {
        briefFingerprint: existing.briefFingerprint,
        partialOutline: existing.partialOutline,
        access: existing.access,
        completedChunks: { ...existing.completedChunks },
        providersUsed: [...existing.providersUsed],
      }
    }
  }

  return createEmptyCheckpoint(requirements)
}

export function getTotalChunkedGenerationSteps(durationDays: number): number {
  const boundedDays = Math.max(
    MIN_CHUNKED_DURATION_DAYS,
    Math.min(MAX_CHUNKED_DURATION_DAYS, Math.trunc(durationDays))
  )
  const chunkCount = Math.ceil(boundedDays / MAX_DAYS_PER_CHUNK)

  // 1 outline step + K day-slice chunk steps + 1 final assembly & save step
  return 1 + chunkCount + 1
}

export function formatDaySliceLabel(startDay: number, endDay: number): string {
  return startDay === endDay ? `Day ${startDay}` : `Days ${startDay}–${endDay}`
}

export function buildSavingProgress(
  durationDays: number
): ChunkedGenerationProgress {
  const totalSteps = getTotalChunkedGenerationSteps(durationDays)

  return {
    stage: "saving",
    completedSteps: totalSteps - 1,
    totalSteps,
    statusLabel: "Finalizing & saving itinerary...",
  }
}

/**
 * Produces a user-facing preservation note when partial outline/chunk progress
 * is cached for the active trip brief (e.g.
 * `"Outline & Days 1–4 saved — Retry will resume from Days 5–6"`).
 */
export function getCheckpointPreservationNote(
  checkpoint: ChunkedGenerationCheckpoint | null | undefined,
  requirements: FinalItineraryRequirements | null
): string | null {
  if (
    checkpoint === undefined ||
    checkpoint === null ||
    requirements === null ||
    checkpoint.partialOutline === null
  ) {
    return null
  }

  if (checkpoint.briefFingerprint !== buildBriefFingerprint(requirements)) {
    return null
  }

  const slices = planItineraryChunkSlices(checkpoint.partialOutline.dayOutlines)
  const nextPendingSlice = slices.find(
    (slice) =>
      checkpoint.completedChunks[
        buildChunkSliceKey(slice.startDay, slice.endDay)
      ] === undefined
  )

  if (nextPendingSlice === undefined) {
    return "Outline & all days saved — Retry will finalize your itinerary"
  }

  const completedDays = collectOrderedCompletedDays(
    slices,
    checkpoint.completedChunks
  )
  const resumeLabel = formatDaySliceLabel(
    nextPendingSlice.startDay,
    nextPendingSlice.endDay
  )

  if (completedDays.length === 0) {
    return `Outline & hotels saved — Retry will resume from ${resumeLabel}`
  }

  const firstDay = completedDays[0]?.dayNumber ?? 1
  const lastDay =
    completedDays[completedDays.length - 1]?.dayNumber ?? firstDay
  const savedRangeLabel = formatDaySliceLabel(firstDay, lastDay)

  return `Outline & ${savedRangeLabel} saved — Retry will resume from ${resumeLabel}`
}

/**
 * Orchestrates `/api/ai-itinerary/outline` followed by sequential 1-to-2-day
 * `/api/ai-itinerary/chunk` calls, supporting checkpointed partial resume from
 * the exact failed step and producing a canonical `FinalItineraryResponse`.
 */
export async function runChunkedItineraryGeneration({
  requirements,
  checkpoint: initialCheckpoint,
  signal,
  fetchImpl = fetch,
  onProgress,
  onCheckpoint,
}: RunChunkedItineraryGenerationOptions): Promise<ChunkedGenerationOutcome> {
  let checkpoint = resolveCheckpointForBrief(initialCheckpoint, requirements)

  if (
    !Number.isInteger(requirements.durationDays) ||
    requirements.durationDays < MIN_CHUNKED_DURATION_DAYS ||
    requirements.durationDays > MAX_CHUNKED_DURATION_DAYS
  ) {
    return {
      ok: false,
      aborted: false,
      code: "validation_error",
      errorMessage: `Up to ${MAX_CHUNKED_DURATION_DAYS} days are supported. Choose a duration between ${MIN_CHUNKED_DURATION_DAYS} and ${MAX_CHUNKED_DURATION_DAYS} days.`,
      checkpoint,
    }
  }

  if (isSignalAborted(signal)) {
    return {
      ok: false,
      aborted: true,
      errorMessage: "",
      checkpoint,
    }
  }

  const totalSteps = getTotalChunkedGenerationSteps(requirements.durationDays)

  // Step 0: Master trip outline (skipped on retry if already cached)
  if (checkpoint.partialOutline === null) {
    onProgress?.({
      stage: "outline",
      completedSteps: 0,
      totalSteps,
      statusLabel: `Planning hotels & ${requirements.durationDays}-day route...`,
    })

    let outlineHttpResponse: Response
    try {
      outlineHttpResponse = await fetchImpl("/api/ai-itinerary/outline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requirements }),
        signal,
      })
    } catch (error) {
      if (isSignalAborted(signal) || isFetchAbortError(error)) {
        return {
          ok: false,
          aborted: true,
          errorMessage: "",
          checkpoint,
        }
      }

      return {
        ok: false,
        aborted: false,
        errorMessage: formatFinalItineraryFailureMessage({
          reason: error instanceof Error ? error.name : "OutlineNetworkError",
        }),
        checkpoint,
      }
    }

    const rawOutlineBody = await readJsonBodySafely(outlineHttpResponse)

    if (isSignalAborted(signal)) {
      return {
        ok: false,
        aborted: true,
        errorMessage: "",
        checkpoint,
      }
    }

    const parsedOutlineEnvelope = parseOutlineResponseEnvelope(rawOutlineBody)

    if (
      !outlineHttpResponse.ok ||
      !parsedOutlineEnvelope.ok ||
      !parsedOutlineEnvelope.data.ok
    ) {
      const errorCode =
        parsedOutlineEnvelope.ok && !parsedOutlineEnvelope.data.ok
          ? parsedOutlineEnvelope.data.code
          : undefined
      const errorAccess =
        parsedOutlineEnvelope.ok && !parsedOutlineEnvelope.data.ok
          ? parsedOutlineEnvelope.data.access
          : undefined

      if (errorAccess !== undefined) {
        checkpoint = {
          ...checkpoint,
          access: errorAccess,
        }
        onCheckpoint?.(checkpoint)
      }

      return {
        ok: false,
        aborted: false,
        ...(errorCode !== undefined ? { code: errorCode } : {}),
        status: outlineHttpResponse.status,
        errorMessage: formatFinalItineraryFailureMessage({
          status: outlineHttpResponse.status,
          ...(errorCode !== undefined ? { code: errorCode } : {}),
          reason: "OutlineResponseInvalid",
        }),
        checkpoint,
      }
    }

    if (
      parsedOutlineEnvelope.data.outline.travelPlan.durationDays !==
      requirements.durationDays
    ) {
      return {
        ok: false,
        aborted: false,
        code: "validation_error",
        status: outlineHttpResponse.status,
        errorMessage: formatFinalItineraryFailureMessage({
          code: "validation_error",
          reason: "OutlineDurationMismatch",
        }),
        checkpoint,
      }
    }

    checkpoint = {
      ...checkpoint,
      partialOutline: parsedOutlineEnvelope.data.outline,
      access: parsedOutlineEnvelope.data.access ?? { tier: "free" },
      providersUsed: appendProvider(
        checkpoint.providersUsed,
        parsedOutlineEnvelope.data.providerUsed
      ),
    }
    onCheckpoint?.(checkpoint)
  }

  const outline = checkpoint.partialOutline

  if (outline === null) {
    return {
      ok: false,
      aborted: false,
      errorMessage: formatFinalItineraryFailureMessage({
        reason: "MissingOutlineState",
      }),
      checkpoint,
    }
  }

  // Steps 1..K: Sequential 1-to-2-day slices (skipping completed slices)
  const slices = planItineraryChunkSlices(outline.dayOutlines)

  for (const slice of slices) {
    if (isSignalAborted(signal)) {
      return {
        ok: false,
        aborted: true,
        errorMessage: "",
        checkpoint,
      }
    }

    const sliceKey = buildChunkSliceKey(slice.startDay, slice.endDay)

    if (checkpoint.completedChunks[sliceKey] !== undefined) {
      continue
    }

    const completedSliceCount = countCompletedSlices(
      slices,
      checkpoint.completedChunks
    )

    onProgress?.({
      stage: "chunk",
      completedSteps: 1 + completedSliceCount,
      totalSteps,
      statusLabel: `Generating ${formatDaySliceLabel(
        slice.startDay,
        slice.endDay
      )} of ${requirements.durationDays}...`,
    })

    const priorCompletedDays = collectOrderedCompletedDays(
      slices,
      checkpoint.completedChunks
    )
    const usedPlaceNames = extractUsedPlaceNamesFromDays(priorCompletedDays)

    let chunkHttpResponse: Response
    try {
      chunkHttpResponse = await fetchImpl("/api/ai-itinerary/chunk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requirements,
          startDay: slice.startDay,
          endDay: slice.endDay,
          chunkIndex: slice.chunkIndex,
          dayOutlines: slice.dayOutlines,
          usedPlaceNames,
        }),
        signal,
      })
    } catch (error) {
      if (isSignalAborted(signal) || isFetchAbortError(error)) {
        return {
          ok: false,
          aborted: true,
          errorMessage: "",
          checkpoint,
        }
      }

      return {
        ok: false,
        aborted: false,
        errorMessage: formatFinalItineraryFailureMessage({
          reason: error instanceof Error ? error.name : "ChunkNetworkError",
        }),
        checkpoint,
      }
    }

    const rawChunkBody = await readJsonBodySafely(chunkHttpResponse)

    if (isSignalAborted(signal)) {
      return {
        ok: false,
        aborted: true,
        errorMessage: "",
        checkpoint,
      }
    }

    const parsedChunkEnvelope = parseChunkResponseEnvelope(
      rawChunkBody,
      slice.startDay,
      slice.endDay
    )

    if (
      !chunkHttpResponse.ok ||
      !parsedChunkEnvelope.ok ||
      !parsedChunkEnvelope.data.ok
    ) {
      const errorCode =
        parsedChunkEnvelope.ok && !parsedChunkEnvelope.data.ok
          ? parsedChunkEnvelope.data.code
          : undefined

      return {
        ok: false,
        aborted: false,
        ...(errorCode !== undefined ? { code: errorCode } : {}),
        status: chunkHttpResponse.status,
        errorMessage: formatFinalItineraryFailureMessage({
          status: chunkHttpResponse.status,
          ...(errorCode !== undefined ? { code: errorCode } : {}),
          reason: `Chunk${sliceKey}Invalid`,
        }),
        checkpoint,
      }
    }

    checkpoint = {
      ...checkpoint,
      completedChunks: {
        ...checkpoint.completedChunks,
        [sliceKey]: parsedChunkEnvelope.data.days,
      },
      providersUsed: appendProvider(
        checkpoint.providersUsed,
        parsedChunkEnvelope.data.providerUsed
      ),
    }
    onCheckpoint?.(checkpoint)
  }

  if (isSignalAborted(signal)) {
    return {
      ok: false,
      aborted: true,
      errorMessage: "",
      checkpoint,
    }
  }

  // Final Assembly
  onProgress?.({
    stage: "assembling",
    completedSteps: 1 + slices.length,
    totalSteps,
    statusLabel: "Finalizing & saving itinerary...",
  })

  const orderedChunkDays = slices.map(
    (slice) =>
      checkpoint.completedChunks[
        buildChunkSliceKey(slice.startDay, slice.endDay)
      ] ?? []
  )
  const assembled = assembleChunkedItinerary(outline, orderedChunkDays)

  if (!assembled.ok) {
    return {
      ok: false,
      aborted: false,
      code: "validation_error",
      errorMessage: formatFinalItineraryFailureMessage({
        code: "validation_error",
        reason: "AssemblyFailed",
      }),
      checkpoint,
    }
  }

  return {
    ok: true,
    itinerary: assembled.data,
    access: checkpoint.access ?? { tier: "free" },
    checkpoint,
  }
}

function countCompletedSlices(
  slices: readonly PlannedChunkSlice[],
  completedChunks: Record<string, ItineraryDay[]>
): number {
  let count = 0
  for (const slice of slices) {
    if (
      completedChunks[buildChunkSliceKey(slice.startDay, slice.endDay)] !==
      undefined
    ) {
      count += 1
    }
  }

  return count
}

function collectOrderedCompletedDays(
  slices: readonly PlannedChunkSlice[],
  completedChunks: Record<string, ItineraryDay[]>
): ItineraryDay[] {
  const days: ItineraryDay[] = []

  for (const slice of slices) {
    const sliceDays =
      completedChunks[buildChunkSliceKey(slice.startDay, slice.endDay)]
    if (sliceDays !== undefined) {
      days.push(...sliceDays)
    }
  }

  return days.sort((left, right) => left.dayNumber - right.dayNumber)
}

function appendProvider(
  existing: readonly PoolProviderId[],
  next: PoolProviderId
): PoolProviderId[] {
  return [...existing, next]
}

async function readJsonBodySafely(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

function isSignalAborted(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true
}

function isFetchAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException || error instanceof Error) &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  )
}
