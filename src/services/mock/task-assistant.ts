import { buildSplitProposal } from '@/features/tasks/domain/task-proposal'
import {
  TaskAssistantError,
  type TaskAssistantRequest,
  type TaskAssistantResponse,
  type TaskAssistantService,
} from '@/services/task-assistant'

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new TaskAssistantError('cancelled', 'Task assistant request cancelled.'))
      : Promise.resolve()
  }
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new TaskAssistantError('cancelled', 'Task assistant request cancelled.'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(new TaskAssistantError('cancelled', 'Task assistant request cancelled.'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function createMockTaskAssistantService(): TaskAssistantService {
  return {
    async askTask(request: TaskAssistantRequest): Promise<TaskAssistantResponse> {
      const workspace = request.workspace
      if (!workspace || workspace.projectId !== request.projectId) {
        throw new TaskAssistantError('validation', 'Task context belongs to another project.')
      }
      if (workspace.artifactId !== request.artifactId) {
        throw new TaskAssistantError('validation', 'Task artifact identity does not match.')
      }
      if (workspace.planRevision !== request.basePlanRevision) {
        throw new TaskAssistantError('validation', 'The task plan changed. Review current state.')
      }

      await waitWithAbort(request.delayMs ?? 450, request.signal)
      if (request.signal?.aborted) {
        throw new TaskAssistantError('cancelled', 'Task assistant request cancelled.')
      }
      if (request.simulateOutcome === 'cancelled') {
        throw new TaskAssistantError('cancelled', 'Task assistant request cancelled.')
      }
      if (request.simulateOutcome === 'failed') {
        throw new TaskAssistantError('failed', 'The mock task assistant could not respond.')
      }
      if (request.simulateOutcome === 'offline') {
        throw new TaskAssistantError('offline', 'Planning artifacts are preserved.')
      }
      if (request.simulateOutcome === 'insufficient-usage') {
        throw new TaskAssistantError(
          'insufficient-usage',
          'AI usage is unavailable for this operation. Manual planning is unchanged.',
          request.planTier !== 'free',
        )
      }

      const instruction = request.instruction.trim()
      if (!instruction) {
        return {
          content: 'Describe a task-planning change so I can propose concrete task edits.',
          proposal: null,
          limited: false,
        }
      }
      const selectedId = request.selectedTaskIds?.[0]
      if (/\bsplit\b|pecah/i.test(instruction) && selectedId) {
        const proposalId = `taskprop_${request.projectId}_${selectedId}_${request.basePlanRevision}`
        const proposal = buildSplitProposal(workspace, selectedId, instruction, proposalId)
        if (proposal) {
          return {
            content: `Proposed split for ${proposal.summary.replaced} replaced task and ${proposal.summary.added} new tasks. Review the graph changes before applying.`,
            proposal,
            limited: false,
          }
        }
      }
      return {
        content:
          'I can propose a task split for a selected task. Other planning requests are not simulated in this prototype; your current task plan and progress are unchanged.',
        proposal: null,
        limited: true,
      }
    },
  }
}

export const mockTaskAssistantService: TaskAssistantService = createMockTaskAssistantService()
