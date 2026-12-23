import "server-only"

import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIUserAbortError,
  RateLimitError,
} from "openai"

import type { ValidationResult } from "./contract"

export const GEMINI_OPENAI_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai/"
export const GROQ_OPENAI_BASE_URL = "https://api.groq.com/openai/v1"
export const OPENROUTER_OPENAI_BASE_URL = "https://openrouter.ai/api/v1"
export const COHERE_OPENAI_BASE_URL = "https://api.cohere.ai/compatibility/v1"
export const HUGGINGFACE_OPENAI_BASE_URL = "https://router.huggingface.co/v1"

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b"
export const DEFAULT_OPENROUTER_MODEL = "openrouter/free"
export const DEFAULT_CLOUDFLARE_MODEL =
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
export const DEFAULT_COHERE_MODEL = "command-a-03-2025"
export const DEFAULT_HUGGINGFACE_MODEL = "meta-llama/Llama-3.3-70B-Instruct"

export const DEFAULT_POOL_ATTEMPT_TIMEOUT_MS = 20_000
export const DEFAULT_POOL_TEMPERATURE = 0.3

const OPENROUTER_APP_TITLE = "AI Trip Planner"
const SAFE_CLOUDFLARE_ACCOUNT_ID_PATTERN = /^[A-Za-z0-9_-]+$/

export type PoolProviderId =
  | "gemini"
  | "groq"
  | "openrouter"
  | "cloudflare"
  | "cohere"
  | "huggingface"

export type PoolTokenLimitParam = "max_completion_tokens" | "max_tokens"

export type ConfiguredPoolProvider = {
  slotId: string
  provider: PoolProviderId
  model: string
  tokenLimitParam: PoolTokenLimitParam
  isFallbackSlot: boolean
}

export type PoolAttemptFailureCode =
  | "provider_bad_request"
  | "provider_auth_error"
  | "provider_billing_error"
  | "provider_not_found"
  | "provider_rate_limited"
  | "provider_server_error"
  | "provider_timeout"
  | "request_aborted"
  | "network_error"
  | "empty_response"
  | "output_truncated"
  | "invalid_json"
  | "schema_validation"
  | "provider_error"

export type PoolAttemptDiagnostic = {
  provider: PoolProviderId
  slotId: string
  model: string
  status?: number
  code: PoolAttemptFailureCode
}

export type PoolAggregateErrorCode =
  | "configuration_error"
  | "provider_rate_limited"
  | "provider_timeout"
  | "provider_billing_error"
  | "provider_error"

export type PooledJsonCompletionOptions<T> = {
  taskLabel: string
  systemPrompt: string
  userPrompt: string
  maxOutputTokens: number
  temperature?: number
  preferredSlotIndex?: number
  preferredProvider?: PoolProviderId
  perAttemptTimeoutMs?: number
  signal?: AbortSignal
  validate: (parsed: unknown) => ValidationResult<T>
  env?: NodeJS.ProcessEnv
}

export type PooledJsonCompletionResult<T> = {
  data: T
  provider: PoolProviderId
  slotId: string
  model: string
  attemptCount: number
  failedAttempts: PoolAttemptDiagnostic[]
}

type InternalPoolSlot = {
  descriptor: ConfiguredPoolProvider
  apiKey: string
  baseURL: string
  defaultHeaders?: Record<string, string>
}

export class ProviderPoolError extends Error {
  readonly code: PoolAggregateErrorCode
  readonly taskLabel: string
  readonly attempts: readonly PoolAttemptDiagnostic[]
  readonly aborted: boolean

  constructor({
    code,
    taskLabel,
    attempts,
    aborted = false,
  }: {
    code: PoolAggregateErrorCode
    taskLabel: string
    attempts: readonly PoolAttemptDiagnostic[]
    aborted?: boolean
  }) {
    const safeLabel = sanitizeTaskLabel(taskLabel)
    const summary =
      attempts.length === 0
        ? "no provider attempts executed"
        : attempts
            .map((attempt) =>
              attempt.status !== undefined
                ? `${attempt.slotId}:${attempt.code}(${attempt.status})`
                : `${attempt.slotId}:${attempt.code}`
            )
            .join(", ")

    super(`Provider pool failed for ${safeLabel} [${code}]: ${summary}`)
    this.name = "ProviderPoolError"
    this.code = code
    this.taskLabel = safeLabel
    this.attempts = [...attempts]
    this.aborted = aborted
  }
}

/**
 * Returns the ordered list of active provider slots based on non-empty server
 * environment variables. Returned entries contain non-secret metadata only and
 * never expose API keys, tokens, account IDs, or provider URLs.
 */
export function getConfiguredPoolProviders(
  env: NodeJS.ProcessEnv = process.env
): ConfiguredPoolProvider[] {
  return resolveInternalPoolSlots(env).map((slot) => ({
    ...slot.descriptor,
  }))
}

/**
 * Deterministic round-robin candidate ordering starting from
 * `preferredSlotIndex % providers.length`, with an optional `preferredProvider`
 * priority hint (e.g. preferring `gemini` first for outline tasks while still
 * falling back across all active slots without duplicates).
 */
export function orderPoolCandidates<T extends ConfiguredPoolProvider>(
  providers: readonly T[],
  options: {
    preferredSlotIndex?: number
    preferredProvider?: PoolProviderId
  } = {}
): T[] {
  if (providers.length === 0) {
    return []
  }

  const startIndex = normalizeSlotIndex(
    options.preferredSlotIndex ?? 0,
    providers.length
  )
  const rotated = [
    ...providers.slice(startIndex),
    ...providers.slice(0, startIndex),
  ]

  if (options.preferredProvider === undefined) {
    return rotated
  }

  const preferredSlot =
    rotated.find(
      (entry) =>
        entry.provider === options.preferredProvider && !entry.isFallbackSlot
    ) ?? rotated.find((entry) => entry.provider === options.preferredProvider)

  if (preferredSlot === undefined) {
    return rotated
  }

  return [
    preferredSlot,
    ...rotated.filter((entry) => entry.slotId !== preferredSlot.slotId),
  ]
}

/**
 * Strips accidental markdown code fences (` ```json ... ``` `) around a JSON
 * payload without altering raw JSON objects/arrays that already start with `{`
 * or `[`.
 */
export function stripJsonCodeFences(rawContent: string): string {
  const trimmed = rawContent.trim()

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return trimmed
  }

  const outerFenceMatch = /^```(?:[a-zA-Z0-9_-]+)?[ \t]*\r?\n?([\s\S]*?)\r?\n?```$/i.exec(
    trimmed
  )

  if (outerFenceMatch?.[1] !== undefined) {
    return outerFenceMatch[1].trim()
  }

  const embeddedFenceMatch =
    /```(?:[a-zA-Z0-9_-]+)?[ \t]*\r?\n?([\s\S]*?)\r?\n?```/i.exec(trimmed)

  if (embeddedFenceMatch?.[1] !== undefined) {
    return embeddedFenceMatch[1].trim()
  }

  return trimmed
}

/**
 * Executes a structured JSON completion across the dynamic provider pool using
 * round-robin load spreading and automatic per-slot fallback.
 */
export async function runPooledJsonCompletion<T>(
  options: PooledJsonCompletionOptions<T>
): Promise<PooledJsonCompletionResult<T>> {
  const env = options.env ?? process.env
  const internalSlots = resolveInternalPoolSlots(env)

  if (internalSlots.length === 0) {
    throw new ProviderPoolError({
      code: "configuration_error",
      taskLabel: options.taskLabel,
      attempts: [],
    })
  }

  if (isSignalAborted(options.signal)) {
    throw new ProviderPoolError({
      code: "provider_timeout",
      taskLabel: options.taskLabel,
      attempts: [],
      aborted: true,
    })
  }

  const orderedDescriptors = orderPoolCandidates(
    internalSlots.map((slot) => slot.descriptor),
    {
      preferredSlotIndex: options.preferredSlotIndex,
      preferredProvider: options.preferredProvider,
    }
  )
  const slotById = new Map<string, InternalPoolSlot>(
    internalSlots.map((slot) => [slot.descriptor.slotId, slot])
  )
  const candidates: InternalPoolSlot[] = []

  for (const descriptor of orderedDescriptors) {
    const slot = slotById.get(descriptor.slotId)
    if (slot !== undefined) {
      candidates.push(slot)
    }
  }

  const perAttemptTimeoutMs = normalizeTimeoutMs(options.perAttemptTimeoutMs)
  const temperature = options.temperature ?? DEFAULT_POOL_TEMPERATURE
  const maxOutputTokens = Math.max(1, Math.trunc(options.maxOutputTokens))
  const attempts: PoolAttemptDiagnostic[] = []
  const attemptedSlotIds = new Set<string>()

  for (const slot of candidates) {
    if (attemptedSlotIds.has(slot.descriptor.slotId)) {
      continue
    }

    if (isSignalAborted(options.signal)) {
      throw new ProviderPoolError({
        code: "provider_timeout",
        taskLabel: options.taskLabel,
        attempts,
        aborted: true,
      })
    }

    attemptedSlotIds.add(slot.descriptor.slotId)

    const client = new OpenAI({
      apiKey: slot.apiKey,
      baseURL: slot.baseURL,
      timeout: perAttemptTimeoutMs,
      maxRetries: 0,
      ...(slot.defaultHeaders !== undefined
        ? { defaultHeaders: slot.defaultHeaders }
        : {}),
    })

    const requestParams = buildChatCompletionParams({
      model: slot.descriptor.model,
      tokenLimitParam: slot.descriptor.tokenLimitParam,
      systemPrompt: options.systemPrompt,
      userPrompt: options.userPrompt,
      maxOutputTokens,
      temperature,
    })

    const attemptTimeoutSignal = AbortSignal.timeout(perAttemptTimeoutMs)
    const attemptSignal =
      options.signal !== undefined
        ? AbortSignal.any([options.signal, attemptTimeoutSignal])
        : attemptTimeoutSignal

    let completion: OpenAI.Chat.Completions.ChatCompletion

    try {
      completion = await client.chat.completions.create(requestParams, {
        signal: attemptSignal,
        timeout: perAttemptTimeoutMs,
      })
    } catch (error) {
      if (isSignalAborted(options.signal)) {
        const abortDiagnostic = createAttemptDiagnostic(slot.descriptor, {
          code: "request_aborted",
        })
        attempts.push(abortDiagnostic)
        logSafePoolAttemptDiagnostic(options.taskLabel, abortDiagnostic)

        throw new ProviderPoolError({
          code: "provider_timeout",
          taskLabel: options.taskLabel,
          attempts,
          aborted: true,
        })
      }

      const classified = classifyProviderSdkError(
        error,
        attemptTimeoutSignal.aborted
      )
      const diagnostic = createAttemptDiagnostic(slot.descriptor, classified)
      attempts.push(diagnostic)
      logSafePoolAttemptDiagnostic(options.taskLabel, diagnostic)
      continue
    }

    if (isSignalAborted(options.signal)) {
      const abortDiagnostic = createAttemptDiagnostic(slot.descriptor, {
        code: "request_aborted",
      })
      attempts.push(abortDiagnostic)
      logSafePoolAttemptDiagnostic(options.taskLabel, abortDiagnostic)

      throw new ProviderPoolError({
        code: "provider_timeout",
        taskLabel: options.taskLabel,
        attempts,
        aborted: true,
      })
    }

    const choice = completion.choices?.[0]

    if (choice?.finish_reason === "length") {
      const diagnostic = createAttemptDiagnostic(slot.descriptor, {
        code: "output_truncated",
      })
      attempts.push(diagnostic)
      logSafePoolAttemptDiagnostic(options.taskLabel, diagnostic)
      continue
    }

    const rawContent = choice?.message?.content

    if (typeof rawContent !== "string" || rawContent.trim().length === 0) {
      const diagnostic = createAttemptDiagnostic(slot.descriptor, {
        code: "empty_response",
      })
      attempts.push(diagnostic)
      logSafePoolAttemptDiagnostic(options.taskLabel, diagnostic)
      continue
    }

    const cleanedContent = stripJsonCodeFences(rawContent)
    const parsedJson = parseJsonSafely(cleanedContent)

    if (!parsedJson.ok) {
      const diagnostic = createAttemptDiagnostic(slot.descriptor, {
        code: "invalid_json",
      })
      attempts.push(diagnostic)
      logSafePoolAttemptDiagnostic(options.taskLabel, diagnostic)
      continue
    }

    const validated = options.validate(parsedJson.data)

    if (!validated.ok) {
      const diagnostic = createAttemptDiagnostic(slot.descriptor, {
        code: "schema_validation",
      })
      attempts.push(diagnostic)
      logSafePoolAttemptDiagnostic(options.taskLabel, diagnostic)
      continue
    }

    return {
      data: validated.data,
      provider: slot.descriptor.provider,
      slotId: slot.descriptor.slotId,
      model: slot.descriptor.model,
      attemptCount: attempts.length + 1,
      failedAttempts: [...attempts],
    }
  }

  throw new ProviderPoolError({
    code: deriveAggregatePoolErrorCode(attempts),
    taskLabel: options.taskLabel,
    attempts,
  })
}

function resolveInternalPoolSlots(env: NodeJS.ProcessEnv): InternalPoolSlot[] {
  const geminiApiKey = readNonEmptyEnv(env.GEMINI_API_KEY)
  const groqApiKey = readNonEmptyEnv(env.GROQ_API_KEY)
  const openRouterApiKey = readNonEmptyEnv(env.OPEN_ROUTER_API_KEY)
  const cloudflareAccountId = readNonEmptyEnv(env.CLOUDFLARE_ACCOUNT_ID)
  const cloudflareApiKey = readNonEmptyEnv(env.CLOUDFLARE_API_KEY)
  const cohereApiKey = readNonEmptyEnv(env.COHERE_API_KEY)
  const huggingFaceToken = readNonEmptyEnv(env.HF_TOKEN)

  const configuredSecrets = [
    geminiApiKey,
    groqApiKey,
    openRouterApiKey,
    cloudflareAccountId,
    cloudflareApiKey,
    cohereApiKey,
    huggingFaceToken,
  ].filter((value): value is string => value !== undefined)

  const primarySlots: InternalPoolSlot[] = []
  const fallbackSlots: InternalPoolSlot[] = []

  if (geminiApiKey !== undefined) {
    const primaryGeminiModel = sanitizeModelDescriptor(
      readNonEmptyEnv(env.GEMINI_MODEL) ?? DEFAULT_GEMINI_MODEL,
      configuredSecrets
    )

    primarySlots.push({
      descriptor: {
        slotId: "gemini",
        provider: "gemini",
        model: primaryGeminiModel,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      apiKey: geminiApiKey,
      baseURL: GEMINI_OPENAI_BASE_URL,
    })

    const rawFallbackModel = readNonEmptyEnv(env.GEMINI_FALLBACK_MODEL)

    if (rawFallbackModel !== undefined) {
      const fallbackGeminiModel = sanitizeModelDescriptor(
        rawFallbackModel,
        configuredSecrets
      )

      if (fallbackGeminiModel !== primaryGeminiModel) {
        fallbackSlots.push({
          descriptor: {
            slotId: "gemini-fallback",
            provider: "gemini",
            model: fallbackGeminiModel,
            tokenLimitParam: "max_tokens",
            isFallbackSlot: true,
          },
          apiKey: geminiApiKey,
          baseURL: GEMINI_OPENAI_BASE_URL,
        })
      }
    }
  }

  if (groqApiKey !== undefined) {
    const groqModel = sanitizeModelDescriptor(
      readNonEmptyEnv(env.GROQ_ITINERARY_MODEL) ??
        readNonEmptyEnv(env.GROQ_MODEL) ??
        DEFAULT_GROQ_MODEL,
      configuredSecrets
    )

    primarySlots.push({
      descriptor: {
        slotId: "groq",
        provider: "groq",
        model: groqModel,
        tokenLimitParam: "max_completion_tokens",
        isFallbackSlot: false,
      },
      apiKey: groqApiKey,
      baseURL: GROQ_OPENAI_BASE_URL,
    })
  }

  if (openRouterApiKey !== undefined) {
    const openRouterModel = sanitizeModelDescriptor(
      readNonEmptyEnv(env.OPEN_ROUTER_MODEL) ?? DEFAULT_OPENROUTER_MODEL,
      configuredSecrets
    )

    primarySlots.push({
      descriptor: {
        slotId: "openrouter",
        provider: "openrouter",
        model: openRouterModel,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      apiKey: openRouterApiKey,
      baseURL: OPENROUTER_OPENAI_BASE_URL,
      defaultHeaders: {
        "X-OpenRouter-Title": OPENROUTER_APP_TITLE,
      },
    })
  }

  if (
    cloudflareAccountId !== undefined &&
    cloudflareApiKey !== undefined &&
    SAFE_CLOUDFLARE_ACCOUNT_ID_PATTERN.test(cloudflareAccountId)
  ) {
    const cloudflareModel = sanitizeModelDescriptor(
      readNonEmptyEnv(env.CLOUDFLARE_MODEL) ?? DEFAULT_CLOUDFLARE_MODEL,
      configuredSecrets
    )

    primarySlots.push({
      descriptor: {
        slotId: "cloudflare",
        provider: "cloudflare",
        model: cloudflareModel,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      apiKey: cloudflareApiKey,
      baseURL: buildCloudflareBaseUrl(cloudflareAccountId),
    })
  }

  if (cohereApiKey !== undefined) {
    const cohereModel = sanitizeModelDescriptor(
      readNonEmptyEnv(env.COHERE_MODEL) ?? DEFAULT_COHERE_MODEL,
      configuredSecrets
    )

    primarySlots.push({
      descriptor: {
        slotId: "cohere",
        provider: "cohere",
        model: cohereModel,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      apiKey: cohereApiKey,
      baseURL: COHERE_OPENAI_BASE_URL,
    })
  }

  if (huggingFaceToken !== undefined) {
    const huggingFaceModel = sanitizeModelDescriptor(
      readNonEmptyEnv(env.HF_MODEL) ?? DEFAULT_HUGGINGFACE_MODEL,
      configuredSecrets
    )

    primarySlots.push({
      descriptor: {
        slotId: "huggingface",
        provider: "huggingface",
        model: huggingFaceModel,
        tokenLimitParam: "max_tokens",
        isFallbackSlot: false,
      },
      apiKey: huggingFaceToken,
      baseURL: HUGGINGFACE_OPENAI_BASE_URL,
    })
  }

  return [...primarySlots, ...fallbackSlots]
}

function buildCloudflareBaseUrl(accountId: string): string {
  return `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`
}

function buildChatCompletionParams({
  model,
  tokenLimitParam,
  systemPrompt,
  userPrompt,
  maxOutputTokens,
  temperature,
}: {
  model: string
  tokenLimitParam: PoolTokenLimitParam
  systemPrompt: string
  userPrompt: string
  maxOutputTokens: number
  temperature: number
}): OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming {
  const sharedParams = {
    model,
    messages: [
      { role: "system" as const, content: systemPrompt },
      { role: "user" as const, content: userPrompt },
    ],
    response_format: { type: "json_object" as const },
    temperature,
  }

  if (tokenLimitParam === "max_completion_tokens") {
    return {
      ...sharedParams,
      max_completion_tokens: maxOutputTokens,
    }
  }

  return {
    ...sharedParams,
    max_tokens: maxOutputTokens,
  }
}

function classifyProviderSdkError(
  error: unknown,
  attemptTimedOut: boolean
): { status?: number; code: PoolAttemptFailureCode } {
  if (
    attemptTimedOut ||
    error instanceof APIConnectionTimeoutError ||
    error instanceof APIUserAbortError ||
    isPlatformTimeoutOrAbortError(error)
  ) {
    return { code: "provider_timeout" }
  }

  const status =
    error instanceof RateLimitError ? 429 : getSafeHttpStatus(error)

  if (status === 429) {
    return { status: 429, code: "provider_rate_limited" }
  }

  if (status === 402) {
    return { status: 402, code: "provider_billing_error" }
  }

  if (status === 401 || status === 403) {
    return { status, code: "provider_auth_error" }
  }

  if (status === 404) {
    return { status: 404, code: "provider_not_found" }
  }

  if (status === 400 || status === 422) {
    return { status, code: "provider_bad_request" }
  }

  if (status !== undefined && status >= 500 && status <= 599) {
    return { status, code: "provider_server_error" }
  }

  if (status !== undefined) {
    return { status, code: "provider_error" }
  }

  if (error instanceof APIConnectionError) {
    return { code: "network_error" }
  }

  return { code: "network_error" }
}

function deriveAggregatePoolErrorCode(
  attempts: readonly PoolAttemptDiagnostic[]
): PoolAggregateErrorCode {
  if (attempts.length === 0) {
    return "configuration_error"
  }

  if (attempts.every((attempt) => attempt.code === "provider_rate_limited")) {
    return "provider_rate_limited"
  }

  if (
    attempts.every(
      (attempt) =>
        attempt.code === "provider_timeout" ||
        attempt.code === "request_aborted"
    )
  ) {
    return "provider_timeout"
  }

  if (attempts.every((attempt) => attempt.code === "provider_billing_error")) {
    return "provider_billing_error"
  }

  return "provider_error"
}

function createAttemptDiagnostic(
  descriptor: ConfiguredPoolProvider,
  outcome: { status?: number; code: PoolAttemptFailureCode }
): PoolAttemptDiagnostic {
  return {
    provider: descriptor.provider,
    slotId: descriptor.slotId,
    model: descriptor.model,
    ...(outcome.status !== undefined ? { status: outcome.status } : {}),
    code: outcome.code,
  }
}

function parseJsonSafely(
  value: string
): { ok: true; data: unknown } | { ok: false } {
  try {
    return { ok: true, data: JSON.parse(value) as unknown }
  } catch {
    return { ok: false }
  }
}

function getSafeHttpStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) {
    return undefined
  }

  const status = (error as { status?: unknown }).status

  return typeof status === "number" &&
    Number.isInteger(status) &&
    status >= 100 &&
    status <= 599
    ? status
    : undefined
}

function isSignalAborted(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true
}

function isPlatformTimeoutOrAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  )
}

function normalizeSlotIndex(index: number, slotCount: number): number {
  if (!Number.isFinite(index) || slotCount <= 0) {
    return 0
  }

  return ((Math.trunc(index) % slotCount) + slotCount) % slotCount
}

function normalizeTimeoutMs(timeoutMs: number | undefined): number {
  if (
    timeoutMs === undefined ||
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0
  ) {
    return DEFAULT_POOL_ATTEMPT_TIMEOUT_MS
  }

  return Math.max(1, Math.trunc(timeoutMs))
}

function readNonEmptyEnv(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed !== undefined && trimmed.length > 0 ? trimmed : undefined
}

function sanitizeModelDescriptor(
  model: string,
  configuredSecrets: readonly string[]
): string {
  for (const secret of configuredSecrets) {
    if (secret.length > 0 && model.includes(secret)) {
      return "redacted-model"
    }
  }

  return model
}

function sanitizeTaskLabel(taskLabel: string): string {
  const cleaned = taskLabel
    .trim()
    .replace(/[^A-Za-z0-9_.:/-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)

  return cleaned.length > 0 ? cleaned : "pool-task"
}

function logSafePoolAttemptDiagnostic(
  taskLabel: string,
  diagnostic: PoolAttemptDiagnostic
) {
  if (process.env.NODE_ENV !== "development") {
    return
  }

  console.warn("AI provider pool attempt diagnostic", {
    task: sanitizeTaskLabel(taskLabel),
    slotId: diagnostic.slotId,
    provider: diagnostic.provider,
    code: diagnostic.code,
    ...(diagnostic.status !== undefined ? { status: diagnostic.status } : {}),
  })
}
