import '@tanstack/react-start/server-only'
import { z } from 'zod'
import type { LanguageModelUsage } from 'ai'
import type { AiUsageStatus } from '@/db/schema/ai'

/**
 * Normalized factual usage measurement. Unknown values remain null and are
 * never fabricated as zero. Token subcategories (cached input, reasoning) are
 * stored alongside provider totals without double counting them.
 */
export interface NormalizedUsage {
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
  cachedInputTokens: number | null
  reasoningTokens: number | null
  usageStatus: AiUsageStatus
}

const TokenCountSchema = z.number().finite().nonnegative().nullish()

const RawUsageSchema = z
  .object({
    inputTokens: TokenCountSchema,
    outputTokens: TokenCountSchema,
    totalTokens: TokenCountSchema,
    inputTokenDetails: z
      .object({
        cacheReadTokens: TokenCountSchema,
      })
      .partial()
      .nullish(),
    outputTokenDetails: z
      .object({
        reasoningTokens: TokenCountSchema,
      })
      .partial()
      .nullish(),
  })
  .passthrough()

function toCount(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

/**
 * Converts AI SDK / provider usage metadata into the stored measurement shape.
 *
 * - Reported numbers (including genuine zero) keep `usageStatus: 'reported'`.
 * - Partially reported totals become `'partial'`.
 * - No numeric usage becomes `'missing'`, or `'unknown'` when the attempt was
 *   interrupted (cancelled/timed out) after starting.
 */
export function normalizeProviderUsage(
  usage: LanguageModelUsage | unknown,
  options: { interrupted?: boolean } = {},
): NormalizedUsage {
  if (usage === undefined || usage === null) {
    return {
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      cachedInputTokens: null,
      reasoningTokens: null,
      usageStatus: options.interrupted ? 'unknown' : 'missing',
    }
  }

  const parsed = RawUsageSchema.safeParse(usage)
  if (!parsed.success) {
    return {
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      cachedInputTokens: null,
      reasoningTokens: null,
      usageStatus: options.interrupted ? 'unknown' : 'missing',
    }
  }

  const inputTokens = toCount(parsed.data.inputTokens)
  const outputTokens = toCount(parsed.data.outputTokens)
  const totalTokens = toCount(parsed.data.totalTokens)
  const cachedInputTokens = toCount(parsed.data.inputTokenDetails?.cacheReadTokens)
  const reasoningTokens = toCount(parsed.data.outputTokenDetails?.reasoningTokens)

  const coreValues = [inputTokens, outputTokens, totalTokens]
  const presentCore = coreValues.filter((value) => value !== null).length
  let usageStatus: AiUsageStatus
  if (presentCore === 3) {
    usageStatus = 'reported'
  } else if (presentCore > 0) {
    usageStatus = 'partial'
  } else if (cachedInputTokens !== null || reasoningTokens !== null) {
    usageStatus = 'partial'
  } else {
    usageStatus = options.interrupted ? 'unknown' : 'missing'
  }

  return {
    inputTokens,
    outputTokens,
    totalTokens,
    cachedInputTokens,
    reasoningTokens,
    usageStatus,
  }
}

/** Extracts usage metadata attached to AI SDK structured-output errors. */
export function extractUsageFromError(error: unknown): unknown {
  if (typeof error !== 'object' || error === null) {
    return undefined
  }
  const candidate = error as { usage?: unknown; cause?: unknown }
  if (candidate.usage !== undefined && candidate.usage !== null) {
    return candidate.usage
  }
  if (typeof candidate.cause === 'object' && candidate.cause !== null) {
    const cause = candidate.cause as { usage?: unknown }
    if (cause.usage !== undefined && cause.usage !== null) {
      return cause.usage
    }
  }
  return undefined
}

export function hasReportedTokenUsage(usage: NormalizedUsage): boolean {
  return (
    usage.inputTokens !== null ||
    usage.outputTokens !== null ||
    usage.totalTokens !== null ||
    usage.cachedInputTokens !== null ||
    usage.reasoningTokens !== null
  )
}
