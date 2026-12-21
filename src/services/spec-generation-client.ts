import type { AiOperationPublicRecord } from '@/schemas/ai'
import { startSpecGenerationFn } from './ai-functions'
import {
  PrdGenerationError,
  type GenerateInitialPrdRequest,
  type PrdGenerationResult,
  type PrdGenerationService,
} from './prd-generation'
import { DurableGenerationAbortedError, waitForDurableOperation } from './workspace-generation'

function specGenerationError(operation: AiOperationPublicRecord): PrdGenerationError {
  const code = operation.errorCode
  if (code === 'cancelled') {
    return new PrdGenerationError('cancelled', 'Spec generation cancelled.')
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
 * polls its persisted state, and returns a durable handle for canonical
 * acceptance. No document is fabricated on the client.
 */
export function createServerSpecGenerationService(): PrdGenerationService {
  return {
    async generateInitialPrd(request: GenerateInitialPrdRequest): Promise<PrdGenerationResult> {
      if (request.project.revision === undefined) {
        throw new PrdGenerationError(
          'failed',
          'The project revision is required before generating the Spec.',
        )
      }
      const operationId = globalThis.crypto.randomUUID()
      const started = await startSpecGenerationFn({
        data: {
          projectId: request.project.id,
          operationId,
          expectedProjectRevision: request.project.revision,
          expectedHierarchyRevision: request.canvasState.hierarchyRevision,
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
