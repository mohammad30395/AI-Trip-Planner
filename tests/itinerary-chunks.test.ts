import { describe, expect, test } from "vitest"

import {
  parseFinalItineraryResponse,
  type ItineraryDay,
} from "@/lib/ai/contract"
import {
  validateItineraryDuration,
  type FinalItineraryRequirements,
} from "@/lib/ai/itinerary"
import {
  assembleChunkedItinerary,
  buildChunkPrompts,
  buildOutlinePrompts,
  extractUsedPlaceNamesFromDays,
  parseChunkRequest,
  parseChunkResponseEnvelope,
  parseOutlineRequest,
  parseOutlineResponseEnvelope,
  planItineraryChunkSlices,
  validateItineraryChunkResponse,
  validateItineraryOutlineResponse,
  type ItineraryChunkResponse,
  type ItineraryDayOutline,
  type ItineraryOutlineResponse,
} from "@/lib/ai/itinerary-chunks"

function sampleRequirements(durationDays: number): FinalItineraryRequirements {
  return {
    source: "Dhaka",
    destination: "Tokyo",
    durationDays,
    budgetTier: "mid-range",
    groupSize: 2,
    groupType: "couple",
  }
}

function makeDayOutline(day: number): ItineraryDayOutline {
  return {
    day,
    theme: `Day ${day} Cultural Discovery`,
    focusArea: `Area ${day}`,
    plannedStops: [`Anchor Landmark ${day}A`, `Anchor Venue ${day}B`],
  }
}

function sampleOutline(durationDays: number): ItineraryOutlineResponse {
  return {
    travelPlan: sampleRequirements(durationDays),
    summary: "A balanced Tokyo journey across distinct neighborhoods.",
    hotels: [
      {
        name: "Shinjuku Grand Stay",
        description: "Convenient mid-range hotel near transit.",
        area: "Shinjuku",
        priceTier: "mid-range",
        estimatedPriceText: "Estimated $150-$190/night",
      },
      {
        name: "Ueno Parkside Inn",
        description: "Quiet stay close to museums and rail links.",
        area: "Ueno",
        priceTier: "mid-range",
        estimatedPriceText: "Estimated $130-$170/night",
      },
    ],
    practicalNotes: [
      "Pick up a rechargeable IC transit card on arrival.",
      "Reserve popular evening dining spots in advance.",
    ],
    dayOutlines: Array.from({ length: durationDays }, (_, index) =>
      makeDayOutline(index + 1)
    ),
  }
}

function makeDay(dayNumber: number): ItineraryDay {
  return {
    dayNumber,
    title: `Day ${dayNumber}: Area ${dayNumber} Highlights`,
    activities: [
      {
        title: `Morning at Landmark ${dayNumber}`,
        description: "Start early to explore the grounds comfortably.",
        timeOfDay: "morning",
        timeWindow: "09:00 - 11:30",
        duration: "2.5 hours",
        estimatedPriceText: "Estimated $12 entry",
        place: {
          kind: "specific_place",
          name: `Anchor Landmark ${dayNumber}A`,
          addressHint: null,
          areaHint: `Area ${dayNumber}`,
          originHint: null,
          destinationHint: null,
        },
      },
      {
        title: "Neighborhood Lunch Break",
        description: "Enjoy lunch at a casual local eatery nearby.",
        timeOfDay: "afternoon",
        timeWindow: "12:00 - 13:30",
        duration: "1.5 hours",
        estimatedPriceText: "Estimated $15-$25 per person",
        place: {
          kind: "generic_activity",
          name: null,
          addressHint: null,
          areaHint: `Area ${dayNumber}`,
          originHint: null,
          destinationHint: null,
        },
      },
      {
        title: `Afternoon Visit to Venue ${dayNumber}`,
        description: "Explore exhibitions and surrounding gardens.",
        timeOfDay: "afternoon",
        timeWindow: "14:30 - 17:00",
        duration: "2.5 hours",
        estimatedPriceText: "Estimated $18 entry",
        place: {
          kind: "specific_place",
          name: `Anchor Venue ${dayNumber}B`,
          addressHint: null,
          areaHint: `Area ${dayNumber}`,
          originHint: null,
          destinationHint: null,
        },
      },
    ],
  }
}

describe("outline request and response validation", () => {
  test("parses valid outline requests bounded to 1..10 days and rejects >10 days", () => {
    const valid = parseOutlineRequest({
      requirements: sampleRequirements(10),
    })
    expect(valid.ok).toBe(true)

    const tooLong = parseOutlineRequest({
      requirements: sampleRequirements(11),
    })
    expect(tooLong.ok).toBe(false)
    if (!tooLong.ok) {
      expect(tooLong.error).toContain("between 1 and 10")
    }

    const zeroDays = parseOutlineRequest({
      requirements: sampleRequirements(0),
    })
    expect(zeroDays.ok).toBe(false)
  })

  test("validates canonical outline payloads and normalizes nullable optional wire fields", () => {
    const rawWireOutline = {
      ...sampleOutline(3),
      practicalNotes: null,
      hotels: [
        {
          name: "Asakusa View Stay",
          description: "Comfortable rooms near historic streets.",
          area: "Asakusa",
          address: null,
          priceTier: null,
          estimatedPriceText: "Estimated $140/night",
        },
      ],
    }

    const validated = validateItineraryOutlineResponse(rawWireOutline, 3)

    expect(validated.ok).toBe(true)
    if (validated.ok) {
      expect(validated.data.dayOutlines).toHaveLength(3)
      expect(validated.data.practicalNotes).toBeUndefined()
      expect(validated.data.hotels[0]).toEqual({
        name: "Asakusa View Stay",
        description: "Comfortable rooms near historic streets.",
        area: "Asakusa",
        estimatedPriceText: "Estimated $140/night",
      })
    }
  })

  test("rejects outlines with wrong dayOutlines count, non-sequential days, or empty hotels", () => {
    const wrongLength = validateItineraryOutlineResponse(sampleOutline(2), 3)
    expect(wrongLength.ok).toBe(false)

    const nonSequential = {
      ...sampleOutline(2),
      dayOutlines: [makeDayOutline(1), { ...makeDayOutline(2), day: 3 }],
    }
    expect(validateItineraryOutlineResponse(nonSequential, 2).ok).toBe(false)

    const noHotels = {
      ...sampleOutline(2),
      hotels: [],
    }
    expect(validateItineraryOutlineResponse(noHotels, 2).ok).toBe(false)
  })

  test.each([
    ["hotel lat", (base: ItineraryOutlineResponse) => ({
      ...base,
      hotels: [{ ...base.hotels[0], lat: 35.6895 }],
    })],
    ["hotel placeId", (base: ItineraryOutlineResponse) => ({
      ...base,
      hotels: [{ ...base.hotels[0], placeId: "ChIJ123" }],
    })],
    ["hotel imageUrl", (base: ItineraryOutlineResponse) => ({
      ...base,
      hotels: [{ ...base.hotels[0], imageUrl: "https://example.com/h.jpg" }],
    })],
    ["hotel rating", (base: ItineraryOutlineResponse) => ({
      ...base,
      hotels: [{ ...base.hotels[0], rating: 4.7 }],
    })],
    ["dayOutline coordinates", (base: ItineraryOutlineResponse) => ({
      ...base,
      dayOutlines: [{ ...base.dayOutlines[0], coordinates: [35.6, 139.7] }],
    })],
  ])("rejects forbidden canonical metadata in outline (%s)", (_label, mutate) => {
    const mutated = mutate(sampleOutline(1))
    const result = validateItineraryOutlineResponse(mutated, 1)

    expect(result.ok).toBe(false)
  })
})

describe("chunk request and response validation", () => {
  test("accepts 1-day and 2-day chunk requests and rejects >2 days or mismatched outlines", () => {
    const outline = sampleOutline(5)

    const validTwoDay = parseChunkRequest({
      requirements: outline.travelPlan,
      startDay: 1,
      endDay: 2,
      chunkIndex: 0,
      dayOutlines: outline.dayOutlines.slice(0, 2),
      usedPlaceNames: [" Meiji Shrine ", "meiji shrine", "Senso-ji"],
    })

    expect(validTwoDay.ok).toBe(true)
    if (validTwoDay.ok) {
      expect(validTwoDay.data.usedPlaceNames).toEqual([
        "Meiji Shrine",
        "Senso-ji",
      ])
    }

    const threeDayChunk = parseChunkRequest({
      requirements: outline.travelPlan,
      startDay: 1,
      endDay: 3,
      chunkIndex: 0,
      dayOutlines: outline.dayOutlines.slice(0, 3),
      usedPlaceNames: [],
    })
    expect(threeDayChunk.ok).toBe(false)
    if (!threeDayChunk.ok) {
      expect(threeDayChunk.error).toContain("exceeds maximum 2 days")
    }

    const wrongSliceOutlines = parseChunkRequest({
      requirements: outline.travelPlan,
      startDay: 3,
      endDay: 4,
      chunkIndex: 1,
      dayOutlines: outline.dayOutlines.slice(0, 2),
      usedPlaceNames: [],
    })
    expect(wrongSliceOutlines.ok).toBe(false)
  })

  test("validates 1-to-2-day chunk responses and rejects wrong day ranges or >2-day slices", () => {
    const validSlice = validateItineraryChunkResponse(
      { days: [makeDay(3), makeDay(4)] },
      3,
      4
    )
    expect(validSlice.ok).toBe(true)

    const wrongDayNumbers = validateItineraryChunkResponse(
      { days: [makeDay(1), makeDay(2)] },
      3,
      4
    )
    expect(wrongDayNumbers.ok).toBe(false)

    const wrongCount = validateItineraryChunkResponse(
      { days: [makeDay(3)] },
      3,
      4
    )
    expect(wrongCount.ok).toBe(false)

    const overTwoDays = validateItineraryChunkResponse(
      { days: [makeDay(1), makeDay(2), makeDay(3)] },
      1,
      3
    )
    expect(overTwoDays.ok).toBe(false)
  })

  test.each([
    ["place lat/lng", () => {
      const day = makeDay(1)
      return {
        days: [
          {
            ...day,
            activities: [
              {
                ...day.activities[0],
                place: {
                  ...day.activities[0]?.place,
                  lat: 35.6586,
                  lng: 139.7454,
                },
              },
            ],
          },
        ],
      }
    }],
    ["place providerPlaceId", () => {
      const day = makeDay(1)
      return {
        days: [
          {
            ...day,
            activities: [
              {
                ...day.activities[0],
                place: {
                  ...day.activities[0]?.place,
                  providerPlaceId: "geo_12345",
                },
              },
            ],
          },
        ],
      }
    }],
    ["activity image", () => {
      const day = makeDay(1)
      return {
        days: [
          {
            ...day,
            activities: [
              {
                ...day.activities[0],
                image: "https://example.com/photo.jpg",
              },
            ],
          },
        ],
      }
    }],
    ["activity rating", () => {
      const day = makeDay(1)
      return {
        days: [
          {
            ...day,
            activities: [
              {
                ...day.activities[0],
                rating: 4.9,
              },
            ],
          },
        ],
      }
    }],
  ])("rejects forbidden canonical metadata in chunk (%s)", (_label, buildInvalid) => {
    const result = validateItineraryChunkResponse(buildInvalid(), 1, 1)
    expect(result.ok).toBe(false)
  })
})

describe("chunk planning, assembly, and prompt builders", () => {
  test.each([1, 5, 10])(
    "plans 2-day slices and assembles a complete canonical %i-day FinalItineraryResponse",
    (durationDays) => {
      const outline = sampleOutline(durationDays)
      const plannedSlices = planItineraryChunkSlices(outline.dayOutlines)

      expect(plannedSlices).toHaveLength(Math.ceil(durationDays / 2))

      const chunks: ItineraryChunkResponse[] = plannedSlices.map((slice) => ({
        days: Array.from(
          { length: slice.endDay - slice.startDay + 1 },
          (_, offset) => makeDay(slice.startDay + offset)
        ),
      }))

      // Reverse chunk order to confirm assembly sorts deterministically.
      const assembled = assembleChunkedItinerary(
        outline,
        [...chunks].reverse()
      )

      expect(assembled.ok).toBe(true)
      if (assembled.ok) {
        expect(assembled.data.itinerary).toHaveLength(durationDays)
        expect(
          assembled.data.itinerary.map((day) => day.dayNumber)
        ).toEqual(
          Array.from({ length: durationDays }, (_, index) => index + 1)
        )
        expect(parseFinalItineraryResponse(assembled.data).ok).toBe(true)
        expect(
          validateItineraryDuration(assembled.data, durationDays).ok
        ).toBe(true)
      }
    }
  )

  test("rejects missing or duplicate days during chunk assembly", () => {
    const outline = sampleOutline(5)

    const duplicateDay2 = assembleChunkedItinerary(outline, [
      { days: [makeDay(1), makeDay(2)] },
      { days: [makeDay(2), makeDay(3)] },
      { days: [makeDay(4), makeDay(5)] },
    ])
    expect(duplicateDay2.ok).toBe(false)
    if (!duplicateDay2.ok) {
      expect(duplicateDay2.error).toContain("duplicate itinerary day 2")
    }

    const missingDay4 = assembleChunkedItinerary(outline, [
      { days: [makeDay(1), makeDay(2)] },
      { days: [makeDay(3)] },
      { days: [makeDay(5)] },
    ])
    expect(missingDay4.ok).toBe(false)
    if (!missingDay4.ok) {
      expect(missingDay4.error).toContain("missing itinerary day 4")
    }
  })

  test("extracts deduplicated specific_place names and embeds usedPlaceNames avoidance in prompts", () => {
    const used = extractUsedPlaceNamesFromDays([makeDay(1), makeDay(2)])
    expect(used).toEqual([
      "Anchor Landmark 1A",
      "Anchor Venue 1B",
      "Anchor Landmark 2A",
      "Anchor Venue 2B",
    ])

    const outlinePrompts = buildOutlinePrompts(sampleRequirements(8))
    expect(outlinePrompts.systemPrompt).toContain("EXACTLY 8 objects")
    expect(outlinePrompts.systemPrompt).toContain("Never include lat, lng")

    const chunkPrompts = buildChunkPrompts({
      requirements: sampleRequirements(8),
      startDay: 3,
      endDay: 4,
      chunkIndex: 1,
      dayOutlines: [makeDayOutline(3), makeDayOutline(4)],
      usedPlaceNames: used,
    })
    expect(chunkPrompts.systemPrompt).toContain("1 to 2 crisp sentences")
    expect(chunkPrompts.systemPrompt).toContain("3 to 4 well-paced activities")
    expect(chunkPrompts.userPrompt).toContain(
      "Already used places to avoid: Anchor Landmark 1A, Anchor Venue 1B"
    )
  })

  test("validates outline and chunk HTTP response envelopes", () => {
    const outlineEnvelope = parseOutlineResponseEnvelope({
      ok: true,
      outline: sampleOutline(2),
      providerUsed: "gemini",
      access: { tier: "free" },
    })
    expect(outlineEnvelope.ok).toBe(true)

    const chunkEnvelope = parseChunkResponseEnvelope(
      {
        ok: true,
        days: [makeDay(1), makeDay(2)],
        providerUsed: "groq",
      },
      1,
      2
    )
    expect(chunkEnvelope.ok).toBe(true)
  })
})
