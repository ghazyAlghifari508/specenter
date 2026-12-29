import type { AiOperationPublicRecord } from '@/schemas/ai'
import { startBuildGenerationFn } from './ai-functions'
import type { DurableGenerationHandle } from './prd-generation'
import {
  TaskGenerationError,
  type TaskGenerationRequest,
  type TaskGenerationService,
} from './task-generation'
import { DurableGenerationAbortedError, waitForDurableOperation } from './workspace-generation'

function buildGenerationError(operation: AiOperationPublicRecord): TaskGenerationError {
  const code = operation.errorCode
  if (code === 'cancelled') {
    return new TaskGenerationError('cancelled', 'Build generation cancelled.')
  }
  if (code === 'conflict') {
    return new TaskGenerationError(
      'existing-artifact',
      operation.errorMessage ?? 'A build plan already exists for this project.',
    )
  }
  if (code === 'invalid' || code === 'stale') {
    return new TaskGenerationError(
      code === 'stale' ? 'stale' : 'validation',
      operation.errorMessage ??
        'The Build sources changed. Review the Spec and acceptance criteria and try again.',
    )
  }
  if (code === 'network' || code === 'timeout' || code === 'provider' || code === 'rate-limited') {
    return new TaskGenerationError(
      'failed',
      operation.errorMessage ??
        'Connection interrupted while generating your Build plan. Your saved project remains intact.',
    )
  }
  if (code === 'not-found' || code === 'archived') {
    return new TaskGenerationError(
      'failed',
      operation.errorMessage ?? 'The project is not available for Build generation.',
    )
  }
  return new TaskGenerationError(
    'failed',
    operation.errorMessage ?? "Couldn't generate your Build plan. Please try again.",
  )
}

/**
 * Production Build generation adapter: registers a durable server operation
 * from canonical source revisions, polls its persisted owner-scoped state and
 * returns a durable handle for canonical acceptance. No task or artifact is
 * fabricated on the client.
 */
export function createServerTaskGenerationService(): TaskGenerationService {
  return {
    async generateTasks(request: TaskGenerationRequest): Promise<DurableGenerationHandle> {
      const { project } = request
      const document = project.prdWorkspaceState?.document
      if (
        project.revision === undefined ||
        project.prdWriteRevision === undefined ||
        project.acWriteRevision === undefined ||
        !document
      ) {
        throw new TaskGenerationError(
          'validation',
          'The project revisions are required before generating the Build plan.',
        )
      }
      const operationId = globalThis.crypto.randomUUID()
      const started = await startBuildGenerationFn({
        data: {
          projectId: project.id,
          operationId,
          expectedProjectRevision: project.revision,
          expectedSpecDocumentRevision: document.documentRevision,
          expectedSpecMeaningfulRevision: document.meaningfulRevision,
          expectedSpecWriteRevision: project.prdWriteRevision,
          expectedAcRevision: request.sourceAcRevision,
          expectedAcWriteRevision: project.acWriteRevision,
          ...(request.instruction ? { instruction: request.instruction.slice(0, 2_000) } : {}),
          ...(request.retry ? { retry: request.retry } : {}),
        },
      })
      if (!started.ok) {
        throw new TaskGenerationError(
          started.reason === 'cancelled' || started.reason === 'stale' ? started.reason : 'failed',
          started.message,
        )
      }
      const reportDraft = (operation: AiOperationPublicRecord) => {
        const provisional = operation.progress?.build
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
          throw new TaskGenerationError('cancelled', 'Build generation cancelled.')
        }
        throw error instanceof TaskGenerationError
          ? error
          : new TaskGenerationError(
              'failed',
              error instanceof Error
                ? error.message
                : 'Connection interrupted while generating your Build plan.',
            )
      }
      if (state.kind === 'failed') {
        // The terminal record holds the final feature states and tasks, which can
        // include some that no earlier poll has seen.
        reportDraft(state.operation)
        throw buildGenerationError(state.operation)
      }
      return {
        mode: 'durable',
        operationId: started.operationId,
        projectId: project.id,
        target: 'tasks',
      }
    },
  }
}

export const serverTaskGenerationService: TaskGenerationService =
  createServerTaskGenerationService()
