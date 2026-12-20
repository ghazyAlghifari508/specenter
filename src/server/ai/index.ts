import '@tanstack/react-start/server-only'
import { getServerEnv, type ServerEnv } from '@/server/env'

/**
 * AI integration boundary reserved for the backend implementation phase.
 * Planned stack:
 * - Core streaming & structured outputs: `ai` (Vercel AI SDK)
 * - Gateway adapter: `createOpenAICompatible` from `@ai-sdk/openai-compatible` targeting 9Router
 * - Transport: direct SSE / ReadableStream for interactive conversations; pg-boss for durable generation
 *
 * No provider requests or endpoints are active during F01.
 */
export const AI_BOUNDARY_STATUS = 'deferred' as const

/** Default 9Router model/ combo for Specenter AI generation. */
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
