import type { AiOperationPublicRecord } from '@/schemas/ai'
import { startDesignGenerationFn } from './ai-functions'
import {
  DesignGenerationError,
  type DesignGenerationResult,
  type DesignGenerationService,
  type GenerateDesignRequest,
} from './design-generation'
import { DurableGenerationAbortedError, waitForDurableOperation } from './workspace-generation'

function designGenerationError(operation: AiOperationPublicRecord): DesignGenerationError {
  const code = operation.errorCode
  if (code === 'cancelled') {
    return new DesignGenerationError('cancelled', 'Design generation cancelled.')
  }
  if (code === 'network' || code === 'timeout' || code === 'provider' || code === 'rate-limited') {
    return new DesignGenerationError(
      'failed',
      operation.errorMessage ??
        'Connection interrupted while generating your Design. Your saved project remains intact.',
    )
  }
  if (code === 'not-found' || code === 'archived') {
    return new DesignGenerationError(
      'missing-prerequisites',
      operation.errorMessage ?? 'The project is not available for Design generation.',
    )
  }
  return new DesignGenerationError(
    code === 'stale' ? 'stale' : 'failed',
    operation.errorMessage ?? "Couldn't generate your Design. Please try again.",
  )
}

/**
 * Production Design generation adapter: registers a durable server operation,
 * polls its persisted owner-scoped state and returns a durable handle for
 * canonical acceptance. No screens or artifact are fabricated on the client.
 */
export function createServerDesignGenerationService(): DesignGenerationService {
  return {
    async generateDesign(request: GenerateDesignRequest): Promise<DesignGenerationResult> {
      const { project, document, acWorkspace } = request
      if (
        project.revision === undefined ||
        project.prdWriteRevision === undefined ||
        project.acWriteRevision === undefined
      ) {
        throw new DesignGenerationError(
          'failed',
          'The project revisions are required before generating the Design.',
        )
      }
      const operationId = globalThis.crypto.randomUUID()
      const started = await startDesignGenerationFn({
        data: {
          projectId: project.id,
          operationId,
          expectedProjectRevision: project.revision,
          expectedSpecDocumentRevision: document.documentRevision,
          expectedSpecMeaningfulRevision: document.meaningfulRevision,
          expectedSpecWriteRevision: project.prdWriteRevision,
          expectedAcRevision: acWorkspace.revision,
          expectedAcWriteRevision: project.acWriteRevision,
          ...(request.instruction ? { instruction: request.instruction.slice(0, 2_000) } : {}),
          ...(request.retry ? { retry: request.retry } : {}),
        },
      })
      if (!started.ok) {
        throw new DesignGenerationError(
          started.reason === 'cancelled' || started.reason === 'stale' ? started.reason : 'failed',
          started.message,
        )
      }
      const reportDraft = (operation: AiOperationPublicRecord) => {
        const provisional = operation.progress?.design
        if (provisional) request.onProgress?.({ provisional })
      }
      let state
      try {
        state = await waitForDurableOperation({
          operationId: started.operationId,
          signal: request.signal,
          onServerOperation: request.onServerOperation,
          onPending: reportDraft,
        })
      } catch (error) {
        if (error instanceof DurableGenerationAbortedError) {
          throw new DesignGenerationError('cancelled', 'Design generation cancelled.')
        }
        throw error instanceof DesignGenerationError
          ? error
          : new DesignGenerationError(
              'offline',
              error instanceof Error
                ? error.message
                : 'Connection interrupted while generating your Design.',
            )
      }
      if (state.kind === 'failed') {
        // The terminal record holds the final frame states, which can include
        // frames that no earlier poll has seen.
        reportDraft(state.operation)
        throw designGenerationError(state.operation)
      }
      return {
        mode: 'durable',
        operationId: started.operationId,
        projectId: project.id,
        target: 'design',
      }
    },
  }
}

export const serverDesignGenerationService: DesignGenerationService =
  createServerDesignGenerationService()
