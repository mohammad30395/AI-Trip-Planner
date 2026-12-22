import { auth } from "@clerk/nextjs/server"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const openAiMocks = vi.hoisted(() => ({
  chatCreate: vi.fn(),
}))

vi.mock("@clerk/nextjs/server", () => ({
  auth: {
    protect: vi.fn(),
  },
}))

vi.mock("openai", () => {
  class MockAPIConnectionTimeoutError extends Error {}
  class MockAPIUserAbortError extends Error {}
  class MockRateLimitError extends Error {
    readonly status = 429
    readonly headers: Headers

    constructor(
      _status: 429,
      _error: object | undefined,
      _message: string | undefined,
      headers: Headers
    ) {
      super("rate limited")
      this.headers = headers
    }
  }

  class MockOpenAI {
    readonly chat = {
      completions: {
        create: openAiMocks.chatCreate,
      },
    }
    readonly post = vi.fn()
  }

  return {
    default: MockOpenAI,
    APIConnectionTimeoutError: MockAPIConnectionTimeoutError,
    APIUserAbortError: MockAPIUserAbortError,
    RateLimitError: MockRateLimitError,
  }
})

import { APIConnectionTimeoutError, RateLimitError } from "openai"

import { POST } from "@/app/api/ai-itinerary/route"
import { completeOneDayWireFixture } from "@/tests/helpers/groq-final-one-day"

const originalEnvironment = {
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  GROQ_MODEL: process.env.GROQ_MODEL,
  GROQ_ITINERARY_MODEL: process.env.GROQ_ITINERARY_MODEL,
  AI_ITINERARY_PROVIDER: process.env.AI_ITINERARY_PROVIDER,
}

beforeEach(() => {
  process.env.GROQ_API_KEY = "unit-test-secret"
  process.env.GROQ_MODEL = "unit-test-model"
  delete process.env.GROQ_ITINERARY_MODEL
  delete process.env.AI_ITINERARY_PROVIDER
  openAiMocks.chatCreate.mockReset()
  vi.mocked(auth.protect).mockResolvedValue({
    userId: "user_test",
    has: vi.fn(() => false),
  } as unknown as Awaited<ReturnType<typeof auth.protect>>)
})

afterEach(() => {
  for (const [name, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) {
      delete process.env[name]
    } else {
      process.env[name] = value
    }
  }
})

describe("AI itinerary route with the real Groq adapter (mocked SDK)", () => {
  test("retries a single HTTP 400 json_validate_failed and returns the itinerary", async () => {
    mockFailure(jsonValidateFailed())
    mockCompletion(JSON.stringify(completeOneDayWireFixture))

    const response = await POST(jsonRequest())
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toMatchObject({
      ok: true,
      itinerary: { itinerary: [{ dayNumber: 1 }] },
    })
    expect(openAiMocks.chatCreate).toHaveBeenCalledTimes(2)
  })

  test("returns a sanitized 502 after the single retry is exhausted", async () => {
    mockFailure(jsonValidateFailed())
    mockFailure(jsonValidateFailed())

    const response = await POST(jsonRequest())
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body).toMatchObject({ ok: false, code: "provider_error" })
    expect(JSON.stringify(body)).not.toContain("unit-test-secret")
    expect(openAiMocks.chatCreate).toHaveBeenCalledTimes(2)
  })

  test("does not retry HTTP 429 and maps it to provider_rate_limited", async () => {
    mockFailure(
      new RateLimitError(429, undefined, "rate limited", new Headers())
    )

    const response = await POST(jsonRequest())
    const body = await response.json()

    expect(response.status).toBe(429)
    expect(body).toMatchObject({ ok: false, code: "provider_rate_limited" })
    expect(openAiMocks.chatCreate).toHaveBeenCalledOnce()
  })

  test("does not retry HTTP 402 and maps it to provider_billing_error", async () => {
    mockFailure(providerFailure(402))

    const response = await POST(jsonRequest())
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body).toMatchObject({ ok: false, code: "provider_billing_error" })
    expect(openAiMocks.chatCreate).toHaveBeenCalledOnce()
  })

  test("does not retry a provider timeout and maps it to a 504", async () => {
    mockFailure(new APIConnectionTimeoutError())

    const response = await POST(jsonRequest())
    const body = await response.json()

    expect(response.status).toBe(504)
    expect(body).toMatchObject({ ok: false, code: "provider_timeout" })
    expect(openAiMocks.chatCreate).toHaveBeenCalledOnce()
  })

  test("does not retry HTTP 401 and never leaks provider details", async () => {
    mockFailure(providerFailure(401, `bad key ${process.env.GROQ_API_KEY}`))

    const response = await POST(jsonRequest())
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body).toEqual({
      ok: false,
      error: "Final itinerary generation failed.",
      code: "provider_error",
      access: { tier: "free" },
    })
    expect(openAiMocks.chatCreate).toHaveBeenCalledOnce()
  })

  test("uses GROQ_ITINERARY_MODEL for the final request when configured", async () => {
    process.env.GROQ_ITINERARY_MODEL = "unit-test-itinerary-model"
    mockCompletion(JSON.stringify(completeOneDayWireFixture))

    const response = await POST(jsonRequest())

    expect(response.status).toBe(200)
    expect(openAiMocks.chatCreate.mock.calls[0]?.[0]).toMatchObject({
      model: "unit-test-itinerary-model",
      response_format: { json_schema: { strict: false } },
    })
  })
})

function mockCompletion(content: string) {
  openAiMocks.chatCreate.mockReturnValueOnce({
    withResponse: vi.fn().mockResolvedValue({
      data: {
        model: "unit-test-model",
        choices: [{ finish_reason: "stop", message: { content } }],
        usage: {
          prompt_tokens: 1_200,
          completion_tokens: 600,
          total_tokens: 1_800,
        },
      },
      response: new Response(null),
    }),
  })
}

function mockFailure(error: unknown) {
  openAiMocks.chatCreate.mockReturnValueOnce({
    withResponse: vi.fn().mockRejectedValue(error),
  })
}

function providerFailure(status: number, message = "provider failure") {
  return Object.assign(new Error(message), {
    status,
    type: "invalid_request_error",
    headers: new Headers(),
  })
}

function jsonValidateFailed() {
  const providerError = {
    message: "Failed to generate JSON.",
    type: "invalid_request_error",
    code: "json_validate_failed",
    failed_generation: "{ truncated",
  }

  return Object.assign(new Error(providerError.message), {
    status: 400,
    type: providerError.type,
    code: providerError.code,
    error: providerError,
    headers: new Headers(),
  })
}

function jsonRequest() {
  return new Request("http://localhost/api/ai-itinerary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requirements: {
        source: "Dhaka",
        destination: "Cox's Bazar",
        durationDays: 1,
        budgetTier: "mid-range",
        groupSize: 2,
        groupType: "couple",
      },
    }),
  })
}
