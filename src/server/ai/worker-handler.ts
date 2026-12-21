import '@tanstack/react-start/server-only'
import {
  DurableTechStackRecommendationExecutableInputSchema,
  FeatureGenerationExecutableInputSchema,
  type AiOperationResultPayload,
} from '@/schemas/ai'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import { computeDiscoveryRevision, type TechStackBaseline } from '@/schemas/tech-stack'
import { createServerLogger } from '@/server/logger'
import { assertAiOperationAccess } from './access-policy'
import { createOperationCancellationMonitor } from './cancellation'
import {
  computePersistedStackRevision,
  requireCanonicalConfirmedDiscovery,
  resolveAuthorizedAiProject,
  type AuthorizedAiProjectContext,
} from './context'
import {
  AiOperationError,
  classifyProviderError,
  safeFailureMessage,
  summarizeAiError,
} from './errors'
import { stableJson } from '@/lib/stable-json'
import { executeFeatureGeneration, resolveFeatureGenerationSource } from './feature-generation'
import type { ExecutionHooks } from './execution'
import { AI_OPERATION_QUEUE, AiOperationQueuePayloadSchema } from './worker-protocol'
import {
  claimQueuedOperation,
  createPersistentExecutionHooks,
  finalizeOperationFailure,
  finalizeOperationSuccess,
  getOperationById,
  isOperationCancellationRequested,
  type AiOperationRow,
} from './operations-store'
import { resolveAiRuntime, type AiExecutionOverrides, type ResolvedAiRuntime } from './runtime'
import { executeTechStackRecommendationCore } from './tech-stack-operations'

const log = createServerLogger({ name: 'ai-worker' })

export interface DurableJobRunOptions {
  overrides?: AiExecutionOverrides
}

export type DurableOperationJobOutcome =
  | { status: 'completed'; operationId: string; durationMs: number }
  | {
      status: 'skipped'
      operationId: string | null
      reason: 'invalid-payload' | 'missing' | 'not-queued' | 'unsupported-type'
    }
  | { status: 'failed'; operationId: string; reason: string; durationMs: number }

interface PreparedDurableTechStackExecution {
  operation: AiOperationRow
  projectId: string
  context: AuthorizedAiProjectContext
  confirmedDiscovery: ConfirmedDiscoveryContext
  runtime: ResolvedAiRuntime
}

/**
 * Validates persisted operation state, account/project eligibility, canonical
 * context, executable input, and source revisions before claiming execution.
 */
async function prepareDurableTechStackExecution(input: {
  operation: AiOperationRow
  overrides?: AiExecutionOverrides
}): Promise<PreparedDurableTechStackExecution> {
  const operation = input.operation
  if (!operation.projectId) {
    throw new AiOperationError('invalid', 'The durable operation is missing its project.', {
      retryable: false,
    })
  }
  const parsedInput = DurableTechStackRecommendationExecutableInputSchema.safeParse(
    operation.executableInput,
  )
  if (!parsedInput.success) {
    throw new AiOperationError('invalid', 'The durable operation input is invalid.', {
      retryable: false,
    })
  }
  if (parsedInput.data.projectId !== operation.projectId) {
    throw new AiOperationError('invalid', 'The durable operation project is invalid.', {
      retryable: false,
    })
  }

  await assertAiOperationAccess(
    {
      accountId: operation.accountId,
      operationType: operation.operationType,
      projectId: operation.projectId,
    },
    { checkCapacity: false },
  )
  const context = await resolveAuthorizedAiProject(operation.accountId, operation.projectId)
  const confirmedDiscovery = requireCanonicalConfirmedDiscovery(context)
  const discoveryRevision = computeDiscoveryRevision(confirmedDiscovery)
  const stackRevision = computePersistedStackRevision(context.techStackDraft)
  if (
    parsedInput.data.expectedDiscoveryRevision !== discoveryRevision ||
    parsedInput.data.expectedStackWriteRevision !== context.row.techStackWriteRevision ||
    parsedInput.data.expectedProjectRevision !== context.row.revision ||
    parsedInput.data.expectedStackRevision !== stackRevision
  ) {
    throw new AiOperationError(
      'stale',
      'Project context changed before the queued AI operation executed.',
      { retryable: false },
    )
  }

  const runtime = resolveAiRuntime(input.overrides)
  if (runtime.modelId !== operation.modelId) {
    throw new AiOperationError(
      'configuration',
      'The configured AI model does not match the queued operation.',
      { retryable: false },
    )
  }
  return {
    operation,
    projectId: operation.projectId,
    context,
    confirmedDiscovery,
    runtime,
  }
}

function executePreparedTechStackRecommendation(input: {
  prepared: PreparedDurableTechStackExecution
  overrides?: AiExecutionOverrides
  hooks: ExecutionHooks
  signal: AbortSignal
}): Promise<TechStackBaseline> {
  const { prepared } = input
  return executeTechStackRecommendationCore({
    operationId: prepared.operation.id,
    accountId: prepared.operation.accountId,
    projectId: prepared.projectId,
    context: prepared.context,
    confirmedDiscovery: prepared.confirmedDiscovery,
    runtime: prepared.runtime,
    overrides: input.overrides,
    hooks: input.hooks,
    signal: input.signal,
  })
}

async function prepareFeatureGeneration(operation: AiOperationRow) {
  const input = FeatureGenerationExecutableInputSchema.safeParse(operation.executableInput)
  if (!input.success || input.data.projectId !== operation.projectId) {
    throw new AiOperationError('invalid', 'The Feature Generation executable input is invalid.', {
      retryable: false,
    })
  }
  await assertAiOperationAccess(
    {
      accountId: operation.accountId,
      operationType: operation.operationType,
      projectId: input.data.projectId,
    },
    { checkCapacity: false },
  )
  const context = await resolveAuthorizedAiProject(operation.accountId, input.data.projectId)
  if (stableJson(resolveFeatureGenerationSource(context).revisions) !== stableJson(input.data)) {
    throw new AiOperationError('stale', 'Feature Generation sources changed.', { retryable: false })
  }
  return context
}

type PreparedExecution = (
  hooks: ExecutionHooks,
  signal: AbortSignal,
) => Promise<AiOperationResultPayload>

async function prepareExecution(
  operation: AiOperationRow,
  overrides?: AiExecutionOverrides,
): Promise<PreparedExecution> {
  if (operation.operationType === 'tech-stack.generate-features') {
    const context = await prepareFeatureGeneration(operation)
    const runtime = resolveAiRuntime(overrides)
    if (runtime.modelId !== operation.modelId || runtime.provider !== operation.provider) {
      throw new AiOperationError(
        'configuration',
        'The configured AI model does not match the queued operation.',
        { retryable: false },
      )
    }
    return async (hooks, signal) => {
      const result = await executeFeatureGeneration({
        operationId: operation.id,
        context,
        runtime,
        overrides,
        hooks,
        signal,
      })
      await prepareFeatureGeneration(operation)
      return { operationType: 'tech-stack.generate-features', result }
    }
  }
  const prepared = await prepareDurableTechStackExecution({ operation, overrides })
  return async (hooks, signal) => ({
    operationType: 'tech-stack.recommend-stack',
    result: await executePreparedTechStackRecommendation({ prepared, overrides, hooks, signal }),
  })
}

type FailedDurableJobOutcome = Extract<DurableOperationJobOutcome, { status: 'failed' }>

async function failDurableOperation(
  operationId: string,
  error: unknown,
): Promise<FailedDurableJobOutcome> {
  const normalized = classifyProviderError(error)
  const reason = normalized.reason
  try {
    await finalizeOperationFailure(operationId, {
      code: reason,
      message: safeFailureMessage(reason),
    })
  } catch (finalizeError) {
    log.error(
      { operationId, error: summarizeAiError(finalizeError) },
      'Failed to finalize durable AI operation failure',
    )
    return { status: 'failed', operationId, reason: 'unavailable', durationMs: 0 }
  }
  return { status: 'failed', operationId, reason, durationMs: 0 }
}

/**
 * Executes one durable AI operation job:
 * load -> validate executable state/eligibility/context/revisions -> atomically
 * claim -> deliver cancellation -> execute shared structured boundary ->
 * persist result/usage -> finalize terminal state. Duplicate delivery and
 * pre-cancelled operations are skipped without re-running the provider call.
 */
export async function runDurableAiOperationJob(
  rawPayload: unknown,
  options: DurableJobRunOptions = {},
): Promise<DurableOperationJobOutcome> {
  const parsedPayload = AiOperationQueuePayloadSchema.safeParse(rawPayload)
  if (!parsedPayload.success) {
    log.warn({ reason: 'invalid-payload' }, 'Rejected invalid AI operation job payload')
    return { status: 'skipped', operationId: null, reason: 'invalid-payload' }
  }
  const operationId = parsedPayload.data.operationId

  const operation = await getOperationById(operationId)
  if (!operation) {
    log.warn({ operationId }, 'AI operation job references a missing operation')
    return { status: 'skipped', operationId, reason: 'missing' }
  }
  if (operation.executionMode !== 'worker') {
    log.warn({ operationId }, 'AI operation job references a non-worker operation')
    return { status: 'skipped', operationId, reason: 'unsupported-type' }
  }
  if (
    operation.operationType !== 'tech-stack.recommend-stack' &&
    operation.operationType !== 'tech-stack.generate-features'
  ) {
    await finalizeOperationFailure(operationId, {
      code: 'unavailable',
      message: safeFailureMessage('unavailable'),
    }).catch(() => null)
    return { status: 'skipped', operationId, reason: 'unsupported-type' }
  }
  if (operation.status !== 'queued') {
    log.info(
      { operationId, status: operation.status },
      'Skipped AI operation job because the operation is not queued',
    )
    return { status: 'skipped', operationId, reason: 'not-queued' }
  }

  let execute: PreparedExecution
  try {
    execute = await prepareExecution(operation, options.overrides)
  } catch (error) {
    log.warn(
      { operationId, error: summarizeAiError(error) },
      'Durable AI operation failed pre-claim validation',
    )
    return failDurableOperation(operationId, error)
  }

  const claimed = await claimQueuedOperation(operationId)
  if (!claimed) {
    log.info(
      { operationId },
      'Skipped AI operation job because the operation was claimed or cancelled',
    )
    return { status: 'skipped', operationId, reason: 'not-queued' }
  }

  const startedAt = Date.now()
  const monitor = createOperationCancellationMonitor(operationId, {
    onError: (error) => {
      log.warn(
        { operationId, error: summarizeAiError(error) },
        'AI operation cancellation poll failed',
      )
    },
  })
  const hooks = createPersistentExecutionHooks()
  try {
    const result = await execute(hooks, monitor.signal)

    if (await isOperationCancellationRequested(operationId)) {
      await finalizeOperationFailure(operationId, {
        code: 'cancelled',
        message: safeFailureMessage('cancelled'),
      })
      return {
        status: 'failed',
        operationId,
        reason: 'cancelled',
        durationMs: Math.max(0, Date.now() - startedAt),
      }
    }

    const finalized = await finalizeOperationSuccess(operationId, result)
    const durationMs = Math.max(0, Date.now() - startedAt)
    if (finalized) {
      log.info(
        {
          operationId,
          operationType: claimed.operationType,
          modelId: claimed.modelId,
          attemptCount: finalized.attemptCount,
          durationMs,
          status: 'succeeded',
        },
        'Durable AI operation completed',
      )
      return { status: 'completed', operationId, durationMs }
    }

    const current = await getOperationById(operationId)
    if (current?.status === 'cancelled' || current?.status === 'cancellation_requested') {
      await finalizeOperationFailure(operationId, {
        code: 'cancelled',
        message: safeFailureMessage('cancelled'),
      })
      return { status: 'failed', operationId, reason: 'cancelled', durationMs }
    }
    if (current?.status === 'succeeded') {
      return { status: 'completed', operationId, durationMs }
    }
    log.warn(
      { operationId, status: current?.status ?? 'missing' },
      'Durable AI operation could not finalize success',
    )
    return { status: 'failed', operationId, reason: 'conflict', durationMs }
  } catch (error) {
    const durationMs = Math.max(0, Date.now() - startedAt)
    const outcome = await failDurableOperation(operationId, error)
    log.warn(
      {
        operationId,
        operationType: claimed.operationType,
        modelId: claimed.modelId,
        durationMs,
        status: 'failed',
        error: summarizeAiError(error),
      },
      'Durable AI operation failed',
    )
    return { ...outcome, durationMs }
  } finally {
    monitor.stop()
  }
}

export { AI_OPERATION_QUEUE }
