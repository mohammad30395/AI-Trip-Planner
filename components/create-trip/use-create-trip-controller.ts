"use client"

import { useEffect, useReducer, useRef } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@clerk/nextjs"
import { useConvexAuth, useMutation } from "convex/react"

import { api } from "@/convex/_generated/api"
import type { FinalItineraryResponse } from "@/lib/ai/contract"
import { parseTripConversationResponseEnvelope } from "@/lib/ai/conversation"
import type { FinalItineraryRequirements } from "@/lib/ai/itinerary"
import { toStoredFinalItineraryPayload } from "@/lib/ai/itinerary-storage"
import {
  formatSaveTripMutationError,
  getConvexTokenReadinessError,
  getSaveTripReadinessError,
} from "@/lib/convex/save-trip-errors"
import {
  createUserSafeError,
  formatUserSafeErrorMessage,
} from "@/lib/errors/user-safe-error"

import {
  buildBriefFingerprint,
  buildSavingProgress,
  getCheckpointPreservationNote,
  runChunkedItineraryGeneration,
  type ChunkedGenerationCheckpoint,
} from "./chunked-generation"
import { formatFinalItineraryFailureMessage } from "./final-itinerary-error"
import {
  buildUserMessage,
  createTripReducer,
  getCompactRequirements,
  getCurrentSelector,
  getFinalItineraryRequirements,
  getRecentConversationContext,
  initialCreateTripState,
  validateCurrentStep,
  type BudgetTier,
  type CreateTripState,
  type GroupSelection,
  type TripRequirements,
  type UISelector,
} from "./create-trip-flow"

type CreateTripController = {
  state: CreateTripState
  selector: UISelector
  submitCurrentRequirements: () => Promise<void>
  generateFinalItinerary: () => Promise<void>
  resetFlow: () => void
  saveTrip: () => Promise<void>
  selectBudget: (value: BudgetTier) => Promise<void>
  submitDestination: (value: string) => Promise<void>
  submitDuration: (value: number) => Promise<void>
  submitGroup: (value: GroupSelection) => Promise<void>
  submitSource: (value: string) => Promise<void>
}

function useCreateTripController(): CreateTripController {
  const router = useRouter()
  const [state, dispatch] = useReducer(
    createTripReducer,
    initialCreateTripState
  )
  const clerkAuth = useAuth()
  const convexAuth = useConvexAuth()
  const saveGeneratedTrip = useMutation(api.trips.saveGeneratedTrip)
  const requestSequence = useRef(0)
  const finalRequestSequence = useRef(0)
  const isFinalRunActiveRef = useRef(false)
  const saveRequestKey = useRef<string | null>(null)
  const checkpointRef = useRef<ChunkedGenerationCheckpoint | null>(null)
  const pendingController = useRef<AbortController | null>(null)
  const pendingFinalController = useRef<AbortController | null>(null)
  const selector = getCurrentSelector(state.currentStep)

  useEffect(() => {
    return () => {
      requestSequence.current += 1
      finalRequestSequence.current += 1
      isFinalRunActiveRef.current = false
      pendingController.current?.abort()
      pendingFinalController.current?.abort()
      checkpointRef.current = null
    }
  }, [])

  function clearFinalCheckpointIfBriefChanged(nextRequirements: TripRequirements) {
    if (checkpointRef.current === null) {
      return
    }

    const normalized = getFinalItineraryRequirements(nextRequirements)

    if (
      normalized === null ||
      buildBriefFingerprint(normalized) !==
        checkpointRef.current.briefFingerprint
    ) {
      finalRequestSequence.current += 1
      isFinalRunActiveRef.current = false
      pendingFinalController.current?.abort()
      pendingFinalController.current = null
      checkpointRef.current = null
      saveRequestKey.current = null
    }
  }

  async function submitRequirements(requirements: TripRequirements) {
    if (state.isLoading || state.isGeneratingFinal || state.isSavingTrip) {
      return
    }

    clearFinalCheckpointIfBriefChanged(requirements)

    const validationError = validateCurrentStep(state.currentStep, requirements)

    if (validationError !== null) {
      dispatch({
        type: "localValidationFailed",
        requirements,
        error: validationError,
      })
      return
    }

    if (state.currentStep === "review") {
      dispatch({ type: "markReadyForFinal" })
      return
    }

    if (state.currentStep === "readyForFinal") {
      return
    }

    const userMessage = buildUserMessage(state.currentStep, requirements)
    const requestId = requestSequence.current + 1
    const controller = new AbortController()

    requestSequence.current = requestId
    pendingController.current?.abort()
    pendingController.current = controller

    dispatch({
      type: "aiRequestStarted",
      requirements,
      userMessage,
    })

    try {
      const response = await fetch("/api/ai-model", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: getRecentConversationContext(state.messages, userMessage),
          requirements: getCompactRequirements(requirements),
        }),
        signal: controller.signal,
      })

      const responseBody: unknown = await response.json()
      const parsedResponse = parseTripConversationResponseEnvelope(responseBody)

      if (!response.ok || !parsedResponse.ok) {
        throw new Error("Conversation response validation failed.")
      }

      if (requestSequence.current !== requestId) {
        return
      }

      dispatch({
        type: "aiRequestSucceeded",
        response: parsedResponse.data,
      })
    } catch (error) {
      if (controller.signal.aborted || requestSequence.current !== requestId) {
        return
      }

      dispatch({
        type: "aiRequestFailed",
        error: formatUserSafeErrorMessage(
          createUserSafeError({
            code: "model_output_invalid",
            title: "Assistant response unavailable",
            message:
              "Your trip fields are preserved. Retry this step when you are ready.",
            retry: "same_stage",
            diagnostic: {
              source: "ai-model",
              reason: error instanceof Error ? error.name : "UnknownError",
            },
          })
        ),
      })
    } finally {
      if (requestSequence.current === requestId) {
        pendingController.current = null
      }
    }
  }

  async function persistItinerary(
    itinerary: FinalItineraryResponse,
    requirements: FinalItineraryRequirements,
    showSavingProgress: boolean
  ) {
    const readinessError = getSaveTripReadinessError(convexAuth)

    if (readinessError !== null) {
      if (convexAuth.isLoading) {
        dispatch({
          type: "saveTripFailed",
          error: readinessError,
        })
        return
      }

      const tokenStatus = await getClerkConvexTokenStatus({
        getToken: clerkAuth.getToken,
        isLoaded: clerkAuth.isLoaded,
        isSignedIn: clerkAuth.isSignedIn,
      })
      const tokenError = getConvexTokenReadinessError(tokenStatus)

      if (tokenError !== null) {
        dispatch({
          type: "saveTripFailed",
          error: tokenError,
        })
        return
      }
    }

    if (saveRequestKey.current === null) {
      saveRequestKey.current = crypto.randomUUID()
    }

    dispatch({
      type: "saveTripStarted",
      ...(showSavingProgress
        ? { progress: buildSavingProgress(requirements.durationDays) }
        : {}),
    })

    try {
      const tripId = await saveGeneratedTrip({
        saveRequestKey: saveRequestKey.current,
        source: requirements.source,
        destination: requirements.destination,
        durationDays: requirements.durationDays,
        budget: requirements.budgetTier,
        groupSize: requirements.groupSize,
        groupType: requirements.groupType,
        generatedTripPayload: toStoredFinalItineraryPayload(itinerary),
      })

      dispatch({ type: "saveTripSucceeded", tripId })
      router.push(`/view-trip/${tripId}`)
    } catch (error) {
      dispatch({
        type: "saveTripFailed",
        error: formatSaveTripMutationError(error),
      })
    }
  }

  async function generateFinalItinerary() {
    if (
      isFinalRunActiveRef.current ||
      state.isLoading ||
      state.isGeneratingFinal ||
      state.isSavingTrip ||
      state.currentStep !== "readyForFinal"
    ) {
      return
    }

    const requirements = getFinalItineraryRequirements(state.requirements)

    if (requirements === null) {
      dispatch({
        type: "finalGenerationFailed",
        error:
          "Complete all trip requirements (up to 10 days) before generating an itinerary.",
      })
      return
    }

    // If a complete itinerary was already assembled and the user explicitly
    // clicks "Retry Generation", clear the finished checkpoint to regenerate.
    if (state.finalItinerary !== null) {
      checkpointRef.current = null
      saveRequestKey.current = null
    }

    isFinalRunActiveRef.current = true
    const requestId = finalRequestSequence.current + 1
    const controller = new AbortController()

    finalRequestSequence.current = requestId
    pendingFinalController.current?.abort()
    pendingFinalController.current = controller

    dispatch({ type: "finalGenerationStarted" })

    try {
      const outcome = await runChunkedItineraryGeneration({
        requirements,
        checkpoint: checkpointRef.current,
        signal: controller.signal,
        onCheckpoint: (updatedCheckpoint) => {
          if (finalRequestSequence.current !== requestId) {
            return
          }
          checkpointRef.current = updatedCheckpoint
        },
        onProgress: (progress) => {
          if (finalRequestSequence.current !== requestId) {
            return
          }
          dispatch({
            type: "finalGenerationProgressUpdated",
            progress,
            access: checkpointRef.current?.access,
          })
        },
      })

      if (
        (!outcome.ok && outcome.aborted) ||
        controller.signal.aborted ||
        finalRequestSequence.current !== requestId
      ) {
        return
      }

      checkpointRef.current = outcome.checkpoint

      if (!outcome.ok) {
        dispatch({
          type: "finalGenerationFailed",
          error: outcome.errorMessage,
          partialRetryNote: getCheckpointPreservationNote(
            outcome.checkpoint,
            requirements
          ),
          access: outcome.checkpoint.access,
        })
        return
      }

      saveRequestKey.current = crypto.randomUUID()

      dispatch({
        type: "finalGenerationSucceeded",
        itinerary: outcome.itinerary,
        access: outcome.access,
      })

      await persistItinerary(outcome.itinerary, requirements, true)
    } catch (error) {
      if (
        controller.signal.aborted ||
        finalRequestSequence.current !== requestId
      ) {
        return
      }

      dispatch({
        type: "finalGenerationFailed",
        error: formatFinalItineraryFailureMessage({
          reason: error instanceof Error ? error.name : "UnknownError",
        }),
        partialRetryNote: getCheckpointPreservationNote(
          checkpointRef.current,
          requirements
        ),
        access: checkpointRef.current?.access,
      })
    } finally {
      if (finalRequestSequence.current === requestId) {
        isFinalRunActiveRef.current = false
        pendingFinalController.current = null
      }
    }
  }

  async function saveTrip() {
    if (
      state.isSavingTrip ||
      state.isGeneratingFinal ||
      state.finalItinerary === null
    ) {
      return
    }

    const requirements = getFinalItineraryRequirements(state.requirements)

    if (requirements === null) {
      dispatch({
        type: "saveTripFailed",
        error: "Complete all trip requirements before saving the itinerary.",
      })
      return
    }

    await persistItinerary(state.finalItinerary, requirements, false)
  }

  function resetFlow() {
    requestSequence.current += 1
    finalRequestSequence.current += 1
    isFinalRunActiveRef.current = false
    saveRequestKey.current = null
    checkpointRef.current = null
    pendingController.current?.abort()
    pendingFinalController.current?.abort()
    pendingController.current = null
    pendingFinalController.current = null
    dispatch({ type: "reset" })
  }

  return {
    state,
    selector,
    submitCurrentRequirements: () => submitRequirements(state.requirements),
    generateFinalItinerary,
    resetFlow,
    saveTrip,
    selectBudget: (value) =>
      submitRequirements({
        ...state.requirements,
        budgetTier: value,
      }),
    submitDestination: (value) =>
      submitRequirements({
        ...state.requirements,
        destination: value.trim(),
      }),
    submitDuration: (value) =>
      submitRequirements({
        ...state.requirements,
        durationDays: value,
      }),
    submitGroup: (value) =>
      submitRequirements({
        ...state.requirements,
        groupSize: value.groupSize,
        groupType: value.groupType,
      }),
    submitSource: (value) =>
      submitRequirements({
        ...state.requirements,
        source: value.trim(),
      }),
  }
}

type ClerkTokenProbe = {
  isLoaded: boolean
  isSignedIn: boolean | undefined
  getToken: (options: {
    template?: "convex"
    skipCache?: boolean
  }) => Promise<string | null>
}

async function getClerkConvexTokenStatus({
  getToken,
  isLoaded,
  isSignedIn,
}: ClerkTokenProbe) {
  if (!isLoaded || !isSignedIn) {
    return "missing" as const
  }

  try {
    const token = await getToken({
      template: "convex",
      skipCache: true,
    })

    return token === null ? ("missing" as const) : ("available" as const)
  } catch {
    return "unknown" as const
  }
}

export { useCreateTripController, type CreateTripController }
