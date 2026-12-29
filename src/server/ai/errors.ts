import '@tanstack/react-start/server-only'
import { APICallError, NoObjectGeneratedError, NoOutputGeneratedError, RetryError } from 'ai'
import type { AiFailureReason } from '@/schemas/ai'

/** Failure detail for a response that ended before its content was complete. */
export const AI_OUTPUT_TRUNCATED = 'output-truncated'

/**
 * Normalized AI execution error. Messages are safe for clients and logs: raw
 * provider response bodies, request authorization headers, and prompt content
 * are never attached.
 */
export class AiOperationError extends Error {
  readonly reason: AiFailureReason
  readonly retryable: boolean
  readonly statusCode: number | null
  /**
   * Safe, bounded diagnostic naming the drifted source fields (never content,
   * prompts or provider payloads). Persisted with the failure so stale-source
   * failures are observable.
   */
  readonly detail: string | null

  constructor(
    reason: AiFailureReason,
    message: string,
    options?: {
      retryable?: boolean
      statusCode?: number | null
      cause?: unknown
      detail?: string | null
    },
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined)
    this.name = 'AiOperationError'
    this.reason = reason
    this.retryable = options?.retryable ?? false
    this.statusCode = options?.statusCode ?? null
    this.detail = options?.detail ? options.detail.slice(0, 200) : null
  }
}

export function isRetryableAiError(error: unknown): boolean {
  if (error instanceof AiOperationError) {
    return error.retryable
  }
  if (error instanceof APICallError) {
    return isRetryableStatus(error.statusCode)
  }
  if (error instanceof TypeError) {
    return true
  }
  return false
}

function isRetryableStatus(statusCode: number | undefined): boolean {
  if (statusCode === undefined) return true
  return statusCode === 408 || statusCode === 409 || statusCode === 429 || statusCode >= 500
}

export interface SafeAiErrorSummary {
  name: string
  reason: AiFailureReason
  statusCode: number | null
  retryable: boolean
  providerRequestId: string | null
  detail: string | null
}

/**
 * Classifies provider/transport failures without exposing response bodies.
 * Callers handle cancellation and timeout explicitly before calling this.
 */
export function classifyProviderError(error: unknown): AiOperationError {
  if (error instanceof AiOperationError) {
    return error
  }

  if (error instanceof NoObjectGeneratedError) {
    return new AiOperationError(
      'invalid-output',
      'The AI model returned an invalid structured response.',
      {
        retryable: true,
        cause: error,
        detail: error.finishReason === 'length' ? AI_OUTPUT_TRUNCATED : null,
      },
    )
  }

  // A response that ends before any text exists, typically because reasoning
  // consumed the whole output budget. It is a model output failure, not a
  // provider outage, so another bounded attempt can succeed.
  if (NoOutputGeneratedError.isInstance(error)) {
    return new AiOperationError(
      'invalid-output',
      'The AI model returned an invalid structured response.',
      { retryable: true, cause: error, detail: AI_OUTPUT_TRUNCATED },
    )
  }

  if (error instanceof RetryError) {
    return new AiOperationError(
      'provider',
      'The AI provider is temporarily unavailable. Please try again.',
      { retryable: true, cause: error },
    )
  }

  if (error instanceof APICallError) {
    const status = error.statusCode ?? null
    if (status === 401 || status === 403) {
      return new AiOperationError(
        'configuration',
        'The AI provider rejected the server credentials.',
        { retryable: false, statusCode: status, cause: error },
      )
    }
    if (status === 404) {
      return new AiOperationError('provider', 'The configured AI model is unavailable.', {
        retryable: false,
        statusCode: status,
        cause: error,
      })
    }
    if (status !== null && status >= 300 && status < 400) {
      return new AiOperationError(
        'configuration',
        'The AI provider attempted an unexpected redirect.',
        { retryable: false, statusCode: status, cause: error },
      )
    }
    if (status === 429) {
      return new AiOperationError(
        'rate-limited',
        'The AI provider is busy. Please try again shortly.',
        { retryable: true, statusCode: status, cause: error },
      )
    }
    if (status !== null && status >= 400 && status < 500) {
      return new AiOperationError('provider', 'The AI provider could not process the request.', {
        retryable: false,
        statusCode: status,
        cause: error,
      })
    }
    if (error.isRetryable || isRetryableStatus(error.statusCode)) {
      return new AiOperationError(
        'provider',
        'The AI provider is temporarily unavailable. Please try again.',
        { retryable: true, statusCode: status, cause: error },
      )
    }
    return new AiOperationError('provider', 'The AI provider request failed.', {
      retryable: false,
      statusCode: status,
      cause: error,
    })
  }

  const name = error instanceof Error ? error.name : 'UnknownError'
  if (name === 'TimeoutError' || name === 'AbortError') {
    return new AiOperationError('cancelled', 'The AI request was cancelled.', {
      retryable: false,
      cause: error,
    })
  }

  if (error instanceof TypeError) {
    return new AiOperationError(
      'network',
      'Could not reach the AI provider. Check your connection and try again.',
      { retryable: true, cause: error },
    )
  }

  return new AiOperationError('provider', 'The AI request failed. Please try again.', {
    retryable: false,
    cause: error,
  })
}

/** Safe structured summary for Pino/Sentry; never includes response bodies. */
export function summarizeAiError(error: unknown): SafeAiErrorSummary {
  if (error instanceof AiOperationError) {
    return {
      name: error.name,
      reason: error.reason,
      statusCode: error.statusCode,
      retryable: error.retryable,
      providerRequestId: null,
      detail: error.detail,
    }
  }
  const normalized = classifyProviderError(error)
  let providerRequestId: string | null = null
  if (error instanceof APICallError) {
    providerRequestId = error.responseHeaders?.['x-request-id'] ?? null
  }
  return {
    name: error instanceof Error ? error.name : 'UnknownError',
    reason: normalized.reason,
    statusCode: normalized.statusCode,
    retryable: normalized.retryable,
    providerRequestId,
    detail: normalized.detail,
  }
}

const SAFE_MESSAGE_BY_REASON: Record<AiFailureReason, string> = {
  session: 'Not authenticated.',
  restricted: 'Your account is restricted. Contact support for help.',
  invalid: 'The AI request input is invalid.',
  'not-found': 'The requested resource was not found.',
  archived: 'Archived projects cannot use AI generation.',
  'planning-locked': 'Planning is locked for this project.',
  stale: 'The project context changed while AI was running. Refresh and try again.',
  conflict: 'This AI operation conflicts with an existing request.',
  'in-progress': 'This AI operation is still running.',
  cancelled: 'The AI request was cancelled.',
  timeout: 'The AI request timed out. Please try again.',
  configuration: 'AI generation is not configured on the server.',
  provider: 'The AI provider could not complete the request. Please try again.',
  network: 'Could not reach the AI provider. Check your connection and try again.',
  'rate-limited': 'The AI provider is busy. Please try again shortly.',
  'invalid-output': 'The AI model returned an invalid response. Please try again.',
  'concurrency-limit': 'Too many AI requests are running for this account. Wait for one to finish.',
  'usage-limit':
    'Your AI usage limit has been reached. Wait for your allowance to reset or upgrade your plan.',
  unavailable: 'AI generation is temporarily unavailable. Please try again.',
  interrupted: 'Generation was interrupted before it completed. Retry to generate again.',
}

export function safeFailureMessage(reason: AiFailureReason): string {
  return SAFE_MESSAGE_BY_REASON[reason]
}

/** Maps any thrown failure into a safe client-facing failure union member. */
export function toAiFailure(
  error: unknown,
  operationId?: string,
): {
  ok: false
  reason: AiFailureReason
  message: string
  operationId?: string
} {
  const normalized = classifyProviderError(error)
  return {
    ok: false,
    reason: normalized.reason,
    message: safeFailureMessage(normalized.reason),
    ...(operationId ? { operationId } : {}),
  }
}
