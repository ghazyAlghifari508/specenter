import '@tanstack/react-start/server-only'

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
