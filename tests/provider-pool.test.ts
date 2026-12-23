import { beforeEach, describe, expect, test, vi } from "vitest"

type CapturedCreateInvocation = {
  clientOptions: Record<string, unknown>
  body: Record<string, unknown>
  requestOptions: Record<string, unknown> | undefined
}

const openAiMocks = vi.hoisted(() => ({
  clientConfigs: [] as Record<string, unknown>[],
  invocations: [] as CapturedCreateInvocation[],
  nextHandler: [] as Array<
    (invocation: CapturedCreateInvocation) => Promise<unknown>
  >,
}))

vi.mock("openai", () => {
  class MockAPIConnectionError extends Error {
    constructor(options?: { message?: string; cause?: Error }) {
      super(options?.message ?? "Connection error.")
      this.name = "APIConnectionError"
    }
  }

  class MockAPIConnectionTimeoutError extends MockAPIConnectionError {
    constructor(options?: { message?: string }) {
      super({ message: options?.message ?? "Request timed out." })
      this.name = "APIConnectionTimeoutError"
    }
  }

  class MockAPIUserAbortError extends Error {
    constructor(options?: { message?: string }) {
      super(options?.message ?? "Request was aborted.")
      this.name = "APIUserAbortError"
    }
  }

  class MockRateLimitError extends Error {
    readonly status = 429
    readonly headers: Headers

    constructor(
      _status: 429,
      _error: object | undefined,
      message: string | undefined,
      headers: Headers
    ) {
      super(message ?? "Rate limit exceeded.")
      this.name = "RateLimitError"
      this.headers = headers
    }
  }

  class MockOpenAI {
    private readonly clientOptions: Record<string, unknown>

    readonly chat = {
      completions: {
        create: (
          body: Record<string, unknown>,
          requestOptions?: Record<string, unknown>
        ) => {
          const invocation: CapturedCreateInvocation = {
            clientOptions: this.clientOptions,
            body,
            requestOptions,
          }
          openAiMocks.invocations.push(invocation)

          const handler = openAiMocks.nextHandler.shift()
          if (handler === undefined) {
            return Promise.reject(
              new Error("Unexpected unmocked OpenAI chat completion call.")
            )
          }

          return handler(invocation)
        },
      },
    }

    constructor(options: Record<string, unknown>) {
      this.clientOptions = options
      openAiMocks.clientConfigs.push(options)
    }
  }

  return {
    default: MockOpenAI,
    APIConnectionError: MockAPIConnectionError,
    APIConnectionTimeoutError: MockAPIConnectionTimeoutError,
    APIUserAbortError: MockAPIUserAbortError,
    RateLimitError: MockRateLimitError,
  }
})

import {
  APIConnectionError,
  APIConnectionTimeoutError,
  RateLimitError,
} from "openai"

import type { ValidationResult } from "@/lib/ai/contract"
import {
  COHERE_OPENAI_BASE_URL,
  DEFAULT_CLOUDFLARE_MODEL,
  DEFAULT_COHERE_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  DEFAULT_HUGGINGFACE_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  DEFAULT_POOL_ATTEMPT_TIMEOUT_MS,
  GEMINI_OPENAI_BASE_URL,
  GROQ_OPENAI_BASE_URL,
  HUGGINGFACE_OPENAI_BASE_URL,
  OPENROUTER_OPENAI_BASE_URL,
  ProviderPoolError,
  getConfiguredPoolProviders,
  orderPoolCandidates,
  runPooledJsonCompletion,
  stripJsonCodeFences,
} from "@/lib/ai/provider-pool"

type SamplePayload = {
  title: string
  dayCount: number
}

function validateSamplePayload(value: unknown): ValidationResult<SamplePayload> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, error: "Payload must be an object." }
  }

  const record = value as Record<string, unknown>

  if (typeof record.title !== "string" || record.title.trim().length === 0) {
    return { ok: false, error: "Payload title must be a non-empty string." }
  }

  if (
    typeof record.dayCount !== "number" ||
    !Number.isInteger(record.dayCount) ||
    record.dayCount < 1
  ) {
    return { ok: false, error: "Payload dayCount must be a positive integer." }
  }

  return {
    ok: true,
    data: {
      title: record.title.trim(),
      dayCount: record.dayCount,
    },
  }
}

function queueCompletion(
  content: string | null,
  finishReason: string = "stop"
) {
  openAiMocks.nextHandler.push(async () => ({
    id: "chatcmpl_mock",
    model: "mock-model",
    choices: [
      {
        index: 0,
        finish_reason: finishReason,
        message: {
          role: "assistant",
          content,
        },
      },
    ],
  }))
}

function queueHttpFailure(status: number, message = "Provider error") {
  openAiMocks.nextHandler.push(async () => {
    throw Object.assign(new Error(message), {
      status,
      headers: new Headers({ "x-secret-header": "do-not-leak" }),
      error: { message, rawBody: "do-not-leak-body" },
    })
  })
}

function queueError(error: unknown) {
  openAiMocks.nextHandler.push(async () => {
    throw error
  })
}

function fullFiveProviderEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "test",
    GEMINI_API_KEY: "test-gemini-secret-key",
    GEMINI_MODEL: "gemini-3.5-flash-lite",
    GEMINI_FALLBACK_MODEL: "gemini-2.5-flash",
    GROQ_API_KEY: "test-groq-secret-key",
    GROQ_MODEL: "openai/gpt-oss-20b",
    OPEN_ROUTER_API_KEY: "test-openrouter-secret-key",
    OPEN_ROUTER_MODEL: "openrouter/free",
    CLOUDFLARE_ACCOUNT_ID: "cf_acct_987654321",
    CLOUDFLARE_API_KEY: "test-cloudflare-secret-key",
    CLOUDFLARE_MODEL: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    COHERE_API_KEY: "test-cohere-secret-key",
    COHERE_MODEL: "command-a-03-2025",
  }
}

beforeEach(() => {
  openAiMocks.clientConfigs.length = 0
  openAiMocks.invocations.length = 0
  openAiMocks.nextHandler.length = 0
})

describe("provider pool auto-detection", () => {
  test("throws configuration_error with zero SDK calls when no providers are configured", async () => {
    const emptyEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      GEMINI_API_KEY: "   ",
      CLOUDFLARE_ACCOUNT_ID: "cf_only_account_without_key",
    }

    expect(getConfiguredPoolProviders(emptyEnv)).toEqual([])

    let caughtError: unknown
    try {
      await runPooledJsonCompletion({
        taskLabel: "outline",
        systemPrompt: "Return JSON.",
        userPrompt: "Plan outline.",
        maxOutputTokens: 600,
        validate: validateSamplePayload,
        env: emptyEnv,
      })
    } catch (error) {
      caughtError = error
    }

    expect(caughtError).toBeInstanceOf(ProviderPoolError)
    expect(caughtError).toMatchObject({
      name: "ProviderPoolError",
      code: "configuration_error",
      taskLabel: "outline",
      attempts: [],
      aborted: false,
    })
    expect(openAiMocks.invocations).toHaveLength(0)
  })

  test("auto-detects a 2-provider subset with default models and GROQ_ITINERARY_MODEL override", () => {
    const defaultSubsetEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      GROQ_API_KEY: "groq-secret",
      COHERE_API_KEY: "cohere-secret",
    }

    expect(getConfiguredPoolProviders(defaultSubsetEnv)).toEqual([
      {
        slotId: "groq",
        provider: "groq",
        model: DEFAULT_GROQ_MODEL,
        tokenLimitParam: "max_completion_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "cohere",
        provider: "cohere",
        model: DEFAULT_COHERE_MODEL,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
    ])

    const overriddenGroqEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      GROQ_API_KEY: "groq-secret",
      GROQ_MODEL: "llama-3.1-8b-instant",
      GROQ_ITINERARY_MODEL: "llama-3.3-70b-versatile",
    }

    expect(getConfiguredPoolProviders(overriddenGroqEnv)[0]?.model).toBe(
      "llama-3.3-70b-versatile"
    )
  })

  test("registers all 5 providers plus the distinct Gemini fallback slot and applies defaults when model vars are omitted", () => {
    const providers = getConfiguredPoolProviders(fullFiveProviderEnv())

    expect(providers).toEqual([
      {
        slotId: "gemini",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "groq",
        provider: "groq",
        model: "openai/gpt-oss-20b",
        tokenLimitParam: "max_completion_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "openrouter",
        provider: "openrouter",
        model: "openrouter/free",
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "cloudflare",
        provider: "cloudflare",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "cohere",
        provider: "cohere",
        model: "command-a-03-2025",
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "gemini-fallback",
        provider: "gemini",
        model: "gemini-2.5-flash",
        tokenLimitParam: "max_tokens",
        isFallbackSlot: true,
      },
    ])

    const defaultsOnlyEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      GEMINI_API_KEY: "k1",
      GEMINI_MODEL: DEFAULT_GEMINI_MODEL,
      GEMINI_FALLBACK_MODEL: DEFAULT_GEMINI_MODEL,
      GROQ_API_KEY: "k2",
      OPEN_ROUTER_API_KEY: "k3",
      CLOUDFLARE_ACCOUNT_ID: "acct_123",
      CLOUDFLARE_API_KEY: "k4",
      HF_TOKEN: "k5",
    }

    expect(getConfiguredPoolProviders(defaultsOnlyEnv)).toEqual([
      {
        slotId: "gemini",
        provider: "gemini",
        model: DEFAULT_GEMINI_MODEL,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "groq",
        provider: "groq",
        model: DEFAULT_GROQ_MODEL,
        tokenLimitParam: "max_completion_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "openrouter",
        provider: "openrouter",
        model: DEFAULT_OPENROUTER_MODEL,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "cloudflare",
        provider: "cloudflare",
        model: DEFAULT_CLOUDFLARE_MODEL,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      {
        slotId: "huggingface",
        provider: "huggingface",
        model: DEFAULT_HUGGINGFACE_MODEL,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
    ])
  })

  test("rejects malformed Cloudflare account IDs rather than constructing unsafe URLs", () => {
    const malformedCloudflareEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      CLOUDFLARE_ACCOUNT_ID: "bad/account?leak=1",
      CLOUDFLARE_API_KEY: "cf-key",
    }

    expect(getConfiguredPoolProviders(malformedCloudflareEnv)).toEqual([])
  })
})

describe("round-robin load spreading and provider request formatting", () => {
  test("rotates candidate slots deterministically by preferredSlotIndex and honors preferredProvider hints", () => {
    const providers = getConfiguredPoolProviders(fullFiveProviderEnv())

    expect(
      orderPoolCandidates(providers, { preferredSlotIndex: 0 }).map(
        (item) => item.slotId
      )
    ).toEqual([
      "gemini",
      "groq",
      "openrouter",
      "cloudflare",
      "cohere",
      "gemini-fallback",
    ])

    expect(
      orderPoolCandidates(providers, { preferredSlotIndex: 2 }).map(
        (item) => item.slotId
      )
    ).toEqual([
      "openrouter",
      "cloudflare",
      "cohere",
      "gemini-fallback",
      "gemini",
      "groq",
    ])

    expect(
      orderPoolCandidates(providers, { preferredSlotIndex: 8 }).map(
        (item) => item.slotId
      )
    ).toEqual([
      "openrouter",
      "cloudflare",
      "cohere",
      "gemini-fallback",
      "gemini",
      "groq",
    ])

    expect(
      orderPoolCandidates(providers, {
        preferredSlotIndex: 3,
        preferredProvider: "gemini",
      }).map((item) => item.slotId)
    ).toEqual([
      "gemini",
      "cloudflare",
      "cohere",
      "gemini-fallback",
      "groq",
      "openrouter",
    ])
  })

  test("uses json_object mode, provider-specific baseURLs, safe OpenRouter headers, and typed token limit fields", async () => {
    const env: NodeJS.ProcessEnv = {
      ...fullFiveProviderEnv(),
      HF_TOKEN: "test-hf-secret-token",
      HF_MODEL: "Qwen/Qwen2.5-72B-Instruct",
    }

    for (let slotIndex = 0; slotIndex < 7; slotIndex += 1) {
      queueCompletion(JSON.stringify({ title: `Chunk ${slotIndex}`, dayCount: 2 }))

      const result = await runPooledJsonCompletion({
        taskLabel: `chunk-${slotIndex}`,
        systemPrompt: "Return valid JSON.",
        userPrompt: `Generate chunk ${slotIndex}`,
        maxOutputTokens: 1_100,
        temperature: 0.4,
        preferredSlotIndex: slotIndex,
        validate: validateSamplePayload,
        env,
      })

      expect(result.attemptCount).toBe(1)
      expect(result.data.title).toBe(`Chunk ${slotIndex}`)
    }

    expect(openAiMocks.invocations).toHaveLength(7)

    const [
      geminiCall,
      groqCall,
      openRouterCall,
      cloudflareCall,
      cohereCall,
      huggingFaceCall,
      geminiFallbackCall,
    ] = openAiMocks.invocations

    expect(geminiCall?.clientOptions).toMatchObject({
      baseURL: GEMINI_OPENAI_BASE_URL,
      timeout: DEFAULT_POOL_ATTEMPT_TIMEOUT_MS,
      maxRetries: 0,
    })
    expect(geminiCall?.body).toEqual({
      model: "gemini-3.5-flash-lite",
      messages: [
        { role: "system", content: "Return valid JSON." },
        { role: "user", content: "Generate chunk 0" },
      ],
      response_format: { type: "json_object" },
      temperature: 0.4,
      max_tokens: 1_100,
    })
    expect(geminiCall?.body).not.toHaveProperty("max_completion_tokens")

    expect(groqCall?.clientOptions.baseURL).toBe(GROQ_OPENAI_BASE_URL)
    expect(groqCall?.body).toMatchObject({
      model: "openai/gpt-oss-20b",
      response_format: { type: "json_object" },
      max_completion_tokens: 1_100,
    })
    expect(groqCall?.body).not.toHaveProperty("max_tokens")

    expect(openRouterCall?.clientOptions).toMatchObject({
      baseURL: OPENROUTER_OPENAI_BASE_URL,
      defaultHeaders: { "X-OpenRouter-Title": "AI Trip Planner" },
    })
    expect(openRouterCall?.body).toMatchObject({
      model: "openrouter/free",
      response_format: { type: "json_object" },
      max_tokens: 1_100,
    })
    expect(openRouterCall?.body).not.toHaveProperty("provider")

    expect(cloudflareCall?.clientOptions.baseURL).toBe(
      "https://api.cloudflare.com/client/v4/accounts/cf_acct_987654321/ai/v1"
    )
    expect(cloudflareCall?.body).toMatchObject({
      model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      max_tokens: 1_100,
    })

    expect(cohereCall?.clientOptions.baseURL).toBe(COHERE_OPENAI_BASE_URL)
    expect(cohereCall?.body).toMatchObject({
      model: "command-a-03-2025",
      max_tokens: 1_100,
    })

    expect(huggingFaceCall?.clientOptions.baseURL).toBe(
      HUGGINGFACE_OPENAI_BASE_URL
    )
    expect(huggingFaceCall?.body).toMatchObject({
      model: "Qwen/Qwen2.5-72B-Instruct",
      max_tokens: 1_100,
    })

    expect(geminiFallbackCall?.clientOptions.baseURL).toBe(
      GEMINI_OPENAI_BASE_URL
    )
    expect(geminiFallbackCall?.body).toMatchObject({
      model: "gemini-2.5-flash",
      max_tokens: 1_100,
    })
  })
})

describe("markdown code fence extraction and runtime schema validation", () => {
  test("strips accidental markdown code fences while leaving valid raw JSON untouched", () => {
    expect(stripJsonCodeFences('{"title":"Tokyo","dayCount":3}')).toBe(
      '{"title":"Tokyo","dayCount":3}'
    )
    expect(
      stripJsonCodeFences('```json\n{"title":"Tokyo","dayCount":3}\n```')
    ).toBe('{"title":"Tokyo","dayCount":3}')
    expect(
      stripJsonCodeFences('```\n{"title":"Kyoto","dayCount":2}\n```')
    ).toBe('{"title":"Kyoto","dayCount":2}')
    expect(
      stripJsonCodeFences(
        'Here is the JSON output:\n```JSON\n{"title":"Osaka","dayCount":4}\n```'
      )
    ).toBe('{"title":"Osaka","dayCount":4}')
    expect(
      stripJsonCodeFences('{"title":"Keep ```inline``` ticks","dayCount":1}')
    ).toBe('{"title":"Keep ```inline``` ticks","dayCount":1}')
  })

  test("rejects schema-invalid JSON via caller validator and falls back to the next provider using fenced JSON", async () => {
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      GEMINI_API_KEY: "gemini-secret",
      GROQ_API_KEY: "groq-secret",
    }

    queueCompletion('```json\n{"title":"","dayCount":0}\n```')
    queueCompletion('```json\n{"title":"Sylhet Escape","dayCount":3}\n```')

    const result = await runPooledJsonCompletion({
      taskLabel: "days-1-3",
      systemPrompt: "Return JSON.",
      userPrompt: "Generate days 1-3.",
      maxOutputTokens: 1_200,
      validate: validateSamplePayload,
      env,
    })

    expect(result).toEqual({
      data: {
        title: "Sylhet Escape",
        dayCount: 3,
      },
      provider: "groq",
      slotId: "groq",
      model: DEFAULT_GROQ_MODEL,
      attemptCount: 2,
      failedAttempts: [
        {
          provider: "gemini",
          slotId: "gemini",
          model: DEFAULT_GEMINI_MODEL,
          code: "schema_validation",
        },
      ],
    })
  })
})

describe("automatic multi-provider fallback policy", () => {
  test("falls back across 429, 402, 400, 503, timeout, and invalid_json to succeed on the final slot without repeating any slot", async () => {
    const env = fullFiveProviderEnv()

    queueError(
      new RateLimitError(
        429,
        undefined,
        "Gemini 429 rate limited",
        new Headers()
      )
    )
    queueHttpFailure(402, "Groq 402 billing")
    queueHttpFailure(400, "OpenRouter 400 bad request")
    queueHttpFailure(503, "Cloudflare 503 unavailable")
    queueError(new APIConnectionTimeoutError({ message: "Cohere timed out" }))
    queueCompletion('{"title":"Recovered on Gemini Flash","dayCount":10}')

    const result = await runPooledJsonCompletion({
      taskLabel: "ten-day-outline",
      systemPrompt: "Return JSON.",
      userPrompt: "Generate outline.",
      maxOutputTokens: 1_000,
      preferredSlotIndex: 0,
      validate: validateSamplePayload,
      env,
    })

    expect(result.data).toEqual({
      title: "Recovered on Gemini Flash",
      dayCount: 10,
    })
    expect(result.slotId).toBe("gemini-fallback")
    expect(result.provider).toBe("gemini")
    expect(result.attemptCount).toBe(6)
    expect(result.failedAttempts).toEqual([
      {
        provider: "gemini",
        slotId: "gemini",
        model: "gemini-3.5-flash-lite",
        status: 429,
        code: "provider_rate_limited",
      },
      {
        provider: "groq",
        slotId: "groq",
        model: "openai/gpt-oss-20b",
        status: 402,
        code: "provider_billing_error",
      },
      {
        provider: "openrouter",
        slotId: "openrouter",
        model: "openrouter/free",
        status: 400,
        code: "provider_bad_request",
      },
      {
        provider: "cloudflare",
        slotId: "cloudflare",
        model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        status: 503,
        code: "provider_server_error",
      },
      {
        provider: "cohere",
        slotId: "cohere",
        model: "command-a-03-2025",
        code: "provider_timeout",
      },
    ])
  })

  test("falls back on invalid_json, empty_response, output_truncated, and network_error", async () => {
    const env = fullFiveProviderEnv()

    queueCompletion("{broken json")
    queueCompletion("   ")
    queueCompletion('{"title":"Truncated","dayCount":2}', "length")
    queueError(new APIConnectionError({ message: "Socket hang up" }))
    queueCompletion('{"title":"Cohere Success","dayCount":2}')

    const result = await runPooledJsonCompletion({
      taskLabel: "days-3-4",
      systemPrompt: "Return JSON.",
      userPrompt: "Generate days 3-4.",
      maxOutputTokens: 1_400,
      validate: validateSamplePayload,
      env,
    })

    expect(result.provider).toBe("cohere")
    expect(result.attemptCount).toBe(5)
    expect(result.failedAttempts.map((item) => item.code)).toEqual([
      "invalid_json",
      "empty_response",
      "output_truncated",
      "network_error",
    ])
    expect(openAiMocks.invocations).toHaveLength(5)
  })

  test("caps total attempts at activeProviders.length and derives accurate aggregate error codes", async () => {
    const twoProviderEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      GEMINI_API_KEY: "gemini-secret",
      GROQ_API_KEY: "groq-secret",
    }

    queueHttpFailure(429)
    queueHttpFailure(429)
    await expect(
      runPooledJsonCompletion({
        taskLabel: "all-429",
        systemPrompt: "Return JSON.",
        userPrompt: "Test.",
        maxOutputTokens: 500,
        validate: validateSamplePayload,
        env: twoProviderEnv,
      })
    ).rejects.toMatchObject({
      name: "ProviderPoolError",
      code: "provider_rate_limited",
    })
    expect(openAiMocks.invocations).toHaveLength(2)

    queueHttpFailure(402)
    queueHttpFailure(402)
    await expect(
      runPooledJsonCompletion({
        taskLabel: "all-402",
        systemPrompt: "Return JSON.",
        userPrompt: "Test.",
        maxOutputTokens: 500,
        validate: validateSamplePayload,
        env: twoProviderEnv,
      })
    ).rejects.toMatchObject({
      name: "ProviderPoolError",
      code: "provider_billing_error",
    })

    queueError(new APIConnectionTimeoutError())
    queueError(new APIConnectionTimeoutError())
    await expect(
      runPooledJsonCompletion({
        taskLabel: "all-timeout",
        systemPrompt: "Return JSON.",
        userPrompt: "Test.",
        maxOutputTokens: 500,
        validate: validateSamplePayload,
        env: twoProviderEnv,
      })
    ).rejects.toMatchObject({
      name: "ProviderPoolError",
      code: "provider_timeout",
    })

    queueHttpFailure(429)
    queueHttpFailure(503)
    await expect(
      runPooledJsonCompletion({
        taskLabel: "mixed-errors",
        systemPrompt: "Return JSON.",
        userPrompt: "Test.",
        maxOutputTokens: 500,
        validate: validateSamplePayload,
        env: twoProviderEnv,
      })
    ).rejects.toMatchObject({
      name: "ProviderPoolError",
      code: "provider_error",
    })
  })
})

describe("caller AbortSignal handling and secret sanitization", () => {
  test("stops immediately without calling any provider if caller signal is already aborted", async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(
      runPooledJsonCompletion({
        taskLabel: "aborted-before-start",
        systemPrompt: "Return JSON.",
        userPrompt: "Test.",
        maxOutputTokens: 500,
        signal: controller.signal,
        validate: validateSamplePayload,
        env: fullFiveProviderEnv(),
      })
    ).rejects.toMatchObject({
      name: "ProviderPoolError",
      code: "provider_timeout",
      aborted: true,
      attempts: [],
    })

    expect(openAiMocks.invocations).toHaveLength(0)
  })

  test("stops immediately when caller signal aborts mid-attempt without calling remaining providers", async () => {
    const controller = new AbortController()

    openAiMocks.nextHandler.push(async () => {
      controller.abort()
      const abortError = new Error("Caller aborted request")
      abortError.name = "AbortError"
      throw abortError
    })
    queueCompletion('{"title":"Should Never Run","dayCount":1}')

    let caughtError: unknown
    try {
      await runPooledJsonCompletion({
        taskLabel: "aborted-in-flight",
        systemPrompt: "Return JSON.",
        userPrompt: "Test.",
        maxOutputTokens: 500,
        signal: controller.signal,
        validate: validateSamplePayload,
        env: fullFiveProviderEnv(),
      })
    } catch (error) {
      caughtError = error
    }

    expect(openAiMocks.invocations).toHaveLength(1)
    expect(caughtError).toBeInstanceOf(ProviderPoolError)
    expect(caughtError).toMatchObject({
      code: "provider_timeout",
      aborted: true,
      attempts: [
        {
          provider: "gemini",
          slotId: "gemini",
          code: "request_aborted",
        },
      ],
    })
  })

  test("never leaks secret API keys, tokens, account IDs, headers, or raw provider messages", async () => {
    const secrets = {
      gemini: "AIzaSy_SUPER_SECRET_GEMINI_999",
      groq: "gsk_SUPER_SECRET_GROQ_888",
      openrouter: "sk-or-v1-SUPER_SECRET_OPENROUTER_777",
      cfAccount: "cf_secret_account_666",
      cfKey: "cf_SUPER_SECRET_KEY_555",
      cohere: "co_SUPER_SECRET_COHERE_444",
      hf: "hf_SUPER_SECRET_TOKEN_333",
    }

    const env: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      GEMINI_API_KEY: secrets.gemini,
      GEMINI_MODEL: `leaked-${secrets.gemini}`,
      GROQ_API_KEY: secrets.groq,
      OPEN_ROUTER_API_KEY: secrets.openrouter,
      CLOUDFLARE_ACCOUNT_ID: secrets.cfAccount,
      CLOUDFLARE_API_KEY: secrets.cfKey,
      COHERE_API_KEY: secrets.cohere,
      HF_TOKEN: secrets.hf,
    }

    const configuredMetadata = JSON.stringify(getConfiguredPoolProviders(env))
    for (const secret of Object.values(secrets)) {
      expect(configuredMetadata).not.toContain(secret)
    }

    queueHttpFailure(401, `Invalid key ${secrets.gemini} in Authorization header`)
    queueHttpFailure(403, `Forbidden key ${secrets.groq}`)
    queueHttpFailure(402, `Billing failed for ${secrets.openrouter}`)
    queueHttpFailure(
      500,
      `Cloudflare error on https://api.cloudflare.com/client/v4/accounts/${secrets.cfAccount}/ai/v1 with ${secrets.cfKey}`
    )
    queueHttpFailure(404, `Model missing for ${secrets.cohere}`)
    queueError(new Error(`Raw network failure with token ${secrets.hf}`))

    let caughtError: unknown
    try {
      await runPooledJsonCompletion({
        taskLabel: "secret-audit",
        systemPrompt: "Return JSON.",
        userPrompt: "Audit secrets.",
        maxOutputTokens: 800,
        validate: validateSamplePayload,
        env,
      })
    } catch (error) {
      caughtError = error
    }

    expect(caughtError).toBeInstanceOf(ProviderPoolError)
    const poolError = caughtError as ProviderPoolError
    const serialized = JSON.stringify({
      message: poolError.message,
      code: poolError.code,
      taskLabel: poolError.taskLabel,
      attempts: poolError.attempts,
    })

    for (const secret of Object.values(secrets)) {
      expect(serialized).not.toContain(secret)
      expect(poolError.stack ?? "").not.toContain(secret)
    }
    expect(serialized).not.toContain("do-not-leak")
    expect(serialized).not.toContain("Authorization header")
  })
})
