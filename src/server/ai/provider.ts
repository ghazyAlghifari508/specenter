import '@tanstack/react-start/server-only'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { LanguageModel } from 'ai'
import { loadNineRouterConfig, type NineRouterConfig } from './config'
import { AiOperationError } from './errors'

/** Provider identifier recorded with operations and usage measurements. */
export const AI_PROVIDER_NAME = '9router'

function isStreamingRequestBody(body: BodyInit | null | undefined): boolean {
  if (typeof body !== 'string') {
    return false
  }
  try {
    const parsed: unknown = JSON.parse(body)
    if (typeof parsed !== 'object' || parsed === null) {
      return false
    }
    return 'stream' in parsed && parsed.stream === true
  } catch {
    return false
  }
}

/**
 * 9Router compatibility normalization for non-streaming chat completions.
 *
 * Verified against the configured gateway: non-streaming responses may
 * arrive with `text/event-stream` content type and a trailing `data: [DONE]`
 * marker concatenated directly after the complete JSON body (no intervening
 * newline) or on its own line. The AI SDK JSON response handler rejects that
 * suffix as invalid JSON. Streaming requests are never buffered here — their
 * incremental SSE stream passes through untouched.
 */
export function normalizeNineRouterNonStreamingBody(text: string): string {
  const trimmed = text.trim()
  if (!trimmed.startsWith('{')) {
    return text
  }
  try {
    JSON.parse(trimmed)
    return trimmed
  } catch {
    // The marker may be concatenated directly after the JSON object or
    // separated by whitespace/newlines.
    const suffix = /(?:\s*)data:\s*\[DONE\]\s*$/i.exec(trimmed)
    if (!suffix) {
      return text
    }
    const candidate = trimmed.slice(0, suffix.index).trim()
    try {
      JSON.parse(candidate)
      return candidate
    } catch {
      return text
    }
  }
}

/**
 * Creates a server-side fetch wrapper for 9Router requests:
 * - Blocks redirect following so the bearer credential is never forwarded to
 *   an unexpected destination (`redirect: 'manual'`).
 * - Normalizes the verified non-streaming `data: [DONE]` response quirk.
 * - Leaves streaming responses unbuffered.
 */
export function createNineRouterFetch(
  fetchImpl: typeof globalThis.fetch = globalThis.fetch,
): typeof globalThis.fetch {
  return async (input, init) => {
    const response = await fetchImpl(input, { ...init, redirect: 'manual' })
    if (response.status >= 300 && response.status < 400) {
      throw new AiOperationError(
        'configuration',
        'The AI provider attempted an unexpected redirect.',
        { retryable: false, statusCode: response.status },
      )
    }
    if (isStreamingRequestBody(init?.body)) {
      return response
    }
    if (!response.ok) {
      return response
    }

    const contentType = response.headers.get('content-type') ?? ''
    const mayContainJson =
      contentType.includes('application/json') || contentType.includes('text/event-stream')
    if (!mayContainJson) {
      return response
    }

    const text = await response.text()
    const normalized = normalizeNineRouterNonStreamingBody(text)
    let isJson = false
    try {
      JSON.parse(normalized)
      isJson = true
    } catch {
      // Preserve an invalid or event-stream body without relabelling it.
    }
    if (!isJson) {
      return new Response(text, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      })
    }
    const headers = new Headers(response.headers)
    headers.set('content-type', 'application/json')
    headers.delete('content-length')
    headers.delete('content-encoding')
    return new Response(normalized, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  }
}

export interface NineRouterProviderOptions {
  fetchImpl?: typeof globalThis.fetch
}

/**
 * Builds the OpenAI-compatible provider for 9Router. Native structured output
 * (`response_format: json_schema`) was verified against the configured route,
 * so strict JSON schema structured output is enabled. Provider construction is
 * lazy per call to avoid requiring credentials during module import/build.
 */
export function createNineRouterProvider(
  config: NineRouterConfig,
  options: NineRouterProviderOptions = {},
) {
  return createOpenAICompatible({
    name: AI_PROVIDER_NAME,
    baseURL: config.baseUrl,
    apiKey: config.apiKey,
    includeUsage: true,
    supportsStructuredOutputs: true,
    fetch: createNineRouterFetch(options.fetchImpl),
  })
}

export interface ResolvedNineRouterModel {
  model: LanguageModel
  config: NineRouterConfig
}

/** Loads server configuration and resolves the configured 9Router model. */
export function resolveNineRouterModel(
  options: NineRouterProviderOptions & { config?: NineRouterConfig } = {},
): ResolvedNineRouterModel {
  const config = options.config ?? loadNineRouterConfig()
  const provider = createNineRouterProvider(config, options)
  return { model: provider(config.modelId), config }
}
