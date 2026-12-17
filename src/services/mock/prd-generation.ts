import type { InitialPrdHandoff } from '@/features/feature-canvas/domain/hierarchy-schema'
import { buildAdaptivePrd } from '@/features/prd/domain/generation/build-prd'
import {
  type GenerateInitialPrdRequest,
  PrdGenerationError,
  type PrdGenerationService,
} from '@/services/prd-generation'

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new PrdGenerationError('cancelled', 'Spec generation cancelled.'))
      : Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new PrdGenerationError('cancelled', 'Spec generation cancelled.'))
      return
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    function onAbort() {
      clearTimeout(timer)
      reject(new PrdGenerationError('cancelled', 'Spec generation cancelled.'))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Mock initial PRD generation.
 *
 * The service owns only the simulated transport behavior; the document itself is
 * produced by the adaptive generation pipeline from the resolved project
 * context (`src/features/prd/domain/generation`), so a future real AI provider
 * can replace the content builders without changing this contract.
 */
export function createMockPrdGenerationService(): PrdGenerationService {
  return {
    async generateInitialPrd(request: GenerateInitialPrdRequest): Promise<InitialPrdHandoff> {
      const delayMs = request.delayMs ?? 900

      if (request.simulateOutcome && request.simulateOutcome !== 'ready') {
        await waitWithAbort(delayMs, request.signal)
        if (request.signal?.aborted) {
          throw new PrdGenerationError('cancelled', 'Spec generation cancelled.')
        }
        if (request.simulateOutcome === 'failed') {
          throw new PrdGenerationError(
            'failed',
            "Couldn't generate your Spec. Review your feature structure and try again.",
          )
        }
        if (request.simulateOutcome === 'network-interrupted') {
          throw new PrdGenerationError(
            'network-interrupted',
            'Connection interrupted while generating your Spec. Your hierarchy changes remain saved.',
          )
        }
        const isFreePlan = (request.planTier ?? 'free').toLowerCase() === 'free'
        throw new PrdGenerationError(
          'insufficient-usage',
          isFreePlan
            ? 'Not enough AI usage remaining on your Free plan to generate the initial Spec.'
            : 'Usage limit reached for this billing window. Retry later or check your workspace usage status.',
          isFreePlan,
        )
      }

      const built = buildAdaptivePrd({
        project: request.project,
        canvasState: request.canvasState,
        operationId: `prd_op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      })

      if (built.validation.blockingIssues.length > 0) {
        await waitWithAbort(delayMs, request.signal)
        throw new PrdGenerationError(
          'failed',
          "Couldn't generate a consistent Spec from the confirmed planning context. Review your feature structure and try again.",
        )
      }

      const sections = built.handoff.sections
      if (delayMs > 0 && request.onProgress && sections.length > 0) {
        await waitWithAbort(delayMs * 0.45, request.signal)
        if (request.signal?.aborted) {
          throw new PrdGenerationError('cancelled', 'Spec generation cancelled.')
        }
        const partialCount = Math.max(1, Math.ceil(sections.length * 0.5))
        request.onProgress({
          ...built.handoff,
          sections: sections.slice(0, partialCount),
        })
        await waitWithAbort(delayMs * 0.55, request.signal)
      } else {
        await waitWithAbort(delayMs, request.signal)
      }

      if (request.signal?.aborted) {
        throw new PrdGenerationError('cancelled', 'Spec generation cancelled.')
      }

      return built.handoff
    },
  }
}

export const mockPrdGenerationService: PrdGenerationService = createMockPrdGenerationService()
