import '@tanstack/react-start/server-only'
import type { AiOperationType } from '@/schemas/ai'

/**
 * Bounded execution budgets per operation. Output allowances are intentionally
 * generous because reasoning-enabled routes count reasoning tokens against
 * `max_tokens`; the overall timeout bounds wall-clock execution.
 *
 * One coordinated attempt budget lives here. AI SDK automatic retries are
 * disabled (`maxRetries: 0`) and pg-boss queue automatic retries are disabled,
 * so nested retry multipliers cannot occur.
 */
export interface AiExecutionLimits {
  /** Overall deadline for one structured operation call, in milliseconds. */
  timeoutMs: number
  /** Provider output token budget (includes reasoning tokens on such routes). */
  maxOutputTokens: number
  /** Total provider attempts including the first and any repair attempts. */
  maxAttempts: number
  /** Base delay for bounded backoff between retryable attempts. */
  backoffBaseMs: number
  /** Limit of a single attempt; without it only the overall deadline applies. */
  attemptTimeoutMs?: number
  /**
   * First delay after a provider, network or timeout failure, doubled each time.
   * Without it those failures share `backoffBaseMs` with output repairs.
   */
  transportBackoffMs?: number
}

export const AI_OPERATION_LIMITS: Record<AiOperationType, AiExecutionLimits> = {
  'discovery.analyze-idea': {
    timeoutMs: 60_000,
    maxOutputTokens: 5_000,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  'discovery.generate-adaptive-questions': {
    timeoutMs: 45_000,
    maxOutputTokens: 4_500,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  'discovery.generate-follow-up-questions': {
    timeoutMs: 45_000,
    maxOutputTokens: 4_500,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  'discovery.recommend-answer': {
    timeoutMs: 30_000,
    maxOutputTokens: 2_000,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  'discovery.recommend-all-answers': {
    timeoutMs: 60_000,
    maxOutputTokens: 5_000,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  'tech-stack.recommend-stack': {
    timeoutMs: 60_000,
    maxOutputTokens: 5_000,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  'tech-stack.generate-features': {
    timeoutMs: 140_000,
    maxOutputTokens: 12_000,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  'tech-stack.retry-category': {
    timeoutMs: 45_000,
    maxOutputTokens: 2_500,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  // Full Spec documents are long. The overall deadline bounds wall clock while
  // the output budget must fit headings + requirement prose + tables. The queue
  // expiration (AI_OPERATION_QUEUE_EXPIRATION_SECONDS) exceeds this deadline.
  'spec.generate-document': {
    timeoutMs: 240_000,
    maxOutputTokens: 24_000,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  // A criteria set for many capabilities, with rule details and rich blocks.
  // Real provider runs can need bounded repair for an unknown reference or a
  // missed confirmed feature; five attempts fit inside the shared deadline and
  // the queue expiration (480s) still exceeds it.
  // The output budget includes reasoning: at 14,000 tokens real runs ended before
  // the JSON object was complete.
  'ac.generate-criteria': {
    timeoutMs: 300_000,
    maxOutputTokens: 32_000,
    maxAttempts: 5,
    backoffBaseMs: 250,
  },
  // Design is multi-call (screen manifest then per-screen HTML). The deadline
  // here is the shared operation budget used by the pipeline, not a per-call
  // allowance; the pipeline passes the remaining time to each provider call.
  // The queue expiration exceeds this deadline.
  'design.generate-screens': {
    timeoutMs: 420_000,
    maxOutputTokens: 16_000,
    maxAttempts: 2,
    backoffBaseMs: 250,
  },
  // Build is multi-call (one call per confirmed feature). As for Design, the
  // deadline is the shared operation budget and the pipeline bounds each call.
  // The queue expiration exceeds this deadline.
  'build.generate-plan': {
    timeoutMs: 420_000,
    maxOutputTokens: 12_000,
    maxAttempts: 3,
    backoffBaseMs: 250,
  },
  // Contextual workspace questions and structured proposals. Interactive,
  // bounded and account-scoped; no durable worker queue is needed.
  // A Spec revision returns the whole document, so it gets the generation budget.
  'workspace.assist': {
    timeoutMs: 240_000,
    maxOutputTokens: 24_000,
    maxAttempts: 2,
    backoffBaseMs: 250,
  },
  // Suggested next steps beside the composer. Nobody waits for them, so one
  // repair is enough and a failure simply leaves the suggestions out.
  'workspace.suggest': {
    timeoutMs: 90_000,
    maxOutputTokens: 8_000,
    maxAttempts: 2,
    backoffBaseMs: 250,
  },
}

export function resolveExecutionLimits(
  operationType: AiOperationType,
  overrides?: Partial<AiExecutionLimits>,
): AiExecutionLimits {
  return { ...AI_OPERATION_LIMITS[operationType], ...overrides }
}

/** Worker concurrency default (bounded parallel provider requests per worker). */
export const AI_WORKER_CONCURRENCY = 2
/** Interval for worker-side observation of persisted cancellation requests. */
export const AI_CANCELLATION_POLL_INTERVAL_MS = 500
/** Interim per-account active operation safeguard (not a commercial quota). */
export const AI_MAX_ACTIVE_OPERATIONS_PER_ACCOUNT = 3
/**
 * Operations the user did not ask for. They have their own small limit, so they
 * can never take a place from a request the user is waiting for.
 */
export const AI_BACKGROUND_OPERATION_TYPES: readonly AiOperationType[] = ['workspace.suggest']
export const AI_MAX_ACTIVE_BACKGROUND_OPERATIONS_PER_ACCOUNT = 2
/** Maximum serialized transient Discovery input bytes accepted per request. */
export const AI_MAX_TRANSIENT_INPUT_BYTES = 256 * 1024
