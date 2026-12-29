import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import type { AiOperationFailure } from '@/schemas/ai'
import type {
  CompatibilityResult,
  FeatureGenerationHandoff,
  StackSelectionItem,
  TechStackBaseline,
} from '@/schemas/tech-stack'
import {
  getAiOperationStatusFn,
  recommendTechStackAiFn,
  retryTechStackCategoryAiFn,
  startFeatureGenerationFn,
} from '@/services/ai-functions'
import {
  TechStackOperationError,
  type CheckCompatibilityRequest,
  type GenerateFeaturesRequest,
  type RecommendStackRequest,
  type RetryCategoryRecommendationRequest,
  type TechStackService,
} from '@/services/tech-stack'

type TechStackOk<T> = { ok: true; operationId: string; result: T }

function toTechStackError(failure: AiOperationFailure): TechStackOperationError {
  if (failure.reason === 'cancelled') {
    return new TechStackOperationError('cancelled', 'Operation cancelled.')
  }
  if (failure.reason === 'network') {
    return new TechStackOperationError('network-interrupted', failure.message)
  }
  // No authoritative commercial usage limit exists in P06; never fabricate
  // insufficient-usage from operational safeguards.
  return new TechStackOperationError('failed', failure.message)
}

async function invokeOperation<T>(
  fallbackMessage: string,
  signal: AbortSignal | undefined,
  call: () => Promise<TechStackOk<T> | AiOperationFailure>,
): Promise<T> {
  try {
    const outcome = await call()
    if (!outcome.ok) {
      throw toTechStackError(outcome)
    }
    return outcome.result
  } catch (error) {
    if (error instanceof TechStackOperationError) throw error
    if (signal?.aborted) {
      throw new TechStackOperationError('cancelled', 'Operation cancelled.')
    }
    if (error instanceof TypeError) {
      throw new TechStackOperationError(
        'network-interrupted',
        "Connection lost. Try again when you're back online.",
      )
    }
    throw new TechStackOperationError('failed', fallbackMessage)
  }
}

/**
 * Runtime Tech Stack service:
 * - real authenticated AI recommendation and category retry
 * - deterministic local compatibility evaluation
 * - durable Feature Generation via the AI worker
 */
export const serverTechStackService: TechStackService = {
  recommendStack(request: RecommendStackRequest): Promise<TechStackBaseline> {
    return invokeOperation("Couldn't recommend a tech stack.", request.signal, () =>
      recommendTechStackAiFn({
        data: {
          projectId: request.projectId,
          projectName: request.projectName,
          confirmedDiscovery: request.confirmedDiscovery,
          ...(request.architectureMode ? { architectureMode: request.architectureMode } : {}),
        },
        ...(request.signal ? { signal: request.signal } : {}),
      }),
    )
  },

  retryCategoryRecommendation(
    request: RetryCategoryRecommendationRequest,
  ): Promise<StackSelectionItem> {
    return invokeOperation("Couldn't retry that category recommendation.", request.signal, () =>
      retryTechStackCategoryAiFn({
        data: {
          projectId: request.projectId,
          projectName: request.projectName,
          confirmedDiscovery: request.confirmedDiscovery,
          categoryId: request.categoryId,
          ...(request.architectureMode ? { architectureMode: request.architectureMode } : {}),
        },
        ...(request.signal ? { signal: request.signal } : {}),
      }),
    )
  },

  async checkCompatibility(request: CheckCompatibilityRequest): Promise<CompatibilityResult> {
    if (request.signal?.aborted) {
      throw new TechStackOperationError('cancelled', 'Compatibility check cancelled.')
    }
    return evaluateStackCompatibility(request.draft)
  },

  async generateFeatures(request: GenerateFeaturesRequest): Promise<FeatureGenerationHandoff> {
    return invokeOperation("Couldn't generate features.", request.signal, async () => {
      const { projectId, expectedStackWriteRevision, signal } = request
      signal?.throwIfAborted()
      const start = await startFeatureGenerationFn({
        data: { projectId, operationId: request.operationId, expectedStackWriteRevision },
      })
      if (!start.ok) return start
      const { operationId } = start

      const stopAt = Date.now() + 5 * 60_000
      while (Date.now() < stopAt) {
        signal?.throwIfAborted()
        const status = await getAiOperationStatusFn({
          data: { operationId },
          ...(signal ? { signal } : {}),
        })
        signal?.throwIfAborted()
        if (!status.ok) return status
        const operation = status.operation
        if (
          operation.status === 'queued' ||
          operation.status === 'running' ||
          operation.status === 'cancellation_requested'
        ) {
          request.onStatus?.(operation.status, operationId)
          await new Promise<void>((resolve) => setTimeout(resolve, 1000))
          continue
        }
        if (
          operation.status === 'succeeded' &&
          operation.result?.operationType === 'tech-stack.generate-features'
        ) {
          return { ok: true, operationId, result: operation.result.result }
        }
        if (
          operation.status === 'failed' &&
          operation.errorCode === 'unavailable' &&
          operation.attemptCount === 0
        ) {
          return {
            ok: false,
            reason: 'unavailable',
            message: 'The scope worker could not start this job. Check the worker and try again.',
          }
        }
        return {
          ok: false,
          reason: operation.errorCode ?? 'unavailable',
          message: operation.errorMessage ?? "Couldn't generate features.",
        }
      }
      return {
        ok: false,
        reason: 'timeout',
        message: 'Feature Generation is still pending. Check that the worker is running.',
      }
    })
  },
}
