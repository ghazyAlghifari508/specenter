import '@tanstack/react-start/server-only'
import {
  NoObjectGeneratedError,
  Output,
  streamText,
  TypeValidationError,
  type LanguageModel,
} from 'ai'
import { z } from 'zod'
import type { AiAttemptStatus } from '@/db/schema/ai'
import type { AiOperationType } from '@/schemas/ai'
import { createServerLogger } from '@/server/logger'
import { AI_OUTPUT_TRUNCATED, AiOperationError, classifyProviderError } from './errors'
import { resolveExecutionLimits, type AiExecutionLimits } from './operation-definitions'
import { AI_PROVIDER_NAME } from './provider'
import { extractUsageFromError, normalizeProviderUsage, type NormalizedUsage } from './usage'

const log = createServerLogger({ name: 'ai-execution' })

export type DomainValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] }

export interface AttemptDescriptor {
  attemptId: string | null
  attemptNumber: number
  startedAtMs: number
  startedAtIso: string
}

export interface ExecutionHooks {
  beginAttempt(input: { operationId: string; modelId: string }): Promise<AttemptDescriptor>
  finishAttempt(input: {
    operationId: string
    attempt: AttemptDescriptor
    modelId: string
    status: AiAttemptStatus
    usage: NormalizedUsage
    durationMs: number
    errorCode: string | null
  }): Promise<void>
  isCancellationRequested?(operationId: string): Promise<boolean>
  /**
   * Persists bounded provisional progress for a streaming worker operation.
   * Implementations must never fail the generation because a progress write
   * failed.
   */
  onProgress?(operationId: string, progress: unknown): Promise<void>
}

/** `off` answers directly, for long outputs that have to finish in time. */
export type ReasoningMode = 'off'

export interface StructuredGenerationRequest {
  model: LanguageModel | null
  system: string
  prompt: string
  outputSchema: z.ZodType<unknown>
  maxOutputTokens: number
  reasoning?: ReasoningMode
  abortSignal: AbortSignal
}

/**
 * The configured route honours `thinking`, while `reasoning_effort` changed
 * nothing there: the same screen request spent 3,000 to 24,000 reasoning tokens.
 */
function providerOptionsFor(reasoning: ReasoningMode | undefined) {
  return reasoning === 'off'
    ? { providerOptions: { [AI_PROVIDER_NAME]: { thinking: { type: 'disabled' } } } }
    : {}
}

export interface StructuredGenerationResponse {
  output: unknown
  usage: unknown
  text: string
  finishReason: string
}

export type StructuredGenerator = (
  request: StructuredGenerationRequest,
) => Promise<StructuredGenerationResponse>

/**
 * Closes missing trailing JSON containers when a provider response stops
 * immediately after a complete value but omits its final `}` / `]` characters.
 * Only structural delimiters are appended, never fields or values; an
 * unterminated string or mismatched delimiter returns null.
 */
function closeIncompleteJsonDelimiters(text: string): string | null {
  const stack: string[] = []
  let inString = false
  let escaped = false
  for (const character of text) {
    if (inString) {
      if (escaped) {
        escaped = false
      } else if (character === '\\') {
        escaped = true
      } else if (character === '"') {
        inString = false
      }
      continue
    }
    if (character === '"') {
      inString = true
      continue
    }
    if (character === '{') {
      stack.push('}')
      continue
    }
    if (character === '[') {
      stack.push(']')
      continue
    }
    if (character === '}' || character === ']') {
      if (stack.pop() !== character) return null
    }
  }
  if (inString || stack.length === 0 || stack.length > 8) return null
  return `${text}${stack.reverse().join('')}`
}

/**
 * Deterministic bounded JSON extraction used as AI SDK `repairText`: strips a
 * markdown code fence and extracts the outer JSON object when the model wraps
 * valid JSON in whitespace/prose. It also closes missing trailing containers
 * when a response ends at a complete value. It never invents fields or values.
 */
export async function repairStructuredJsonText(options: {
  text: string
  error: unknown
}): Promise<string | null> {
  let candidate = options.text.trim()
  if (candidate.startsWith('```')) {
    const firstLineEnd = candidate.indexOf('\n')
    if (firstLineEnd >= 0) {
      candidate = candidate.slice(firstLineEnd + 1)
    }
    const closingFence = candidate.lastIndexOf('```')
    if (closingFence >= 0) {
      candidate = candidate.slice(0, closingFence)
    }
    candidate = candidate.trim()
  }
  try {
    JSON.parse(candidate)
    return candidate
  } catch {
    const firstBrace = candidate.indexOf('{')
    const lastBrace = candidate.lastIndexOf('}')
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      const sliced = candidate.slice(firstBrace, lastBrace + 1)
      try {
        JSON.parse(sliced)
        return sliced
      } catch {
        const closed = closeIncompleteJsonDelimiters(sliced)
        if (closed !== null) {
          try {
            JSON.parse(closed)
            return closed
          } catch {
            return null
          }
        }
        return null
      }
    }
    const closed = closeIncompleteJsonDelimiters(candidate)
    if (closed !== null) {
      try {
        JSON.parse(closed)
        return closed
      } catch {
        return null
      }
    }
    return null
  }
}

/**
 * Returns one complete response but receives it as a stream. The configured
 * gateway holds non-streaming responses: identical screen requests took 13-18 s
 * streamed, and 60 s to more than 260 s otherwise.
 */
export const defaultStructuredGenerator: StructuredGenerator = async (request) => {
  if (!request.model) {
    throw new AiOperationError('configuration', 'AI provider is not configured.', {
      retryable: false,
    })
  }
  // Provider errors become part of the stream; without the original one the
  // result only reports that there was no output.
  const streamErrors: unknown[] = []
  try {
    const result = streamText({
      model: request.model,
      system: request.system,
      prompt: request.prompt,
      output: Output.object({ schema: request.outputSchema }),
      maxOutputTokens: request.maxOutputTokens,
      ...providerOptionsFor(request.reasoning),
      maxRetries: 0,
      abortSignal: request.abortSignal,
      onError: ({ error }) => {
        streamErrors.push(error)
      },
    })
    const [output, usage, text, finishReason] = await Promise.all([
      result.output,
      result.usage,
      result.text,
      result.finishReason,
    ])
    return { output, usage, text, finishReason }
  } catch (caught) {
    const error = streamErrors[0] ?? caught
    // An answer cut at the output limit is never repaired: closing its brackets
    // would pass off an incomplete list as the whole one.
    if (error instanceof NoObjectGeneratedError && error.text && error.finishReason !== 'length') {
      const repaired = await repairStructuredJsonText({ text: error.text, error })
      if (repaired !== null) {
        try {
          const parsed: unknown = JSON.parse(repaired)
          return {
            output: parsed,
            usage: error.usage,
            text: repaired,
            finishReason: error.finishReason ?? 'stop',
          }
        } catch {
          // Fall through to the original structured error.
        }
      }
    }
    throw error
  }
}

export interface StreamingGenerationRequest {
  model: LanguageModel | null
  system: string
  prompt: string
  outputSchema: z.ZodType<unknown>
  maxOutputTokens: number
  reasoning?: ReasoningMode
  abortSignal: AbortSignal
}

export interface StreamingGenerationRun {
  partials: AsyncIterable<unknown>
  completed: Promise<{ output: unknown; usage: unknown; finishReason: string }>
}

export type StructuredStreamGenerator = (
  request: StreamingGenerationRequest,
) => StreamingGenerationRun

export const defaultStructuredStreamGenerator: StructuredStreamGenerator = (request) => {
  if (!request.model) {
    throw new AiOperationError('configuration', 'AI provider is not configured.', {
      retryable: false,
    })
  }
  // As above: a provider error ends the stream without output, which alone
  // would read as an incomplete answer of the model.
  const streamErrors: unknown[] = []
  const result = streamText({
    model: request.model,
    system: request.system,
    prompt: request.prompt,
    output: Output.object({ schema: request.outputSchema }),
    maxOutputTokens: request.maxOutputTokens,
    ...providerOptionsFor(request.reasoning),
    maxRetries: 0,
    abortSignal: request.abortSignal,
    onError: ({ error }) => {
      streamErrors.push(error)
    },
  })
  return {
    partials: result.partialOutputStream,
    completed: (async () => {
      try {
        const output = await result.output
        const usage = await result.usage
        const finishReason = await result.finishReason
        return { output, usage, finishReason }
      } catch (error) {
        throw streamErrors[0] ?? error
      }
    })(),
  }
}

export interface TextStreamGenerationRequest {
  model: LanguageModel | null
  system: string
  prompt: string
  maxOutputTokens: number
  abortSignal: AbortSignal
}

export interface TextStreamGenerationRun {
  deltas: AsyncIterable<string>
  completed: Promise<{ text: string; usage: unknown; finishReason: string }>
}

export type TextStreamGenerator = (request: TextStreamGenerationRequest) => TextStreamGenerationRun

export const defaultTextStreamGenerator: TextStreamGenerator = (request) => {
  if (!request.model) {
    throw new AiOperationError('configuration', 'AI provider is not configured.', {
      retryable: false,
    })
  }
  const result = streamText({
    model: request.model,
    system: request.system,
    prompt: request.prompt,
    maxOutputTokens: request.maxOutputTokens,
    maxRetries: 0,
    abortSignal: request.abortSignal,
  })
  return {
    deltas: result.textStream,
    completed: (async () => {
      const text = await result.text
      const usage = await result.usage
      const finishReason = await result.finishReason
      return { text, usage, finishReason }
    })(),
  }
}

function abortReasonError(
  deadline: AbortSignal,
  external: AbortSignal | undefined,
): AiOperationError {
  if (deadline.aborted) {
    return new AiOperationError('timeout', 'The AI request timed out. Please try again.', {
      retryable: false,
    })
  }
  if (external?.aborted) {
    const reason: unknown = external.reason
    if (reason instanceof AiOperationError) {
      return reason
    }
    return new AiOperationError('cancelled', 'The AI request was cancelled.', {
      retryable: false,
    })
  }
  return new AiOperationError('cancelled', 'The AI request was cancelled.', {
    retryable: false,
  })
}

function observeCompletion(promise: Promise<unknown>): void {
  void promise.then(
    () => undefined,
    () => undefined,
  )
}

function raceWithSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  observeCompletion(promise)
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      promise.then(
        () => undefined,
        () => undefined,
      )
      reject(signal.reason)
      return
    }
    const onAbort = () => {
      signal.removeEventListener('abort', onAbort)
      reject(signal.reason)
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      },
    )
  })
}

function waitWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(signal.reason)
  }
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

const RejectedIssuesSchema = z.object({
  issues: z.array(
    z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() }),
  ),
})

/**
 * Schema issues of an object the SDK rejected while reading a response: paths
 * and messages only, never the generated content.
 */
function rejectedSchemaIssues(error: unknown): string[] | null {
  if (!NoObjectGeneratedError.isInstance(error)) return null
  if (!TypeValidationError.isInstance(error.cause)) return null
  const parsed = RejectedIssuesSchema.safeParse(error.cause.cause)
  return parsed.success ? toValidationErrors(parsed.data.issues) : null
}

function toValidationErrors(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): string[] {
  return issues.slice(0, 12).map((issue) => {
    const path = issue.path.map((segment) => String(segment)).join('.')
    return path.length > 0 ? `${path}: ${issue.message}` : issue.message
  })
}

function createCombinedSignal(
  deadline: AbortController,
  external: AbortSignal | undefined,
): AbortSignal {
  return external
    ? AbortSignal.any([deadline.signal, external])
    : AbortSignal.any([deadline.signal])
}

/** Ensures a stream run's completion is observed even if partial iteration fails. */
function observeStreamRun<T extends { completed: Promise<unknown> }>(run: T): T {
  observeCompletion(run.completed)
  return run
}

const attemptOutcomes = new WeakMap<AttemptDescriptor, Promise<void>>()

async function recordAttemptOutcome(
  hooks: ExecutionHooks | undefined,
  input: {
    operationId: string
    attempt: AttemptDescriptor
    modelId: string
    status: AiAttemptStatus
    usage: NormalizedUsage
    errorCode: string | null
  },
): Promise<void> {
  if (!hooks) {
    return
  }
  const existing = attemptOutcomes.get(input.attempt)
  if (existing) {
    return existing
  }
  const outcome = (async () => {
    try {
      await hooks.finishAttempt({
        operationId: input.operationId,
        attempt: input.attempt,
        modelId: input.modelId,
        status: input.status,
        usage: input.usage,
        durationMs: Math.max(0, Date.now() - input.attempt.startedAtMs),
        errorCode: input.errorCode,
      })
    } catch {
      throw new AiOperationError(
        'unavailable',
        'Could not record the AI execution attempt. Please try again.',
        { retryable: false },
      )
    }
  })()
  attemptOutcomes.set(input.attempt, outcome)
  return outcome
}

async function beginAttemptTracked(
  hooks: ExecutionHooks | undefined,
  operationId: string,
  modelId: string,
  fallbackNumber: number,
): Promise<AttemptDescriptor> {
  if (!hooks) {
    const now = Date.now()
    return {
      attemptId: null,
      attemptNumber: fallbackNumber,
      startedAtMs: now,
      startedAtIso: new Date(now).toISOString(),
    }
  }
  try {
    return await hooks.beginAttempt({ operationId, modelId })
  } catch {
    throw new AiOperationError(
      'unavailable',
      'Could not register the AI execution attempt. Please try again.',
      { retryable: false },
    )
  }
}

async function isCancellationRequested(
  hooks: ExecutionHooks | undefined,
  operationId: string,
): Promise<boolean> {
  if (!hooks?.isCancellationRequested) {
    return false
  }
  try {
    return await hooks.isCancellationRequested(operationId)
  } catch {
    throw new AiOperationError(
      'unavailable',
      'Could not verify AI operation state. Please try again.',
      { retryable: false },
    )
  }
}

export interface ExecuteStructuredOptions<T, V = T> {
  operationId: string
  operationType: AiOperationType
  model: LanguageModel | null
  modelId: string
  system: string
  prompt: string
  outputSchema: z.ZodType<T>
  validate?: (value: T) => DomainValidationResult<V>
  signal?: AbortSignal
  hooks?: ExecutionHooks
  generate?: StructuredGenerator
  reasoning?: ReasoningMode
  /**
   * Opt-in incremental provider streaming. The same bounded attempt loop,
   * deadline, usage and validation rules apply; partials are observations only
   * and are never treated as a completed structured result.
   */
  stream?: {
    generate?: StructuredStreamGenerator
    onPartial: (partial: unknown) => void | Promise<void>
  }
  limits?: Partial<AiExecutionLimits>
}

export interface StructuredExecutionResult<V> {
  value: V
  operationId: string
  modelId: string
  attempts: number
  usage: NormalizedUsage[]
  durationMs: number
}

/**
 * Reusable structured execution boundary.
 *
 * Responsibilities:
 * - bounded coordinated attempts (AI SDK automatic retries disabled)
 * - structured schema parse + domain validation before returning
 * - bounded repair feedback on invalid output
 * - cancellation and overall deadline propagation
 * - attempt/usage hooks for every provider attempt (including failures)
 */
export function executeStructured<T>(
  options: ExecuteStructuredOptions<T, T>,
): Promise<StructuredExecutionResult<T>>
export function executeStructured<T, V>(
  options: ExecuteStructuredOptions<T, V> & {
    validate: (value: T) => DomainValidationResult<V>
  },
): Promise<StructuredExecutionResult<V>>
export async function executeStructured<T, V>(
  options: ExecuteStructuredOptions<T, V>,
): Promise<StructuredExecutionResult<unknown>> {
  const limits = resolveExecutionLimits(options.operationType, options.limits)
  const generator = options.generate ?? defaultStructuredGenerator
  const startedAt = Date.now()
  const deadline = new AbortController()
  const timer = setTimeout(() => {
    deadline.abort(new AiOperationError('timeout', 'The AI request timed out. Please try again.'))
  }, limits.timeoutMs)
  const combinedSignal = createCombinedSignal(deadline, options.signal)
  const usages: NormalizedUsage[] = []
  let attempts = 0
  let transportFailures = 0
  let repairFeedback: string | null = null

  try {
    for (let attemptNumber = 1; attemptNumber <= limits.maxAttempts; attemptNumber += 1) {
      if (combinedSignal.aborted) {
        throw abortReasonError(deadline.signal, options.signal)
      }
      if (await isCancellationRequested(options.hooks, options.operationId)) {
        throw new AiOperationError('cancelled', 'The AI request was cancelled.', {
          retryable: false,
        })
      }

      attempts += 1
      const attempt = await beginAttemptTracked(
        options.hooks,
        options.operationId,
        options.modelId,
        attemptNumber,
      )
      const prompt =
        repairFeedback === null
          ? options.prompt
          : `${options.prompt}\n\nPrevious attempt failed validation:\n${repairFeedback}\n\nReturn a corrected JSON object that fixes every issue and matches the required schema.`

      // One stalled response may use up its own attempt, never the time of the
      // attempts after it.
      const attemptDeadline = new AbortController()
      const attemptTimer =
        limits.attemptTimeoutMs === undefined
          ? null
          : setTimeout(() => {
              attemptDeadline.abort(
                new AiOperationError('timeout', 'The AI request timed out. Please try again.', {
                  retryable: true,
                }),
              )
            }, limits.attemptTimeoutMs)
      const attemptSignal =
        attemptTimer === null
          ? combinedSignal
          : AbortSignal.any([combinedSignal, attemptDeadline.signal])

      let rawResponse: StructuredGenerationResponse | null = null
      try {
        if (options.stream) {
          const streamGenerator = options.stream.generate ?? defaultStructuredStreamGenerator
          const run = observeStreamRun(
            streamGenerator({
              model: options.model,
              system: options.system,
              prompt,
              outputSchema: options.outputSchema,
              maxOutputTokens: limits.maxOutputTokens,
              reasoning: options.reasoning,
              abortSignal: attemptSignal,
            }),
          )
          let partialCount = 0
          for await (const partial of run.partials) {
            if (combinedSignal.aborted) {
              throw abortReasonError(deadline.signal, options.signal)
            }
            attemptSignal.throwIfAborted()
            partialCount += 1
            try {
              await options.stream.onPartial(partial)
            } catch {
              // Progress observation must never fail provider execution.
            }
          }
          log.debug(
            {
              operationId: options.operationId,
              operationType: options.operationType,
              partialCount,
            },
            'Structured stream completed',
          )
          const completed = await raceWithSignal(run.completed, attemptSignal)
          rawResponse = {
            output: completed.output,
            usage: completed.usage,
            text: '',
            finishReason: completed.finishReason,
          }
        } else {
          rawResponse = await raceWithSignal(
            generator({
              model: options.model,
              system: options.system,
              prompt,
              outputSchema: options.outputSchema,
              maxOutputTokens: limits.maxOutputTokens,
              reasoning: options.reasoning,
              abortSignal: attemptSignal,
            }),
            attemptSignal,
          )
        }
      } catch (error) {
        if (combinedSignal.aborted) {
          const abortError = abortReasonError(deadline.signal, options.signal)
          const usage = normalizeProviderUsage(extractUsageFromError(error), {
            interrupted: true,
          })
          usages.push(usage)
          await recordAttemptOutcome(options.hooks, {
            operationId: options.operationId,
            attempt,
            modelId: options.modelId,
            status: abortError.reason === 'timeout' ? 'timed_out' : 'cancelled',
            usage,
            errorCode: abortError.reason,
          })
          throw abortError
        }
        const classified = classifyProviderError(
          attemptDeadline.signal.aborted ? attemptDeadline.signal.reason : error,
        )
        const usage = normalizeProviderUsage(extractUsageFromError(error))
        usages.push(usage)
        const attemptStatus: AiAttemptStatus =
          classified.reason === 'invalid-output'
            ? 'invalid_output'
            : classified.reason === 'timeout'
              ? 'timed_out'
              : classified.reason === 'cancelled'
                ? 'cancelled'
                : 'failed'
        await recordAttemptOutcome(options.hooks, {
          operationId: options.operationId,
          attempt,
          modelId: options.modelId,
          status: attemptStatus,
          usage,
          errorCode: classified.reason,
        })
        if (classified.retryable && attemptNumber < limits.maxAttempts) {
          const invalidOutput = classified.reason === 'invalid-output'
          if (invalidOutput) {
            const issues = rejectedSchemaIssues(error)
            if (issues) {
              log.debug(
                {
                  operationId: options.operationId,
                  operationType: options.operationType,
                  issues,
                },
                'Structured output failed schema validation',
              )
            }
            repairFeedback =
              classified.detail === AI_OUTPUT_TRUNCATED
                ? 'The previous response ended before the JSON object was complete. Return a more compact object that still satisfies every requirement.'
                : (issues?.join('\n') ??
                  'The previous response was not valid JSON matching the required schema.')
          } else {
            transportFailures += 1
          }
          try {
            await waitWithAbort(
              invalidOutput || limits.transportBackoffMs === undefined
                ? limits.backoffBaseMs * attemptNumber
                : limits.transportBackoffMs * 2 ** (transportFailures - 1),
              combinedSignal,
            )
          } catch {
            throw abortReasonError(deadline.signal, options.signal)
          }
          continue
        }
        throw classified
      } finally {
        if (attemptTimer) clearTimeout(attemptTimer)
      }

      const usage = normalizeProviderUsage(rawResponse.usage)
      usages.push(usage)

      if (combinedSignal.aborted) {
        const abortError = abortReasonError(deadline.signal, options.signal)
        await recordAttemptOutcome(options.hooks, {
          operationId: options.operationId,
          attempt,
          modelId: options.modelId,
          status: abortError.reason === 'timeout' ? 'timed_out' : 'cancelled',
          usage,
          errorCode: abortError.reason,
        })
        throw abortError
      }

      const parsed = options.outputSchema.safeParse(rawResponse.output)
      let validationErrors: string[] | null = parsed.success
        ? null
        : toValidationErrors(parsed.error.issues)
      if (!parsed.success) {
        // Safe diagnostics: issue paths/messages only, never generated content.
        log.debug(
          {
            operationId: options.operationId,
            operationType: options.operationType,
            issues: validationErrors,
          },
          'Structured output failed schema validation',
        )
      }
      let value: unknown = null
      if (parsed.success) {
        if (options.validate) {
          const domainResult = options.validate(parsed.data)
          if (domainResult.ok) {
            value = domainResult.value
          } else {
            validationErrors = domainResult.errors.slice(0, 12)
            log.debug(
              {
                operationId: options.operationId,
                operationType: options.operationType,
                issues: validationErrors,
              },
              'Structured output failed domain validation',
            )
          }
        } else {
          value = parsed.data
        }
      }

      if (value === null) {
        await recordAttemptOutcome(options.hooks, {
          operationId: options.operationId,
          attempt,
          modelId: options.modelId,
          status: 'invalid_output',
          usage,
          errorCode: 'invalid-output',
        })
        if (attemptNumber < limits.maxAttempts) {
          repairFeedback = (validationErrors ?? ['Output did not match the required schema.']).join(
            '\n',
          )
          try {
            await waitWithAbort(limits.backoffBaseMs * attemptNumber, combinedSignal)
          } catch {
            throw abortReasonError(deadline.signal, options.signal)
          }
          continue
        }
        throw new AiOperationError(
          'invalid-output',
          'The AI model returned an invalid structured response.',
          { retryable: false },
        )
      }

      if (await isCancellationRequested(options.hooks, options.operationId)) {
        await recordAttemptOutcome(options.hooks, {
          operationId: options.operationId,
          attempt,
          modelId: options.modelId,
          status: 'cancelled',
          usage,
          errorCode: 'cancelled',
        })
        throw new AiOperationError('cancelled', 'The AI request was cancelled.', {
          retryable: false,
        })
      }

      await recordAttemptOutcome(options.hooks, {
        operationId: options.operationId,
        attempt,
        modelId: options.modelId,
        status: 'succeeded',
        usage,
        errorCode: null,
      })
      return {
        value,
        operationId: options.operationId,
        modelId: options.modelId,
        attempts,
        usage: usages,
        durationMs: Math.max(0, Date.now() - startedAt),
      }
    }

    throw new AiOperationError('provider', 'The AI request failed. Please try again.', {
      retryable: false,
    })
  } finally {
    clearTimeout(timer)
  }
}

export interface ExecuteStructuredStreamOptions<T> {
  operationId: string
  operationType: AiOperationType
  model: LanguageModel | null
  modelId: string
  system: string
  prompt: string
  outputSchema: z.ZodType<T>
  validate?: (value: T) => DomainValidationResult<T>
  onPartial: (partial: unknown) => void | Promise<void>
  signal?: AbortSignal
  hooks?: ExecutionHooks
  generate?: StructuredStreamGenerator
  limits?: Partial<AiExecutionLimits>
}

export interface StreamingExecutionResult<T> {
  value: T
  usage: NormalizedUsage
  durationMs: number
}

/**
 * Reusable real streaming boundary for structured output. Incremental partial
 * output is delivered through `onPartial`; only the complete validated object
 * resolves successfully. Partial output is never treated as a completed result.
 */
export async function executeStructuredStream<T>(
  options: ExecuteStructuredStreamOptions<T>,
): Promise<StreamingExecutionResult<T>> {
  const limits = resolveExecutionLimits(options.operationType, options.limits)
  const generator = options.generate ?? defaultStructuredStreamGenerator
  const startedAt = Date.now()
  const deadline = new AbortController()
  const timer = setTimeout(() => {
    deadline.abort(new AiOperationError('timeout', 'The AI request timed out. Please try again.'))
  }, limits.timeoutMs)
  const combinedSignal = createCombinedSignal(deadline, options.signal)
  let attempt: AttemptDescriptor | null = null

  try {
    attempt = await beginAttemptTracked(options.hooks, options.operationId, options.modelId, 1)
    if (combinedSignal.aborted) {
      throw abortReasonError(deadline.signal, options.signal)
    }
    const run = observeStreamRun(
      generator({
        model: options.model,
        system: options.system,
        prompt: options.prompt,
        outputSchema: options.outputSchema,
        maxOutputTokens: limits.maxOutputTokens,
        abortSignal: combinedSignal,
      }),
    )

    for await (const partial of run.partials) {
      if (combinedSignal.aborted) {
        throw abortReasonError(deadline.signal, options.signal)
      }
      await options.onPartial(partial)
    }

    const completed = await raceWithSignal(run.completed, combinedSignal)
    const usage = normalizeProviderUsage(completed.usage)
    if (combinedSignal.aborted) {
      const abortError = abortReasonError(deadline.signal, options.signal)
      await recordAttemptOutcome(options.hooks, {
        operationId: options.operationId,
        attempt,
        modelId: options.modelId,
        status: abortError.reason === 'timeout' ? 'timed_out' : 'cancelled',
        usage,
        errorCode: abortError.reason,
      })
      throw abortError
    }

    const parsed = options.outputSchema.safeParse(completed.output)
    if (!parsed.success) {
      await recordAttemptOutcome(options.hooks, {
        operationId: options.operationId,
        attempt,
        modelId: options.modelId,
        status: 'invalid_output',
        usage,
        errorCode: 'invalid-output',
      })
      throw new AiOperationError(
        'invalid-output',
        'The AI model returned an invalid structured response.',
        { retryable: false },
      )
    }
    const domain = options.validate
      ? options.validate(parsed.data)
      : { ok: true as const, value: parsed.data }
    if (!domain.ok) {
      await recordAttemptOutcome(options.hooks, {
        operationId: options.operationId,
        attempt,
        modelId: options.modelId,
        status: 'invalid_output',
        usage,
        errorCode: 'invalid-output',
      })
      throw new AiOperationError(
        'invalid-output',
        'The AI model returned an invalid structured response.',
        { retryable: false },
      )
    }

    if (await isCancellationRequested(options.hooks, options.operationId)) {
      await recordAttemptOutcome(options.hooks, {
        operationId: options.operationId,
        attempt,
        modelId: options.modelId,
        status: 'cancelled',
        usage,
        errorCode: 'cancelled',
      })
      throw new AiOperationError('cancelled', 'The AI request was cancelled.', {
        retryable: false,
      })
    }

    await recordAttemptOutcome(options.hooks, {
      operationId: options.operationId,
      attempt,
      modelId: options.modelId,
      status: 'succeeded',
      usage,
      errorCode: null,
    })
    return { value: domain.value, usage, durationMs: Math.max(0, Date.now() - startedAt) }
  } catch (error) {
    if (!attempt) {
      throw error
    }
    const aborted = combinedSignal.aborted
    let failure: AiOperationError
    if (aborted) {
      failure = abortReasonError(deadline.signal, options.signal)
    } else if (error instanceof AiOperationError) {
      failure = error.reason === 'cancelled' || error.reason === 'timeout' ? error : error
    } else {
      failure = classifyProviderError(error)
    }
    const usage = normalizeProviderUsage(extractUsageFromError(error), {
      interrupted: true,
    })
    await recordAttemptOutcome(options.hooks, {
      operationId: options.operationId,
      attempt,
      modelId: options.modelId,
      status:
        failure.reason === 'timeout'
          ? 'timed_out'
          : failure.reason === 'cancelled'
            ? 'cancelled'
            : failure.reason === 'invalid-output'
              ? 'invalid_output'
              : 'failed',
      usage,
      errorCode: failure.reason,
    })
    throw failure
  } finally {
    clearTimeout(timer)
  }
}

export interface ExecuteTextStreamOptions {
  operationId: string
  operationType: AiOperationType
  model: LanguageModel | null
  modelId: string
  system: string
  prompt: string
  onTextDelta: (delta: string) => void | Promise<void>
  signal?: AbortSignal
  hooks?: ExecutionHooks
  generate?: TextStreamGenerator
  limits?: Partial<AiExecutionLimits>
}

export interface TextStreamExecutionResult {
  text: string
  usage: NormalizedUsage
  durationMs: number
}

/**
 * Reusable plain-text streaming boundary (for future assistant integration).
 * The same cancellation, deadline, attempt, and usage tracking rules apply.
 */
export async function executeTextStream(
  options: ExecuteTextStreamOptions,
): Promise<TextStreamExecutionResult> {
  const limits = resolveExecutionLimits(options.operationType, options.limits)
  const generator = options.generate ?? defaultTextStreamGenerator
  const startedAt = Date.now()
  const deadline = new AbortController()
  const timer = setTimeout(() => {
    deadline.abort(new AiOperationError('timeout', 'The AI request timed out. Please try again.'))
  }, limits.timeoutMs)
  const combinedSignal = createCombinedSignal(deadline, options.signal)
  let attempt: AttemptDescriptor | null = null

  try {
    attempt = await beginAttemptTracked(options.hooks, options.operationId, options.modelId, 1)
    if (combinedSignal.aborted) {
      throw abortReasonError(deadline.signal, options.signal)
    }
    const run = observeStreamRun(
      generator({
        model: options.model,
        system: options.system,
        prompt: options.prompt,
        maxOutputTokens: limits.maxOutputTokens,
        abortSignal: combinedSignal,
      }),
    )
    for await (const delta of run.deltas) {
      if (combinedSignal.aborted) {
        throw abortReasonError(deadline.signal, options.signal)
      }
      await options.onTextDelta(delta)
    }
    const completed = await raceWithSignal(run.completed, combinedSignal)
    const usage = normalizeProviderUsage(completed.usage)
    if (combinedSignal.aborted) {
      const abortError = abortReasonError(deadline.signal, options.signal)
      await recordAttemptOutcome(options.hooks, {
        operationId: options.operationId,
        attempt,
        modelId: options.modelId,
        status: abortError.reason === 'timeout' ? 'timed_out' : 'cancelled',
        usage,
        errorCode: abortError.reason,
      })
      throw abortError
    }
    if (await isCancellationRequested(options.hooks, options.operationId)) {
      await recordAttemptOutcome(options.hooks, {
        operationId: options.operationId,
        attempt,
        modelId: options.modelId,
        status: 'cancelled',
        usage,
        errorCode: 'cancelled',
      })
      throw new AiOperationError('cancelled', 'The AI request was cancelled.', {
        retryable: false,
      })
    }
    await recordAttemptOutcome(options.hooks, {
      operationId: options.operationId,
      attempt,
      modelId: options.modelId,
      status: 'succeeded',
      usage,
      errorCode: null,
    })
    return { text: completed.text, usage, durationMs: Math.max(0, Date.now() - startedAt) }
  } catch (error) {
    if (!attempt) {
      throw error
    }
    const aborted = combinedSignal.aborted
    const failure = aborted
      ? abortReasonError(deadline.signal, options.signal)
      : error instanceof AiOperationError
        ? error
        : classifyProviderError(error)
    const usage = normalizeProviderUsage(extractUsageFromError(error), { interrupted: true })
    await recordAttemptOutcome(options.hooks, {
      operationId: options.operationId,
      attempt,
      modelId: options.modelId,
      status:
        failure.reason === 'timeout'
          ? 'timed_out'
          : failure.reason === 'cancelled'
            ? 'cancelled'
            : 'failed',
      usage,
      errorCode: failure.reason,
    })
    throw failure
  } finally {
    clearTimeout(timer)
  }
}
