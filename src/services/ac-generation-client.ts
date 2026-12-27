import type { AiOperationPublicRecord } from '@/schemas/ai'
import { startAcGenerationFn } from './ai-functions'
import {
  AcGenerationError,
  type AcGenerationServiceResult,
  type AcceptanceCriteriaGenerationService,
  type GenerateAcceptanceCriteriaRequest,
} from './acceptance-criteria-generation'
import { DurableGenerationAbortedError, waitForDurableOperation } from './workspace-generation'

function acGenerationError(operation: AiOperationPublicRecord): AcGenerationError {
  const code = operation.errorCode
  if (code === 'cancelled') {
    return new AcGenerationError('cancelled', 'AC generation cancelled.')
  }
  if (code === 'network' || code === 'timeout' || code === 'provider' || code === 'rate-limited') {
    return new AcGenerationError(
      'offline',
      operation.errorMessage ??
        'Connection interrupted while generating acceptance criteria. Your Spec and history remain preserved.',
    )
  }
  return new AcGenerationError(
    'failed',
    operation.errorMessage ?? "Couldn't generate acceptance criteria. Please try again.",
  )
}

/**
 * Production Acceptance Criteria generation adapter. The canonical Spec
 * snapshot is resolved by the server; the client only registers the durable
 * operation and polls its persisted state.
 */
export function createServerAcGenerationService(): AcceptanceCriteriaGenerationService {
  return {
    async generateAcceptanceCriteria(
      request: GenerateAcceptanceCriteriaRequest,
    ): Promise<AcGenerationServiceResult> {
      if (request.project.prdWriteRevision === undefined) {
        throw new AcGenerationError(
          'failed',
          'Save the Spec before generating acceptance criteria.',
        )
      }
      const operationId = globalThis.crypto.randomUUID()
      const started = await startAcGenerationFn({
        data: {
          projectId: request.project.id,
          operationId,
          expectedPrdRevision: request.document.documentRevision,
          expectedMeaningfulPrdRevision: request.document.meaningfulRevision,
          expectedPrdWriteRevision: request.project.prdWriteRevision,
          ...(request.instruction ? { instruction: request.instruction.slice(0, 2_000) } : {}),
        },
      })
      if (!started.ok) {
        throw new AcGenerationError(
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
            if (operation.progress?.ac) request.onProgress?.(operation.progress.ac)
          },
        })
      } catch (error) {
        if (error instanceof DurableGenerationAbortedError) {
          throw new AcGenerationError('cancelled', 'AC generation cancelled.')
        }
        throw error instanceof AcGenerationError
          ? error
          : new AcGenerationError(
              'offline',
              error instanceof Error
                ? error.message
                : 'Connection interrupted while generating acceptance criteria.',
            )
      }
      if (state.kind === 'failed') {
        throw acGenerationError(state.operation)
      }
      return {
        mode: 'durable',
        operationId: started.operationId,
        projectId: request.project.id,
        target: 'ac',
      }
    },
  }
}

export const serverAcGenerationService: AcceptanceCriteriaGenerationService =
  createServerAcGenerationService()
