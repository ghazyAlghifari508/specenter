import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import { validateFeatureDecomposition } from '@/features/tech-stack/content/feature-decomposition'
import {
  buildFeatureSeedNodes,
  buildRecommendedBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { CORE_CATEGORY_DEFINITIONS } from '@/features/tech-stack/content/technology-catalog'
import type {
  CompatibilityResult,
  FeatureGenerationHandoff,
  StackSelectionItem,
  TechStackBaseline,
} from '@/schemas/tech-stack'
import {
  TechStackOperationError,
  type CheckCompatibilityRequest,
  type FeatureGenerationOutcome,
  type GenerateFeaturesRequest,
  type RecommendStackRequest,
  type RetryCategoryRecommendationRequest,
  type TechStackRecommendOutcome,
  type TechStackService,
} from '@/services/tech-stack'

const DEFAULT_DELAY_MS = 180

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new TechStackOperationError('cancelled', 'Operation cancelled.'))
  }
  if (ms <= 0) {
    return Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup()
      resolve()
    }, ms)

    const onAbort = () => {
      clearTimeout(timer)
      cleanup()
      reject(new TechStackOperationError('cancelled', 'Operation cancelled.'))
    }

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort)
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Explicitly deferred prototype Feature Generation path (P07 owns real AI
 * Feature Generation). Shared with the runtime Tech Stack adapter so the
 * handoff contract stays identical without artificial delay or outcomes.
 */
export async function buildPrototypeFeatureHandoff(
  request: Pick<
    GenerateFeaturesRequest,
    'operationId' | 'projectId' | 'projectName' | 'confirmedDiscovery' | 'draft' | 'platform'
  >,
): Promise<FeatureGenerationHandoff> {
  const seedNodes = buildFeatureSeedNodes({
    projectName: request.projectName,
    confirmedDiscovery: request.confirmedDiscovery,
    ...(request.platform ? { platform: request.platform } : {}),
  })
  // R38.40: a newly generated hierarchy is only handed off once every
  // product feature has meaningful canonical subfeatures.
  if (validateFeatureDecomposition(seedNodes).length > 0) {
    throw new TechStackOperationError(
      'failed',
      "Couldn't generate a complete feature hierarchy. Try again.",
    )
  }

  return {
    operationId: request.operationId,
    projectId: request.projectId,
    projectName: request.projectName,
    discoveryRevision: request.draft.discoveryRevision,
    stackRevision: request.draft.stackRevision,
    ...(request.draft.architectureMode ? { architectureMode: request.draft.architectureMode } : {}),
    status: 'ready',
    confirmedDiscovery: request.confirmedDiscovery,
    categories: request.draft.categories.map((cat) => ({ ...cat })),
    selections: request.draft.selections.map((sel) => ({ ...sel })),
    customTechnologies: { ...request.draft.customTechnologies },
    seedNodes,
    generatedAt: new Date().toISOString(),
  }
}

export function createMockTechStackService(options?: {
  defaultDelayMs?: number
  defaultRecommendOutcome?: TechStackRecommendOutcome
  defaultGenerateOutcome?: FeatureGenerationOutcome
  checkCompatibilityDelayMs?: number
}): TechStackService {
  const defaultDelayMs = options?.defaultDelayMs ?? DEFAULT_DELAY_MS
  const defaultRecommendOutcome = options?.defaultRecommendOutcome ?? 'complete'
  const defaultGenerateOutcome = options?.defaultGenerateOutcome ?? 'ready'
  const checkCompatibilityDelayMs = options?.checkCompatibilityDelayMs ?? 0

  return {
    async recommendStack(request: RecommendStackRequest): Promise<TechStackBaseline> {
      await waitWithSignal(request.delayMs ?? defaultDelayMs, request.signal)

      if (request.signal?.aborted) {
        throw new TechStackOperationError('cancelled', 'Recommendation cancelled.')
      }

      const outcome = request.outcome ?? defaultRecommendOutcome
      if (outcome === 'failed') {
        throw new TechStackOperationError('failed', "Couldn't recommend a tech stack.")
      }
      if (outcome === 'network-interrupted') {
        throw new TechStackOperationError(
          'network-interrupted',
          "Connection lost. Try again when you're back online.",
        )
      }
      if (outcome === 'insufficient-usage') {
        throw new TechStackOperationError(
          'insufficient-usage',
          'Not enough AI usage to generate recommendations.',
        )
      }

      return buildRecommendedBaseline({
        projectName: request.projectName,
        confirmedDiscovery: request.confirmedDiscovery,
        ...(request.platform ? { platform: request.platform } : {}),
        ...(request.architectureMode ? { architectureMode: request.architectureMode } : {}),
        mode: outcome,
      })
    },

    async retryCategoryRecommendation(
      request: RetryCategoryRecommendationRequest,
    ): Promise<StackSelectionItem> {
      await waitWithSignal(request.delayMs ?? Math.min(defaultDelayMs, 120), request.signal)

      if (request.signal?.aborted) {
        throw new TechStackOperationError('cancelled', 'Retry cancelled.')
      }

      const complete = buildRecommendedBaseline({
        projectName: request.projectName,
        confirmedDiscovery: request.confirmedDiscovery,
        ...(request.platform ? { platform: request.platform } : {}),
        ...(request.architectureMode ? { architectureMode: request.architectureMode } : {}),
        mode: 'complete',
      })
      const match = complete.items.find((item) => item.categoryId === request.categoryId)
      if (match) {
        return match
      }

      const fallbackDef = CORE_CATEGORY_DEFINITIONS[request.categoryId]
      return {
        categoryId: request.categoryId,
        technologyId: null,
        recommendationStatus: 'manual',
        rationale: fallbackDef?.description ?? 'Select a technology manually.',
      }
    },

    async checkCompatibility(request: CheckCompatibilityRequest): Promise<CompatibilityResult> {
      const delay = request.delayMs ?? checkCompatibilityDelayMs
      if (delay > 0) {
        await waitWithSignal(delay, request.signal)
      }
      if (request.signal?.aborted) {
        throw new TechStackOperationError('cancelled', 'Compatibility check cancelled.')
      }
      return evaluateStackCompatibility(request.draft)
    },

    async generateFeatures(request: GenerateFeaturesRequest): Promise<FeatureGenerationHandoff> {
      await waitWithSignal(request.delayMs ?? defaultDelayMs, request.signal)

      if (request.signal?.aborted) {
        throw new TechStackOperationError('cancelled', 'Feature generation cancelled.')
      }

      const outcome = request.outcome ?? defaultGenerateOutcome
      if (outcome === 'failed') {
        throw new TechStackOperationError('failed', "Couldn't generate your features.")
      }
      if (outcome === 'network-interrupted') {
        throw new TechStackOperationError(
          'network-interrupted',
          "Connection lost. Try again when you're back online.",
        )
      }
      if (outcome === 'insufficient-usage') {
        throw new TechStackOperationError(
          'insufficient-usage',
          'Not enough AI usage to generate features.',
        )
      }

      return buildPrototypeFeatureHandoff(request)
    },
  }
}

export const mockTechStackService: TechStackService = createMockTechStackService()
