import {
  parseFinalItineraryResponse,
  type BudgetTier,
  type FinalItineraryResponse,
  type GroupType,
  type HotelRecommendation,
  type ItineraryDay,
  type ValidationResult,
} from "./contract"
import {
  validateItineraryDuration,
  type FinalItineraryErrorCode,
  type FinalItineraryRequirements,
  type TripGenerationAccessStatus,
} from "./itinerary"
import type { PoolProviderId } from "./provider-pool"

export const MIN_CHUNKED_DURATION_DAYS = 1
export const MAX_CHUNKED_DURATION_DAYS = 10
export const MAX_DAYS_PER_CHUNK = 2

const MAX_LOCATION_LENGTH = 120
const MAX_PLANNED_STOPS_PER_DAY = 8
const MAX_USED_PLACE_NAMES = 120
const MAX_PLACE_NAME_LENGTH = 160

const budgetTiers: readonly BudgetTier[] = ["budget", "mid-range", "premium"]
const groupTypes: readonly GroupType[] = [
  "solo",
  "couple",
  "family",
  "friends",
  "business",
]
const poolProviderIds: readonly PoolProviderId[] = [
  "gemini",
  "groq",
  "openrouter",
  "cloudflare",
  "cohere",
  "huggingface",
]
const chunkedErrorCodes: readonly FinalItineraryErrorCode[] = [
  "configuration_error",
  "provider_error",
  "provider_timeout",
  "provider_rate_limited",
  "provider_billing_error",
  "empty_response",
  "invalid_json",
  "schema_validation",
  "output_truncated",
  "validation_error",
]

const FORBIDDEN_CANONICAL_METADATA_KEYS = new Set([
  "lat",
  "lng",
  "latitude",
  "longitude",
  "coordinates",
  "coord",
  "geo",
  "providerPlaceId",
  "providerId",
  "placeId",
  "googlePlaceId",
  "geoapifyPlaceId",
  "photo",
  "photos",
  "image",
  "images",
  "imageUrl",
  "photoUrl",
  "thumbnailUrl",
  "rating",
  "ratings",
  "verifiedRating",
  "reviewCount",
  "stars",
])

export type ItineraryDayOutline = {
  day: number
  theme: string
  focusArea: string
  plannedStops: string[]
}

export type OutlineRequest = {
  requirements: FinalItineraryRequirements
}

export type ItineraryOutlineResponse = {
  travelPlan: FinalItineraryResponse["travelPlan"]
  summary: string
  hotels: HotelRecommendation[]
  practicalNotes?: string[]
  dayOutlines: ItineraryDayOutline[]
}

export type ChunkRequest = {
  requirements: FinalItineraryRequirements
  startDay: number
  endDay: number
  chunkIndex: number
  dayOutlines: ItineraryDayOutline[]
  usedPlaceNames: string[]
}

export type ItineraryChunkResponse = {
  days: ItineraryDay[]
}

export type PlannedChunkSlice = {
  chunkIndex: number
  startDay: number
  endDay: number
  dayOutlines: ItineraryDayOutline[]
}

export type ChunkedPromptPair = {
  systemPrompt: string
  userPrompt: string
}

export type ItineraryOutlineResponseEnvelope =
  | {
      ok: true
      outline: ItineraryOutlineResponse
      providerUsed: PoolProviderId
      access?: TripGenerationAccessStatus
    }
  | {
      ok: false
      error: string
      code?: FinalItineraryErrorCode
      access?: TripGenerationAccessStatus
    }

export type ItineraryChunkResponseEnvelope =
  | {
      ok: true
      days: ItineraryDay[]
      providerUsed: PoolProviderId
    }
  | {
      ok: false
      error: string
      code?: FinalItineraryErrorCode
    }

type JsonObject = Record<string, unknown>

const SYNTHETIC_VALIDATION_DAY: ItineraryDay = {
  dayNumber: 1,
  title: "Validation placeholder day",
  activities: [
    {
      title: "Validation placeholder activity",
      description: "Internal structural validation placeholder.",
      timeWindow: "09:00 - 10:00",
      estimatedPriceText: "Included estimate",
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
}

const SYNTHETIC_VALIDATION_TRAVEL_PLAN: FinalItineraryResponse["travelPlan"] = {
  source: "Validation Source",
  destination: "Validation Destination",
  durationDays: 1,
  budgetTier: "mid-range",
  groupSize: 2,
  groupType: "couple",
}

/**
 * Parses and validates an incoming `POST /api/ai-itinerary/outline` request
 * body, enforcing `durationDays` in `1..10`.
 */
export function parseOutlineRequest(
  value: unknown
): ValidationResult<OutlineRequest> {
  const object = asObject(value, "request")

  if (!object.ok) {
    return object
  }

  const unknownKeyError = rejectUnknownKeys(object.data, ["requirements"], "request")

  if (unknownKeyError !== null) {
    return validationError(unknownKeyError)
  }

  const requirements = parseChunkedRequirements(
    object.data.requirements,
    "requirements"
  )

  if (!requirements.ok) {
    return requirements
  }

  return {
    ok: true,
    data: {
      requirements: requirements.data,
    },
  }
}

/**
 * Parses and validates an incoming `POST /api/ai-itinerary/chunk` request body,
 * enforcing `1 <= startDay <= endDay <= durationDays <= 10`, at most 2 days per
 * chunk (`endDay - startDay <= 1`), matching `dayOutlines` for the slice, and
 * sanitized `usedPlaceNames`.
 */
export function parseChunkRequest(value: unknown): ValidationResult<ChunkRequest> {
  const object = asObject(value, "request")

  if (!object.ok) {
    return object
  }

  const unknownKeyError = rejectUnknownKeys(
    object.data,
    [
      "requirements",
      "startDay",
      "endDay",
      "chunkIndex",
      "dayOutlines",
      "usedPlaceNames",
    ],
    "request"
  )

  if (unknownKeyError !== null) {
    return validationError(unknownKeyError)
  }

  const requirements = parseChunkedRequirements(
    object.data.requirements,
    "requirements"
  )

  if (!requirements.ok) {
    return requirements
  }

  const maxDay = requirements.data.durationDays
  const startDay = readIntegerInRange(
    object.data,
    "startDay",
    1,
    maxDay,
    "request"
  )

  if (!startDay.ok) {
    return startDay
  }

  const endDay = readIntegerInRange(
    object.data,
    "endDay",
    startDay.data,
    maxDay,
    "request"
  )

  if (!endDay.ok) {
    return endDay
  }

  if (endDay.data - startDay.data > MAX_DAYS_PER_CHUNK - 1) {
    return validationError(
      `request slice ${startDay.data}..${endDay.data} exceeds maximum ${MAX_DAYS_PER_CHUNK} days per chunk`
    )
  }

  const chunkIndex = readIntegerInRange(
    object.data,
    "chunkIndex",
    0,
    MAX_CHUNKED_DURATION_DAYS - 1,
    "request"
  )

  if (!chunkIndex.ok) {
    return chunkIndex
  }

  const expectedSliceLength = endDay.data - startDay.data + 1
  const dayOutlines = parseDayOutlinesForRange(
    object.data.dayOutlines,
    startDay.data,
    expectedSliceLength,
    "request.dayOutlines"
  )

  if (!dayOutlines.ok) {
    return dayOutlines
  }

  const usedPlaceNames = parseUsedPlaceNames(
    object.data.usedPlaceNames,
    "request.usedPlaceNames"
  )

  if (!usedPlaceNames.ok) {
    return usedPlaceNames
  }

  return {
    ok: true,
    data: {
      requirements: requirements.data,
      startDay: startDay.data,
      endDay: endDay.data,
      chunkIndex: chunkIndex.data,
      dayOutlines: dayOutlines.data,
      usedPlaceNames: usedPlaceNames.data,
    },
  }
}

/**
 * Validates raw parsed JSON from an outline generation call against the
 * canonical `travelPlan` and `hotels` contract rules plus sequential `1..N`
 * `dayOutlines`.
 */
export function validateItineraryOutlineResponse(
  value: unknown,
  expectedDurationDays: number
): ValidationResult<ItineraryOutlineResponse> {
  if (
    !Number.isInteger(expectedDurationDays) ||
    expectedDurationDays < MIN_CHUNKED_DURATION_DAYS ||
    expectedDurationDays > MAX_CHUNKED_DURATION_DAYS
  ) {
    return validationError(
      `expectedDurationDays must be an integer between ${MIN_CHUNKED_DURATION_DAYS} and ${MAX_CHUNKED_DURATION_DAYS}`
    )
  }

  const object = asObject(value, "outline")

  if (!object.ok) {
    return object
  }

  const forbiddenRootKey = findForbiddenMetadataKey(object.data)
  if (forbiddenRootKey !== null) {
    return validationError(
      `outline.${forbiddenRootKey} is forbidden canonical provider metadata`
    )
  }

  const unknownKeyError = rejectUnknownKeys(
    object.data,
    ["travelPlan", "summary", "hotels", "practicalNotes", "dayOutlines"],
    "outline"
  )

  if (unknownKeyError !== null) {
    return validationError(unknownKeyError)
  }

  const normalizedTravelPlan = normalizeNullableOptionalKeys(
    object.data.travelPlan,
    ["groupType"]
  )
  const normalizedHotels = Array.isArray(object.data.hotels)
    ? object.data.hotels.map((hotel) =>
        normalizeNullableOptionalKeys(hotel, ["area", "address", "priceTier"])
      )
    : object.data.hotels

  if (Array.isArray(normalizedHotels)) {
    for (let index = 0; index < normalizedHotels.length; index += 1) {
      const hotelObj = normalizedHotels[index]
      if (isPlainObject(hotelObj)) {
        const forbiddenHotelKey = findForbiddenMetadataKey(hotelObj)
        if (forbiddenHotelKey !== null) {
          return validationError(
            `hotels[${index}].${forbiddenHotelKey} is forbidden canonical provider metadata`
          )
        }
      }
    }
  }

  const hasPracticalNotes =
    "practicalNotes" in object.data && object.data.practicalNotes !== null

  // Delegate travelPlan, summary, hotels, and practicalNotes to the canonical
  // contract parser in `lib/ai/contract.ts` so rules never drift.
  const canonicalCore = parseFinalItineraryResponse({
    travelPlan: normalizedTravelPlan,
    summary: object.data.summary,
    hotels: normalizedHotels,
    ...(hasPracticalNotes ? { practicalNotes: object.data.practicalNotes } : {}),
    itinerary: [SYNTHETIC_VALIDATION_DAY],
  })

  if (!canonicalCore.ok) {
    return canonicalCore
  }

  if (canonicalCore.data.hotels.length === 0) {
    return validationError("hotels must contain at least one hotel recommendation")
  }

  if (canonicalCore.data.travelPlan.durationDays !== expectedDurationDays) {
    return validationError(
      `outline travelPlan.durationDays (${canonicalCore.data.travelPlan.durationDays}) did not match requested duration (${expectedDurationDays})`
    )
  }

  const dayOutlines = parseDayOutlinesForRange(
    object.data.dayOutlines,
    1,
    expectedDurationDays,
    "dayOutlines"
  )

  if (!dayOutlines.ok) {
    return dayOutlines
  }

  return {
    ok: true,
    data: {
      travelPlan: canonicalCore.data.travelPlan,
      summary: canonicalCore.data.summary,
      hotels: canonicalCore.data.hotels,
      ...(canonicalCore.data.practicalNotes !== undefined
        ? { practicalNotes: canonicalCore.data.practicalNotes }
        : {}),
      dayOutlines: dayOutlines.data,
    },
  }
}

/**
 * Validates raw parsed JSON from a 1-to-2-day chunk generation call against the
 * requested `startDay..endDay` range and the canonical `ItineraryDay` contract.
 */
export function validateItineraryChunkResponse(
  value: unknown,
  startDay: number,
  endDay: number
): ValidationResult<ItineraryChunkResponse> {
  if (
    !Number.isInteger(startDay) ||
    !Number.isInteger(endDay) ||
    startDay < MIN_CHUNKED_DURATION_DAYS ||
    endDay < startDay ||
    endDay > MAX_CHUNKED_DURATION_DAYS
  ) {
    return validationError(
      `invalid chunk day bounds ${startDay}..${endDay} (must be within 1..${MAX_CHUNKED_DURATION_DAYS})`
    )
  }

  const expectedCount = endDay - startDay + 1

  if (expectedCount > MAX_DAYS_PER_CHUNK) {
    return validationError(
      `chunk slice ${startDay}..${endDay} exceeds maximum ${MAX_DAYS_PER_CHUNK} days per chunk`
    )
  }

  const object = asObject(value, "chunk")

  if (!object.ok) {
    return object
  }

  const forbiddenRootKey = findForbiddenMetadataKey(object.data)
  if (forbiddenRootKey !== null) {
    return validationError(
      `chunk.${forbiddenRootKey} is forbidden canonical provider metadata`
    )
  }

  const unknownKeyError = rejectUnknownKeys(object.data, ["days"], "chunk")

  if (unknownKeyError !== null) {
    return validationError(unknownKeyError)
  }

  if (!Array.isArray(object.data.days)) {
    return validationError("chunk.days must be an array")
  }

  if (object.data.days.length !== expectedCount) {
    return validationError(
      `chunk.days length (${object.data.days.length}) did not match expected slice count (${expectedCount})`
    )
  }

  const normalizedDays = object.data.days.map(normalizeWireDayOptionalNulls)

  for (let dayIndex = 0; dayIndex < normalizedDays.length; dayIndex += 1) {
    const dayCandidate = normalizedDays[dayIndex]
    const forbiddenPath = findNestedForbiddenMetadataPath(
      dayCandidate,
      `days[${dayIndex}]`
    )
    if (forbiddenPath !== null) {
      return validationError(
        `${forbiddenPath} is forbidden canonical provider metadata`
      )
    }
  }

  // Delegate day/activity/place validation directly to `parseFinalItineraryResponse`
  // from `lib/ai/contract.ts`.
  const canonicalDaysResult = parseFinalItineraryResponse({
    travelPlan: SYNTHETIC_VALIDATION_TRAVEL_PLAN,
    summary: "Chunk structural validation",
    hotels: [],
    itinerary: normalizedDays,
  })

  if (!canonicalDaysResult.ok) {
    return canonicalDaysResult
  }

  const validatedDays = canonicalDaysResult.data.itinerary

  for (let index = 0; index < expectedCount; index += 1) {
    const expectedDayNumber = startDay + index
    const actualDay = validatedDays[index]

    if (actualDay === undefined || actualDay.dayNumber !== expectedDayNumber) {
      return validationError(
        `chunk.days[${index}].dayNumber (${actualDay?.dayNumber ?? "missing"}) did not match expected day ${expectedDayNumber}`
      )
    }
  }

  return {
    ok: true,
    data: {
      days: validatedDays,
    },
  }
}

/**
 * Pure assembly helper that merges all chunk slices with the trip outline,
 * verifies complete `1..N` sequential coverage with zero missing or duplicate
 * days, and validates the final payload through `parseFinalItineraryResponse`
 * and `validateItineraryDuration`.
 */
export function assembleChunkedItinerary(
  outline: ItineraryOutlineResponse,
  chunks: readonly (ItineraryChunkResponse | readonly ItineraryDay[])[]
): ValidationResult<FinalItineraryResponse> {
  const expectedDuration = outline.travelPlan.durationDays

  if (
    !Number.isInteger(expectedDuration) ||
    expectedDuration < MIN_CHUNKED_DURATION_DAYS ||
    expectedDuration > MAX_CHUNKED_DURATION_DAYS
  ) {
    return validationError(
      `outline durationDays must be between ${MIN_CHUNKED_DURATION_DAYS} and ${MAX_CHUNKED_DURATION_DAYS}`
    )
  }

  if (outline.dayOutlines.length !== expectedDuration) {
    return validationError(
      "outline.dayOutlines length did not match outline.travelPlan.durationDays"
    )
  }

  const collectedDays: ItineraryDay[] = []

  for (const chunk of chunks) {
    const chunkDays: readonly ItineraryDay[] =
      "days" in chunk ? chunk.days : chunk
    for (const day of chunkDays) {
      collectedDays.push(day)
    }
  }

  const seenDayNumbers = new Set<number>()

  for (const day of collectedDays) {
    if (!Number.isInteger(day.dayNumber)) {
      return validationError("chunk dayNumber must be an integer")
    }

    if (day.dayNumber < 1 || day.dayNumber > expectedDuration) {
      return validationError(
        `chunk dayNumber ${day.dayNumber} is outside expected trip range 1..${expectedDuration}`
      )
    }

    if (seenDayNumbers.has(day.dayNumber)) {
      return validationError(
        `duplicate itinerary day ${day.dayNumber} found during chunk assembly`
      )
    }

    seenDayNumbers.add(day.dayNumber)
  }

  for (let expectedDay = 1; expectedDay <= expectedDuration; expectedDay += 1) {
    if (!seenDayNumbers.has(expectedDay)) {
      return validationError(
        `missing itinerary day ${expectedDay} during chunk assembly`
      )
    }
  }

  const sortedDays = [...collectedDays].sort(
    (left, right) => left.dayNumber - right.dayNumber
  )

  const candidate: FinalItineraryResponse = {
    travelPlan: outline.travelPlan,
    summary: outline.summary,
    hotels: outline.hotels,
    itinerary: sortedDays,
    ...(outline.practicalNotes !== undefined
      ? { practicalNotes: outline.practicalNotes }
      : {}),
  }

  const parsedFinal = parseFinalItineraryResponse(candidate)

  if (!parsedFinal.ok) {
    return parsedFinal
  }

  return validateItineraryDuration(parsedFinal.data, expectedDuration)
}

/**
 * Splits a validated `dayOutlines` list (`1..N`) into ordered 1-to-2-day chunk
 * slices ready for `/api/ai-itinerary/chunk`.
 */
export function planItineraryChunkSlices(
  dayOutlines: readonly ItineraryDayOutline[]
): PlannedChunkSlice[] {
  const slices: PlannedChunkSlice[] = []

  for (
    let offset = 0;
    offset < dayOutlines.length;
    offset += MAX_DAYS_PER_CHUNK
  ) {
    const sliceOutlines = dayOutlines.slice(offset, offset + MAX_DAYS_PER_CHUNK)
    const first = sliceOutlines[0]
    const last = sliceOutlines[sliceOutlines.length - 1]

    if (first !== undefined && last !== undefined) {
      slices.push({
        chunkIndex: slices.length,
        startDay: first.day,
        endDay: last.day,
        dayOutlines: [...sliceOutlines],
      })
    }
  }

  return slices
}

/**
 * Extracts deduplicated `specific_place` names from generated itinerary days so
 * subsequent chunks can avoid repeating venues.
 */
export function extractUsedPlaceNamesFromDays(
  days: readonly ItineraryDay[]
): string[] {
  const seenNormalized = new Set<string>()
  const names: string[] = []

  for (const day of days) {
    for (const activity of day.activities) {
      if (
        activity.place?.kind === "specific_place" &&
        typeof activity.place.name === "string"
      ) {
        const trimmed = activity.place.name.trim()
        const normalizedKey = trimmed.toLowerCase()

        if (
          trimmed.length > 0 &&
          trimmed.length <= MAX_PLACE_NAME_LENGTH &&
          !seenNormalized.has(normalizedKey)
        ) {
          seenNormalized.add(normalizedKey)
          names.push(trimmed)
        }
      }
    }
  }

  return names.slice(0, MAX_USED_PLACE_NAMES)
}

/**
 * Builds the system and user prompts for Call A (`POST /api/ai-itinerary/outline`).
 */
export function buildOutlinePrompts(
  requirements: FinalItineraryRequirements
): ChunkedPromptPair {
  const systemPrompt = [
    "You are an expert travel itinerary architect.",
    "Respond with ONLY one valid JSON object (no markdown code fences, comments, or extra prose).",
    "Required top-level JSON keys ONLY: \"travelPlan\", \"summary\", \"hotels\", \"practicalNotes\", \"dayOutlines\".",
    "1. \"travelPlan\": Echo the exact user trip fields: { \"source\", \"destination\", \"durationDays\", \"budgetTier\", \"groupSize\", \"groupType\" }.",
    "2. \"summary\": 2 crisp sentences summarizing the overall trip flow and pacing.",
    "3. \"hotels\": Array of 2 to 4 realistic hotel recommendations matching the destination and budgetTier. Each hotel object may ONLY contain keys: \"name\", \"description\" (1 concise sentence), \"area\", \"address\" (omit if uncertain), \"priceTier\" (\"budget\" | \"mid-range\" | \"premium\"), and \"estimatedPriceText\" (clearly labeled as a generated estimate).",
    "4. \"practicalNotes\": Array of 2 to 4 concise, practical travel tips as strings.",
    `5. "dayOutlines": Array of EXACTLY ${requirements.durationDays} objects with sequential "day" integers from 1 to ${requirements.durationDays}. Each object MUST contain ONLY: { "day": number, "theme": string, "focusArea": string, "plannedStops": string[] }.`,
    "Assign each day a distinct neighborhood/focusArea and 2 to 3 real, specific named anchor stops in \"plannedStops\" so no attraction or venue is repeated across different days.",
    "STRICT FORBIDDEN FIELDS: Never include lat, lng, latitude, longitude, coordinates, placeId, providerPlaceId, image, imageUrl, photo, rating, stars, or reviewCount anywhere in the JSON. External place enrichment resolves canonical coordinates and media later.",
  ].join("\n")

  const userPrompt = [
    "Create the master trip outline JSON for these requirements:",
    `Source: ${requirements.source}`,
    `Destination: ${requirements.destination}`,
    `Duration days: ${requirements.durationDays}`,
    `Budget tier: ${requirements.budgetTier}`,
    `Group size: ${requirements.groupSize}`,
    `Group type: ${requirements.groupType}`,
  ].join("\n")

  return { systemPrompt, userPrompt }
}

/**
 * Builds the system and user prompts for Call B (`POST /api/ai-itinerary/chunk`).
 */
export function buildChunkPrompts(request: ChunkRequest): ChunkedPromptPair {
  const expectedCount = request.endDay - request.startDay + 1
  const dayRangeLabel =
    request.startDay === request.endDay
      ? `Day ${request.startDay}`
      : `Days ${request.startDay} to ${request.endDay}`

  const systemPrompt = [
    "You are an expert day-by-day travel itinerary writer generating one slice of a multi-day trip.",
    "Respond with ONLY one valid JSON object (no markdown code fences, comments, or extra prose).",
    "Required top-level JSON key ONLY: { \"days\": [...] }.",
    `"days" MUST contain EXACTLY ${expectedCount} day object(s) with sequential "dayNumber" values matching ${request.startDay}..${request.endDay}.`,
    "Each day object MUST contain ONLY keys: \"dayNumber\" (integer), \"title\" (concise day title matching the assigned theme), and \"activities\" (array of 3 to 4 well-paced activities).",
    "Each activity object MUST contain ONLY keys: \"title\", \"description\", \"timeOfDay\", \"timeWindow\", \"duration\", \"estimatedPriceText\", \"place\":",
    "- Keep every \"description\" concise: 1 to 2 crisp sentences with practical context and zero filler.",
    "- \"timeOfDay\": one of \"morning\", \"afternoon\", \"evening\", \"night\", \"flexible\".",
    "- \"timeWindow\": e.g. \"09:00 - 11:30\".",
    "- \"duration\": e.g. \"2.5 hours\".",
    "- \"estimatedPriceText\": generated cost estimate string (do not claim verified live ticket prices or availability).",
    "- \"place\" MUST contain ONLY keys: { \"kind\", \"name\", \"addressHint\", \"areaHint\", \"originHint\", \"destinationHint\" }:",
    "  * Use \"kind\": \"specific_place\" ONLY for a real, named searchable venue, attraction, landmark, restaurant, terminal, or station. Set \"name\" to the exact proper place name, set helpful \"areaHint\"/\"addressHint\" strings or null, and set \"originHint\" and \"destinationHint\" to null.",
    "  * Use \"kind\": \"generic_activity\" for check-in, rest, free exploration, or meals at an unspecified local spot. Set \"name\" to null.",
    "  * Use \"kind\": \"transport\" for intercity or airport/station transfers. Set \"name\" to null and populate \"originHint\" and \"destinationHint\".",
    "Follow the assigned dayOutlines (theme, focusArea, plannedStops) for this slice.",
    "DEDUPLICATION RULE: Never reuse or revisit any venue listed under \"Already used places to avoid\", and do not repeat specific places within this slice.",
    "STRICT FORBIDDEN FIELDS: Never include lat, lng, latitude, longitude, coordinates, placeId, providerPlaceId, image, imageUrl, photo, rating, stars, or reviewCount anywhere in the JSON.",
  ].join("\n")

  const avoidedList =
    request.usedPlaceNames.length > 0
      ? request.usedPlaceNames.join(", ")
      : "None yet"

  const userPrompt = [
    `Generate the detailed itinerary JSON for ${dayRangeLabel} of a ${request.requirements.durationDays}-day trip.`,
    `Source: ${request.requirements.source}`,
    `Destination: ${request.requirements.destination}`,
    `Budget tier: ${request.requirements.budgetTier}`,
    `Group size: ${request.requirements.groupSize}`,
    `Group type: ${request.requirements.groupType}`,
    `Assigned day outlines JSON: ${JSON.stringify(request.dayOutlines)}`,
    `Already used places to avoid: ${avoidedList}`,
  ].join("\n")

  return { systemPrompt, userPrompt }
}

export function parseOutlineResponseEnvelope(
  value: unknown
): ValidationResult<ItineraryOutlineResponseEnvelope> {
  const object = asObject(value, "response")

  if (!object.ok) {
    return object
  }

  const unknownKeyError = rejectUnknownKeys(
    object.data,
    ["ok", "outline", "providerUsed", "error", "code", "access"],
    "response"
  )

  if (unknownKeyError !== null) {
    return validationError(unknownKeyError)
  }

  const access =
    object.data.access === undefined
      ? undefined
      : parseEnvelopeAccessStatus(object.data.access)

  if (access !== undefined && !access.ok) {
    return access
  }

  if (object.data.ok !== true) {
    const error = readStringInRange(object.data, "error", 1, 240, "response")
    if (!error.ok) {
      return error
    }

    const code =
      object.data.code === undefined
        ? undefined
        : readEnum(object.data, "code", chunkedErrorCodes, "response")

    if (code !== undefined && !code.ok) {
      return code
    }

    return {
      ok: true,
      data: {
        ok: false,
        error: error.data,
        ...(code !== undefined ? { code: code.data } : {}),
        ...(access !== undefined ? { access: access.data } : {}),
      },
    }
  }

  const providerUsed = readEnum(
    object.data,
    "providerUsed",
    poolProviderIds,
    "response"
  )

  if (!providerUsed.ok) {
    return providerUsed
  }

  const outlineObj = asObject(object.data.outline, "response.outline")
  if (!outlineObj.ok) {
    return outlineObj
  }

  const travelPlanObj = asObject(
    outlineObj.data.travelPlan,
    "response.outline.travelPlan"
  )
  if (!travelPlanObj.ok) {
    return travelPlanObj
  }

  const durationDays = readIntegerInRange(
    travelPlanObj.data,
    "durationDays",
    MIN_CHUNKED_DURATION_DAYS,
    MAX_CHUNKED_DURATION_DAYS,
    "response.outline.travelPlan"
  )
  if (!durationDays.ok) {
    return durationDays
  }

  const outline = validateItineraryOutlineResponse(
    object.data.outline,
    durationDays.data
  )
  if (!outline.ok) {
    return outline
  }

  return {
    ok: true,
    data: {
      ok: true,
      outline: outline.data,
      providerUsed: providerUsed.data,
      ...(access !== undefined ? { access: access.data } : {}),
    },
  }
}

function parseEnvelopeAccessStatus(
  value: unknown
): ValidationResult<TripGenerationAccessStatus> {
  const object = asObject(value, "response.access")

  if (!object.ok) {
    return object
  }

  const unknownKeyError = rejectUnknownKeys(
    object.data,
    ["tier", "notice"],
    "response.access"
  )

  if (unknownKeyError !== null) {
    return validationError(unknownKeyError)
  }

  const tier = readEnum(
    object.data,
    "tier",
    ["free", "premium"],
    "response.access"
  )

  if (!tier.ok) {
    return tier
  }

  const notice =
    object.data.notice === undefined
      ? undefined
      : readStringInRange(object.data, "notice", 1, 180, "response.access")

  if (notice !== undefined && !notice.ok) {
    return notice
  }

  return {
    ok: true,
    data: {
      tier: tier.data,
      ...(notice !== undefined ? { notice: notice.data } : {}),
    },
  }
}

export function parseChunkResponseEnvelope(
  value: unknown,
  startDay: number,
  endDay: number
): ValidationResult<ItineraryChunkResponseEnvelope> {
  const object = asObject(value, "response")

  if (!object.ok) {
    return object
  }

  const unknownKeyError = rejectUnknownKeys(
    object.data,
    ["ok", "days", "providerUsed", "error", "code"],
    "response"
  )

  if (unknownKeyError !== null) {
    return validationError(unknownKeyError)
  }

  if (object.data.ok !== true) {
    const error = readStringInRange(object.data, "error", 1, 240, "response")
    if (!error.ok) {
      return error
    }

    const code =
      object.data.code === undefined
        ? undefined
        : readEnum(object.data, "code", chunkedErrorCodes, "response")

    if (code !== undefined && !code.ok) {
      return code
    }

    return {
      ok: true,
      data: {
        ok: false,
        error: error.data,
        ...(code !== undefined ? { code: code.data } : {}),
      },
    }
  }

  const providerUsed = readEnum(
    object.data,
    "providerUsed",
    poolProviderIds,
    "response"
  )

  if (!providerUsed.ok) {
    return providerUsed
  }

  const validatedChunk = validateItineraryChunkResponse(
    { days: object.data.days },
    startDay,
    endDay
  )

  if (!validatedChunk.ok) {
    return validatedChunk
  }

  return {
    ok: true,
    data: {
      ok: true,
      days: validatedChunk.data.days,
      providerUsed: providerUsed.data,
    },
  }
}

function parseChunkedRequirements(
  value: unknown,
  path: string
): ValidationResult<FinalItineraryRequirements> {
  const object = asObject(value, path)

  if (!object.ok) {
    return object
  }

  const unknownKeyError = rejectUnknownKeys(
    object.data,
    [
      "source",
      "destination",
      "durationDays",
      "budgetTier",
      "groupSize",
      "groupType",
    ],
    path
  )

  if (unknownKeyError !== null) {
    return validationError(unknownKeyError)
  }

  const source = readStringInRange(
    object.data,
    "source",
    1,
    MAX_LOCATION_LENGTH,
    path
  )
  const destination = readStringInRange(
    object.data,
    "destination",
    1,
    MAX_LOCATION_LENGTH,
    path
  )
  const durationDays = readIntegerInRange(
    object.data,
    "durationDays",
    MIN_CHUNKED_DURATION_DAYS,
    MAX_CHUNKED_DURATION_DAYS,
    path
  )
  const budgetTier = readEnum(object.data, "budgetTier", budgetTiers, path)
  const groupSize = readIntegerInRange(object.data, "groupSize", 1, 20, path)
  const groupType = readEnum(object.data, "groupType", groupTypes, path)

  if (!source.ok) {
    return source
  }
  if (!destination.ok) {
    return destination
  }
  if (!durationDays.ok) {
    return durationDays
  }
  if (!budgetTier.ok) {
    return budgetTier
  }
  if (!groupSize.ok) {
    return groupSize
  }
  if (!groupType.ok) {
    return groupType
  }

  return {
    ok: true,
    data: {
      source: source.data,
      destination: destination.data,
      durationDays: durationDays.data,
      budgetTier: budgetTier.data,
      groupSize: groupSize.data,
      groupType: groupType.data,
    },
  }
}

function parseDayOutlinesForRange(
  value: unknown,
  startDay: number,
  expectedLength: number,
  path: string
): ValidationResult<ItineraryDayOutline[]> {
  if (!Array.isArray(value)) {
    return validationError(`${path} must be an array`)
  }

  if (value.length !== expectedLength) {
    return validationError(
      `${path} length (${value.length}) must equal ${expectedLength}`
    )
  }

  const outlines: ItineraryDayOutline[] = []

  for (let index = 0; index < value.length; index += 1) {
    const itemPath = `${path}[${index}]`
    const expectedDay = startDay + index
    const parsedItem = parseSingleDayOutline(value[index], expectedDay, itemPath)

    if (!parsedItem.ok) {
      return parsedItem
    }

    outlines.push(parsedItem.data)
  }

  return { ok: true, data: outlines }
}

function parseSingleDayOutline(
  value: unknown,
  expectedDay: number,
  path: string
): ValidationResult<ItineraryDayOutline> {
  const object = asObject(value, path)

  if (!object.ok) {
    return object
  }

  const forbiddenKey = findForbiddenMetadataKey(object.data)
  if (forbiddenKey !== null) {
    return validationError(
      `${path}.${forbiddenKey} is forbidden canonical provider metadata`
    )
  }

  const unknownKeyError = rejectUnknownKeys(
    object.data,
    ["day", "theme", "focusArea", "plannedStops"],
    path
  )

  if (unknownKeyError !== null) {
    return validationError(unknownKeyError)
  }

  const day = readIntegerInRange(
    object.data,
    "day",
    MIN_CHUNKED_DURATION_DAYS,
    MAX_CHUNKED_DURATION_DAYS,
    path
  )

  if (!day.ok) {
    return day
  }

  if (day.data !== expectedDay) {
    return validationError(
      `${path}.day (${day.data}) must equal sequential day ${expectedDay}`
    )
  }

  const theme = readStringInRange(object.data, "theme", 1, 180, path)
  const focusArea = readStringInRange(object.data, "focusArea", 1, 160, path)

  if (!theme.ok) {
    return theme
  }
  if (!focusArea.ok) {
    return focusArea
  }

  if (!Array.isArray(object.data.plannedStops)) {
    return validationError(`${path}.plannedStops must be an array`)
  }

  if (
    object.data.plannedStops.length < 1 ||
    object.data.plannedStops.length > MAX_PLANNED_STOPS_PER_DAY
  ) {
    return validationError(
      `${path}.plannedStops must contain 1 to ${MAX_PLANNED_STOPS_PER_DAY} stops`
    )
  }

  const plannedStops: string[] = []

  for (
    let stopIndex = 0;
    stopIndex < object.data.plannedStops.length;
    stopIndex += 1
  ) {
    const rawStop = object.data.plannedStops[stopIndex]

    if (typeof rawStop !== "string") {
      return validationError(
        `${path}.plannedStops[${stopIndex}] must be a string`
      )
    }

    const trimmedStop = rawStop.trim()

    if (trimmedStop.length === 0 || trimmedStop.length > MAX_PLACE_NAME_LENGTH) {
      return validationError(
        `${path}.plannedStops[${stopIndex}] must be 1 to ${MAX_PLACE_NAME_LENGTH} characters`
      )
    }

    plannedStops.push(trimmedStop)
  }

  return {
    ok: true,
    data: {
      day: day.data,
      theme: theme.data,
      focusArea: focusArea.data,
      plannedStops,
    },
  }
}

function parseUsedPlaceNames(
  value: unknown,
  path: string
): ValidationResult<string[]> {
  if (!Array.isArray(value)) {
    return validationError(`${path} must be an array`)
  }

  if (value.length > MAX_USED_PLACE_NAMES) {
    return validationError(
      `${path} must not exceed ${MAX_USED_PLACE_NAMES} items`
    )
  }

  const deduplicated: string[] = []
  const seen = new Set<string>()

  for (let index = 0; index < value.length; index += 1) {
    const entry = value[index]

    if (typeof entry !== "string") {
      return validationError(`${path}[${index}] must be a string`)
    }

    const trimmed = entry.trim()

    if (trimmed.length > MAX_PLACE_NAME_LENGTH) {
      return validationError(
        `${path}[${index}] must not exceed ${MAX_PLACE_NAME_LENGTH} characters`
      )
    }

    if (trimmed.length > 0) {
      const key = trimmed.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        deduplicated.push(trimmed)
      }
    }
  }

  return { ok: true, data: deduplicated }
}

function normalizeWireDayOptionalNulls(dayValue: unknown): unknown {
  if (!isPlainObject(dayValue)) {
    return dayValue
  }

  const copy: JsonObject = { ...dayValue }

  if (Array.isArray(copy.activities)) {
    copy.activities = copy.activities.map((activity) =>
      normalizeNullableOptionalKeys(activity, ["timeOfDay", "duration"])
    )
  }

  return copy
}

function normalizeNullableOptionalKeys(
  value: unknown,
  optionalKeys: readonly string[]
): unknown {
  if (!isPlainObject(value)) {
    return value
  }

  const copy: JsonObject = { ...value }

  for (const key of optionalKeys) {
    if (copy[key] === null) {
      delete copy[key]
    }
  }

  return copy
}

function findForbiddenMetadataKey(object: JsonObject): string | null {
  for (const key of Object.keys(object)) {
    if (FORBIDDEN_CANONICAL_METADATA_KEYS.has(key)) {
      return key
    }
  }

  return null
}

function findNestedForbiddenMetadataPath(
  value: unknown,
  path: string
): string | null {
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const found = findNestedForbiddenMetadataPath(
        value[index],
        `${path}[${index}]`
      )
      if (found !== null) {
        return found
      }
    }

    return null
  }

  if (!isPlainObject(value)) {
    return null
  }

  const directKey = findForbiddenMetadataKey(value)
  if (directKey !== null) {
    return `${path}.${directKey}`
  }

  for (const [key, child] of Object.entries(value)) {
    const found = findNestedForbiddenMetadataPath(child, `${path}.${key}`)
    if (found !== null) {
      return found
    }
  }

  return null
}

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function asObject(value: unknown, path: string): ValidationResult<JsonObject> {
  if (!isPlainObject(value)) {
    return validationError(`${path} must be an object`)
  }

  return { ok: true, data: value }
}

function rejectUnknownKeys(
  object: JsonObject,
  allowedKeys: readonly string[],
  path: string
): string | null {
  const allowed = new Set(allowedKeys)
  const unknownKey = Object.keys(object).find((key) => !allowed.has(key))

  return unknownKey === undefined
    ? null
    : `${path}.${unknownKey} is not allowed`
}

function readStringInRange(
  object: JsonObject,
  key: string,
  minLength: number,
  maxLength: number,
  path: string
): ValidationResult<string> {
  const value = object[key]

  if (typeof value !== "string") {
    return validationError(`${path}.${key} must be a string`)
  }

  const trimmed = value.trim()

  if (trimmed.length < minLength || trimmed.length > maxLength) {
    return validationError(
      `${path}.${key} must be ${minLength} to ${maxLength} characters`
    )
  }

  return { ok: true, data: trimmed }
}

function readIntegerInRange(
  object: JsonObject,
  key: string,
  minimum: number,
  maximum: number,
  path: string
): ValidationResult<number> {
  const value = object[key]

  if (typeof value !== "number" || !Number.isInteger(value)) {
    return validationError(`${path}.${key} must be an integer`)
  }

  if (value < minimum || value > maximum) {
    return validationError(
      `${path}.${key} must be between ${minimum} and ${maximum}`
    )
  }

  return { ok: true, data: value }
}

function readEnum<T extends string>(
  object: JsonObject,
  key: string,
  allowedValues: readonly T[],
  path: string
): ValidationResult<T> {
  const value = object[key]

  if (typeof value !== "string" || !allowedValues.includes(value as T)) {
    return validationError(`${path}.${key} is not supported`)
  }

  return { ok: true, data: value as T }
}

function validationError(error: string): ValidationResult<never> {
  return { ok: false, error }
}
