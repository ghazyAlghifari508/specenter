import '@tanstack/react-start/server-only'
import { getServerEnv, requireServerEnvKeys, type ServerEnv } from '@/server/env'

/** Default 9Router model/combo for Specenter AI generation (UD07). */
export const DEFAULT_AI_MODEL_ID = 'specenter'

/**
 * Resolves the 9Router model id used for AI generation. Defaults to the
 * `specenter` combo and allows an explicit `NINE_ROUTER_MODEL` override.
 */
export function resolveAiModelId(
  env: Pick<ServerEnv, 'NINE_ROUTER_MODEL'> = getServerEnv(),
): string {
  return env.NINE_ROUTER_MODEL ?? DEFAULT_AI_MODEL_ID
}

/** Safe configuration failure; never includes credential values. */
export class AiConfigurationError extends Error {
  readonly code = 'configuration' as const

  constructor(message: string) {
    super(message)
    this.name = 'AiConfigurationError'
  }
}

export interface NineRouterConfig {
  /** Normalized OpenAI-compatible API base URL (always ends with `/v1`). */
  readonly baseUrl: string
  readonly apiKey: string
  readonly modelId: string
}

/**
 * Normalizes the configured 9Router base URL.
 *
 * - Only http/https URLs are accepted.
 * - Embedded credentials, query strings, and fragments are rejected/removed
 *   so the destination comes exclusively from trusted server configuration.
 * - A missing API prefix becomes `/v1`; duplicate trailing `/v1` segments are
 *   collapsed so requests can never hit `/v1/v1/chat/completions`.
 */
export function normalizeNineRouterBaseUrl(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    throw new AiConfigurationError('NINE_ROUTER_BASE_URL is not configured.')
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new AiConfigurationError('NINE_ROUTER_BASE_URL is not a valid URL.')
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AiConfigurationError('NINE_ROUTER_BASE_URL must use http or https.')
  }
  if (url.username.length > 0 || url.password.length > 0) {
    throw new AiConfigurationError('NINE_ROUTER_BASE_URL must not contain embedded credentials.')
  }

  url.search = ''
  url.hash = ''

  let pathname = url.pathname.replace(/\/+/g, '/').replace(/\/+$/g, '')
  // Collapse repeated trailing /v1 segments without touching other path prefixes.
  pathname = pathname.replace(/(?:\/v1)+$/i, '/v1')
  if (pathname.length === 0 || pathname === '/') {
    pathname = '/v1'
  } else if (!/\/v1$/i.test(pathname)) {
    pathname = `${pathname}/v1`
  }

  url.pathname = pathname
  return url.toString().replace(/\/$/g, '')
}

function readServerAiEnv(source: Record<string, string | undefined>): ServerEnv {
  try {
    return getServerEnv(source)
  } catch {
    throw new AiConfigurationError(
      'AI provider configuration is invalid. Check NINE_ROUTER_BASE_URL, NINE_ROUTER_API_KEY, and NINE_ROUTER_MODEL.',
    )
  }
}

/**
 * Loads the server-only 9Router configuration on demand. A missing or invalid
 * configuration produces an explicit configuration error only when AI
 * functionality is requested; unrelated pages and project operations keep
 * working when the provider is unavailable.
 */
export function loadNineRouterConfig(
  source: Record<string, string | undefined> = process.env,
): NineRouterConfig {
  const env = readServerAiEnv(source)

  try {
    requireServerEnvKeys(['NINE_ROUTER_BASE_URL', 'NINE_ROUTER_API_KEY'], source)
  } catch {
    const missing: string[] = []
    if (!env.NINE_ROUTER_BASE_URL) missing.push('NINE_ROUTER_BASE_URL')
    if (!env.NINE_ROUTER_API_KEY) missing.push('NINE_ROUTER_API_KEY')
    throw new AiConfigurationError(
      `AI provider configuration is incomplete. Missing: ${missing.join(', ') || 'required variables'}.`,
    )
  }

  if (!env.NINE_ROUTER_BASE_URL || !env.NINE_ROUTER_API_KEY) {
    throw new AiConfigurationError(
      'AI provider configuration is incomplete. Check NINE_ROUTER_BASE_URL and NINE_ROUTER_API_KEY.',
    )
  }

  return {
    baseUrl: normalizeNineRouterBaseUrl(env.NINE_ROUTER_BASE_URL),
    apiKey: env.NINE_ROUTER_API_KEY,
    modelId: resolveAiModelId({ NINE_ROUTER_MODEL: env.NINE_ROUTER_MODEL }),
  }
}
