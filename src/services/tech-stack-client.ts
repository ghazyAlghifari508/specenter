import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import type { AiOperationFailure } from '@/schemas/ai'
import type {
  CompatibilityResult,
  FeatureGenerationHandoff,
  StackSelectionItem,
  TechStackBaseline,
} from '@/schemas/tech-stack'
import { recommendTechStackAiFn, retryTechStackCategoryAiFn } from '@/services/ai-functions'
import { buildPrototypeFeatureHandoff } from '@/services/mock/tech-stack'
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
 * - explicitly deferred prototype Feature Generation (P07 owns real generation)
 */
export const serverTechStackService: TechStackService = {
  recommendStack(request: RecommendStackRequest): Promise<TechStackBaseline> {
    return invokeOperation("Couldn't recommend a tech stack.", request.signal, () =>
      recommendTechStackAiFn({
        data: {
          projectId: request.projectId,
          projectName: request.projectName,
          confirmedDiscovery: request.confirmedDiscovery,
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
    if (request.signal?.aborted) {
      throw new TechStackOperationError('cancelled', 'Feature generation cancelled.')
    }
    // P07 owns real Feature Generation. This deterministic prototype path is
    // explicit and does not read browser-selected outcome/delay parameters.
    return buildPrototypeFeatureHandoff(request)
  },
}
