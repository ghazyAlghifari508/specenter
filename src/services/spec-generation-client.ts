import type { AiOperationPublicRecord } from '@/schemas/ai'
import { startSpecGenerationFn } from './ai-functions'
import {
  PrdGenerationError,
  type GenerateInitialPrdRequest,
  type PrdGenerationResult,
  type PrdGenerationService,
} from './prd-generation'
import { DurableGenerationAbortedError, waitForDurableOperation } from './workspace-generation'

const DRIFT_LABELS: Record<string, string> = {
  'hierarchyRevision': 'Features Map',
  'canvas.hierarchyRevision': 'Features Map',
  'canvas.hierarchy': 'Features Map',
  'canvas.projectId': 'Features Map',
  'canvas.discoveryRevision': 'Features Map',
  'canvas.stackRevision': 'Features Map',
  'wireframeRevision': 'Wireframe',
  'wireframe.sourceRevision': 'Wireframe',
  'discoveryRevision': 'Discovery',
  'handoff.discoveryRevision': 'Discovery',
  'handoff.discovery.projectId': 'Discovery',
  'stackRevision': 'Tech Stack',
  'handoff.stackRevision': 'Tech Stack',
  'techStack.discoveryRevision': 'Tech Stack',
  'handoff.categories': 'Tech Stack',
  'handoff.selections': 'Tech Stack',
  'handoff.customTechnologies': 'Tech Stack',
  'handoffFingerprint': 'Scope',
  'handoff.projectId': 'Scope',
  'projectId': 'Project',
  'prdWriteRevision': 'Spec document',
  'result.discoveryRevision': 'Discovery',
  'result.stackRevision': 'Tech Stack',
  'result.hierarchyRevision': 'Features Map',
}

/** Human-readable names for the safe drift fields stored with a failure. */
export function describeSpecDrift(detail: string | null | undefined): string[] {
  if (!detail) return []
  const labels: string[] = []
  for (const field of detail.split(',')) {
    const label = DRIFT_LABELS[field.trim()]
    if (label && !labels.includes(label)) labels.push(label)
  }
  return labels
}

function specGenerationError(operation: AiOperationPublicRecord): PrdGenerationError {
  const code = operation.errorCode
  if (code === 'cancelled') {
    return new PrdGenerationError('cancelled', 'Spec generation cancelled.')
  }
  if (code === 'stale' || code === 'conflict') {
    const labels = describeSpecDrift(operation.errorDetail)
    return new PrdGenerationError(
      'source-changed',
      labels.length > 0
        ? `The ${labels.join(' and ')} changed after generation started. Review Scope and try again.`
        : 'The project scope changed after generation started. Review Scope and try again.',
    )
  }
  if (code === 'network' || code === 'timeout' || code === 'provider' || code === 'rate-limited') {
    return new PrdGenerationError(
      'network-interrupted',
      operation.errorMessage ??
        'Connection interrupted while generating your Spec. Your saved planning context remains intact.',
    )
  }
  return new PrdGenerationError(
    'failed',
    operation.errorMessage ?? "Couldn't generate your Spec. Please try again.",
  )
}

/**
 * Production Spec generation adapter: registers a durable server operation,
 * polls its persisted state (including bounded provisional progress), and
 * returns a durable handle for canonical acceptance. No document is fabricated
 * on the client.
 */
export function createServerSpecGenerationService(): PrdGenerationService {
  return {
    async generateInitialPrd(request: GenerateInitialPrdRequest): Promise<PrdGenerationResult> {
      const started = await startSpecGenerationFn({
        data: {
          projectId: request.project.id,
          ...(request.project.prdWriteRevision !== undefined
            ? { expectedPrdWriteRevision: request.project.prdWriteRevision }
            : {}),
          ...(request.instruction ? { instruction: request.instruction.slice(0, 2_000) } : {}),
        },
      })
      if (!started.ok) {
        throw new PrdGenerationError(
          started.reason === 'cancelled' ? 'cancelled' : 'failed',
          started.message,
        )
      }
      let state
      try {
        state = await waitForDurableOperation({
          operationId: started.operationId,
          signal: request.signal,
          onPending: (operation) => {
            if (operation.progress) request.onProvisional?.(operation.progress)
          },
        })
      } catch (error) {
        if (error instanceof DurableGenerationAbortedError) {
          throw new PrdGenerationError('cancelled', 'Spec generation cancelled.')
        }
        throw error instanceof PrdGenerationError
          ? error
          : new PrdGenerationError(
              'network-interrupted',
              error instanceof Error
                ? error.message
                : 'Connection interrupted while generating your Spec.',
            )
      }
      if (state.kind === 'failed') {
        throw specGenerationError(state.operation)
      }
      if (state.operation.progress) request.onProvisional?.(state.operation.progress)
      return {
        mode: 'durable',
        operationId: started.operationId,
        projectId: request.project.id,
        target: 'prd',
      }
    },
  }
}

export const serverSpecGenerationService: PrdGenerationService = createServerSpecGenerationService()
