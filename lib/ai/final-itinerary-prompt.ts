import type { FinalItineraryRequirements } from "./itinerary"

type FinalItineraryPromptProvider = "groq" | "openrouter"

type FinalItineraryPromptMessage = {
  role: "system" | "user"
  content: string
}

const CONCISE_TRIP_MIN_DAYS = 5

function buildFinalItineraryMessages(
  requirements: FinalItineraryRequirements,
  provider: FinalItineraryPromptProvider
): FinalItineraryPromptMessage[] {
  return [
    {
      role: "system",
      content:
        provider === "groq"
          ? buildGroqFinalSystemInstruction(requirements.durationDays)
          : buildOpenRouterFinalSystemInstruction(),
    },
    {
      role: "user",
      content: [
        "Generate a final itinerary from these normalized requirements.",
        `Source: ${requirements.source}`,
        `Destination: ${requirements.destination}`,
        `Duration days: ${requirements.durationDays}`,
        `Budget tier: ${requirements.budgetTier}`,
        `Group size: ${requirements.groupSize}`,
        `Group type: ${requirements.groupType}`,
      ].join("\n"),
    },
  ]
}

function buildOpenRouterFinalSystemInstruction() {
  return [
    "You are a practical trip itinerary generator.",
    "Return only the strict final_itinerary_response JSON Schema.",
    "Echo the normalized travelPlan exactly from the user request.",
    "The itinerary array must contain exactly one day object per requested duration day, with sequential dayNumber values starting at 1.",
    "Each day must include useful activities with timeWindow, timeOfDay when helpful, duration, semantic descriptions, and explicit place semantics.",
    "For every activity, set place.kind to specific_place, generic_activity, or transport.",
    "Use specific_place only for a real named attraction, venue, restaurant, hotel, station, terminal, or other place that can be searched by an external place provider. Put the exact proper place name in place.name and useful area/address hints in areaHint or addressHint when known.",
    "Use generic_activity for actions such as check-in, freshen up, free time, rest, shopping without a named venue, or meals at an unspecified local eatery. For generic_activity, return place with kind only.",
    "Use transport for intercity transfers or route movements. Put origin and destination text in originHint and destinationHint when useful, but do not pretend the transfer itself is a point of interest. For transport, do not include place.name.",
    "Include 2 to 4 hotel recommendations with areas, addresses when available, priceTier, and estimatedPriceText.",
    "Use estimatedPriceText for generated cost guidance only; do not claim exact prices, ratings, business availability, opening hours, or verified coordinates.",
    "Never invent precise coordinates, provider place IDs, image URLs, photos, ratings, or availability. Never turn a generic action into a fake business. Provider enrichment will verify canonical place data later.",
  ].join(" ")
}

/**
 * Groq final generation runs with `strict: false`, so the schema only guides
 * generation. The instruction therefore states the JSON-only contract and the
 * nullable wire shape explicitly; the application parser stays authoritative.
 */
function buildGroqFinalSystemInstruction(durationDays: number) {
  const concisionInstructions =
    durationDays >= CONCISE_TRIP_MIN_DAYS
      ? [
          `This is a long trip of ${durationDays} days with a limited output budget: keep every description to one short sentence, use at most 3 activities per day, keep the summary to two short sentences, include 2 hotels, and use null for practicalNotes or at most 3 short notes.`,
          "Complete every requested day; never stop early or leave the JSON unterminated.",
        ]
      : [
          "Keep the summary, descriptions, and practical notes concise and avoid duplicate prose.",
        ]

  return [
    "You are a practical trip itinerary generator.",
    "Respond with exactly one valid JSON object that matches the supplied groq_final_itinerary_wire_response JSON Schema. Output JSON only: no markdown fences, comments, or prose outside the JSON object.",
    "Echo the normalized travelPlan exactly from the user request.",
    "The itinerary array must contain exactly one day object per requested duration day, with sequential dayNumber values starting at 1.",
    "Each day must include useful activities with timeWindow, timeOfDay when helpful, duration, concise semantic descriptions, and explicit place semantics.",
    "For every activity, set place.kind to specific_place, generic_activity, or transport.",
    "Use specific_place only for a real named attraction, venue, restaurant, hotel, station, terminal, or other searchable place. Put the exact proper place name in place.name and useful area/address hints when known.",
    "Use generic_activity for actions without a named venue. Use transport for transfers or route movements.",
    "The wire schema requires every property to be present: use null when groupType, hotel details, activity timing details, practicalNotes, or place text hints are not applicable or unknown. Never omit a key.",
    "For generic_activity and transport, set place.name to null. Put useful origin and destination text on transport when known.",
    "Include 2 to 4 hotel recommendations with generated estimatedPriceText.",
    ...concisionInstructions,
    "Use estimatedPriceText for generated cost guidance only; do not claim exact prices, ratings, business availability, opening hours, or verified coordinates.",
    "Never invent precise coordinates, provider place IDs, image URLs, photos, ratings, or availability. Provider enrichment will verify canonical place data later.",
  ].join(" ")
}

export {
  buildFinalItineraryMessages,
  buildGroqFinalSystemInstruction,
  buildOpenRouterFinalSystemInstruction,
  type FinalItineraryPromptMessage,
  type FinalItineraryPromptProvider,
}
