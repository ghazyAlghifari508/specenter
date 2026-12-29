import type { AiOperationPublicRecord } from '@/schemas/ai'
import { specDriftMessage } from '@/features/prd/domain/generation/spec-drift'
import { startSpecGenerationFn } from './ai-functions'
import {
  PrdGenerationError,
  type GenerateInitialPrdRequest,
  type PrdGenerationResult,
  type PrdGenerationService,
} from './prd-generation'
import {
  DOCUMENT_GENERATION_POLL_INTERVAL_MS,
  DurableGenerationAbortedError,
  waitForDurableOperation,
} from './workspace-generation'

function specGenerationError(operation: AiOperationPublicRecord): PrdGenerationError {
  const code = operation.errorCode
  if (code === 'cancelled') {
    return new PrdGenerationError('cancelled', 'Spec generation cancelled.')
  }
  if (code === 'stale' || code === 'conflict') {
    return new PrdGenerationError('source-changed', specDriftMessage(operation.errorDetail))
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
        const code = started.reason === 'cancelled' ? 'cancelled' : 'failed'
        throw new PrdGenerationError(code, started.message)
      }
      const reportDraft = (operation: AiOperationPublicRecord) => {
        if (operation.progress?.prd) request.onProvisional?.(operation.progress.prd)
      }
      let state
      try {
        state = await waitForDurableOperation({
          operationId: started.operationId,
          signal: request.signal,
          intervalMs: DOCUMENT_GENERATION_POLL_INTERVAL_MS,
          onPending: reportDraft,
          onServerOperation: request.onServerOperation,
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
        // The terminal record can hold content no earlier poll has seen.
        reportDraft(state.operation)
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
