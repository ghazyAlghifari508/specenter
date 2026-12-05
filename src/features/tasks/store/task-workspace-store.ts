import { create } from 'zustand'
import type { TaskMessage, TaskViewId, TaskWorkspaceState } from '@/schemas/task'
import { mockTaskAssistantService } from '@/services/mock/task-assistant'
import { mockCliProgressService } from '@/services/mock/cli-progress'
import type { TaskAssistantResponse } from '@/services/task-assistant'
import { runTaskDagreLayout } from '../canvas/dagre-layout'
import {
  applyCliProgressEvent,
  applyProposalChanges,
  commitTaskPositions,
  normalizeTaskWorkspace,
  needsTaskWorkspaceNormalization,
  setTaskStatus,
  type DependencyWarning,
  type TaskCommandResult,
} from '../domain/task-commands'
import {
  captureTaskSnapshot,
  createEmptyTaskHistory,
  pushTaskHistory,
  redoTaskHistory,
  undoTaskHistory,
  type TaskHistoryState,
} from '../domain/task-history'

export type TaskSaveStatus = 'saved' | 'saving' | 'dirty' | 'error'

export interface TaskWorkspaceStoreState {
  projectId: string | null
  workspace: TaskWorkspaceState | null
  history: TaskHistoryState
  saveStatus: TaskSaveStatus
  saveError: string | null
  lastSavedAt: string | null
  errorMessage: string | null
  pendingWarning: DependencyWarning | null
  assistantLoading: boolean
  assistantError: string | null
  assistantCanTopUp: boolean
  proposalReviewId: string | null
  cliBusy: boolean
  layoutError: string | null
  lastHistoryLabel: string | null

  initializeProjectTasks: (projectId: string, state: TaskWorkspaceState) => void
  resetTaskStore: () => void
  runCommand: (
    label: string,
    command: (current: TaskWorkspaceState) => TaskCommandResult,
  ) => boolean
  setActiveView: (view: TaskViewId) => void
  selectTask: (taskId: string | null) => void
  setSearch: (search: string) => void
  setFilter: <K extends keyof TaskWorkspaceState['filters']>(
    key: K,
    value: TaskWorkspaceState['filters'][K],
  ) => void
  setViewport: (viewport: TaskWorkspaceState['viewport']) => void
  autoLayout: () => boolean
  undo: () => boolean
  redo: () => boolean
  acknowledgeWarning: () => void
  cancelWarning: () => void
  createNewConversation: () => void
  askAssistant: (instruction: string) => Promise<void>
  cancelAssistant: () => void
  reviewProposal: (proposalId: string | null) => void
  applyProposal: (proposalId: string) => boolean
  discardProposal: (proposalId: string) => void
  retryCli: (scenario?: 'failure' | 'warning' | 'duplicate' | 'obsolete') => Promise<void>
  dismissCliNotice: () => void
  markSaving: () => void
  markSaved: (savedAt?: string) => void
  markSaveError: (message: string) => void
  clearError: () => void
}

const INITIAL = {
  projectId: null,
  workspace: null,
  history: createEmptyTaskHistory(),
  saveStatus: 'saved' as TaskSaveStatus,
  saveError: null,
  lastSavedAt: null,
  errorMessage: null,
  pendingWarning: null,
  assistantLoading: false,
  assistantError: null,
  assistantCanTopUp: false,
  proposalReviewId: null,
  cliBusy: false,
  layoutError: null,
  lastHistoryLabel: null,
}

let assistantController: AbortController | null = null

function appendMessage(
  workspace: TaskWorkspaceState,
  message: Omit<TaskMessage, 'id' | 'createdAt'>,
  nowIso: string,
): TaskWorkspaceState {
  const conversationId =
    workspace.activeConversationId ?? `taskconv_${workspace.projectId}_${nowIso}`
  const conversations = workspace.conversations.some((item) => item.id === conversationId)
    ? workspace.conversations
    : [
        ...workspace.conversations,
        {
          id: conversationId,
          projectId: workspace.projectId,
          createdAt: nowIso,
          updatedAt: nowIso,
          messages: [],
        },
      ]
  return {
    ...workspace,
    activeConversationId: conversationId,
    conversations: conversations.map((conversation) =>
      conversation.id === conversationId
        ? {
            ...conversation,
            updatedAt: nowIso,
            messages: [
              ...conversation.messages,
              {
                ...message,
                id: `taskmsg_${nowIso}_${conversation.messages.length}`,
                createdAt: nowIso,
              },
            ],
          }
        : conversation,
    ),
  }
}

export const useTaskWorkspaceStore = create<TaskWorkspaceStoreState>((set, get) => ({
  ...INITIAL,

  initializeProjectTasks(projectId, state) {
    const normalized = normalizeTaskWorkspace(state, projectId)
    const needsSave = needsTaskWorkspaceNormalization(state)
    set({
      ...INITIAL,
      projectId,
      workspace: normalized,
      history: createEmptyTaskHistory(),
      saveStatus: state.updatedAt && !needsSave ? 'saved' : 'dirty',
      lastSavedAt: state.updatedAt || null,
    })
  },

  resetTaskStore() {
    assistantController?.abort()
    assistantController = null
    set({ ...INITIAL })
  },

  runCommand(label, command) {
    const current = get().workspace
    if (!current) {
      return false
    }
    const result = command(current)
    if (!result.changed) {
      if (result.warning) {
        set({ pendingWarning: result.warning, errorMessage: null })
        return false
      }
      set({ errorMessage: result.error ?? 'No changes were made.' })
      return false
    }
    set((store) => ({
      workspace: result.state,
      history: result.historyKind
        ? pushTaskHistory(store.history, {
            label,
            kind: result.historyKind,
            before: captureTaskSnapshot(current),
            after: captureTaskSnapshot(result.state),
          })
        : store.history,
      saveStatus: 'dirty',
      saveError: null,
      errorMessage: null,
      pendingWarning: null,
      lastHistoryLabel: label,
    }))
    return true
  },

  setActiveView(view) {
    set((store) =>
      store.workspace
        ? {
            workspace: {
              ...store.workspace,
              activeView: view,
              updatedAt: new Date().toISOString(),
            },
            saveStatus: 'dirty',
          }
        : {},
    )
  },

  selectTask(taskId) {
    set((store) =>
      store.workspace
        ? {
            workspace: {
              ...store.workspace,
              selectedTaskId: taskId,
              updatedAt: new Date().toISOString(),
            },
            saveStatus: 'dirty',
          }
        : {},
    )
  },

  setSearch(search) {
    set((store) =>
      store.workspace
        ? {
            workspace: { ...store.workspace, search, updatedAt: new Date().toISOString() },
            saveStatus: 'dirty',
          }
        : {},
    )
  },

  setFilter(key, value) {
    set((store) =>
      store.workspace
        ? {
            workspace: {
              ...store.workspace,
              filters: { ...store.workspace.filters, [key]: value },
              updatedAt: new Date().toISOString(),
            },
            saveStatus: 'dirty',
          }
        : {},
    )
  },

  setViewport(viewport) {
    set((store) =>
      store.workspace
        ? {
            workspace: {
              ...store.workspace,
              viewport,
              viewportInitialized: true,
              updatedAt: new Date().toISOString(),
            },
            saveStatus: 'dirty',
          }
        : {},
    )
  },

  autoLayout() {
    const current = get().workspace
    if (!current) {
      return false
    }
    const result = runTaskDagreLayout(current.tasks, current.projectId)
    if (!result.ok) {
      set({ layoutError: result.reason ?? 'Automatic layout failed.' })
      return false
    }
    const ok = get().runCommand('Auto layout', (state) =>
      commitTaskPositions(state, result.positions, 'presentation'),
    )
    set({ layoutError: ok ? null : 'Automatic layout could not be applied.' })
    return ok
  },

  undo() {
    const { workspace, history } = get()
    if (!workspace) {
      return false
    }
    const step = undoTaskHistory(workspace, history)
    if (!step) {
      return false
    }
    set({
      workspace: step.state,
      history: step.history,
      saveStatus: 'dirty',
      pendingWarning: null,
      lastHistoryLabel: `Undo ${step.label}`,
    })
    return true
  },

  redo() {
    const { workspace, history } = get()
    if (!workspace) {
      return false
    }
    const step = redoTaskHistory(workspace, history)
    if (!step) {
      return false
    }
    set({
      workspace: step.state,
      history: step.history,
      saveStatus: 'dirty',
      pendingWarning: null,
      lastHistoryLabel: `Redo ${step.label}`,
    })
    return true
  },

  acknowledgeWarning() {
    const warning = get().pendingWarning
    if (!warning) {
      return
    }
    get().cancelWarning()
    get().runCommand('Override dependency warning', (current) =>
      setTaskStatus(current, warning.taskId, 'Done', {
        source: 'manual',
        acknowledgeWarning: true,
      }),
    )
  },

  cancelWarning() {
    set({ pendingWarning: null })
  },

  createNewConversation() {
    set((store) => {
      const workspace = store.workspace
      if (!workspace) return {}
      const createdAt = new Date().toISOString()
      const id = `taskconv_${workspace.projectId}_${createdAt}_${workspace.conversations.length + 1}`
      return {
        workspace: {
          ...workspace,
          conversations: [
            ...workspace.conversations,
            { id, projectId: workspace.projectId, createdAt, updatedAt: createdAt, messages: [] },
          ],
          activeConversationId: id,
          updatedAt: createdAt,
        },
        saveStatus: 'dirty',
      }
    })
  },

  cancelAssistant() {
    assistantController?.abort()
    assistantController = null
  },

  async askAssistant(instruction) {
    const workspace = get().workspace
    if (!workspace) {
      return
    }
    assistantController?.abort()
    const controller = new AbortController()
    assistantController = controller
    const nowIso = new Date().toISOString()
    set((store) => ({
      assistantLoading: true,
      assistantError: null,
      assistantCanTopUp: false,
      workspace: appendMessage(
        store.workspace ?? workspace,
        {
          role: 'user',
          content: instruction,
          selectedTaskIds: workspace.selectedTaskId ? [workspace.selectedTaskId] : [],
          proposalId: null,
          limited: false,
        },
        nowIso,
      ),
    }))
    try {
      const response: TaskAssistantResponse = await mockTaskAssistantService.askTask({
        projectId: workspace.projectId,
        artifactId: workspace.artifactId,
        basePlanRevision: workspace.planRevision,
        sourcePrdRevision: workspace.source.prdRevision,
        sourceAcRevision: workspace.source.acRevision,
        sourceFeatureRevision: workspace.source.featureRevision,
        sourceStackRevision: workspace.source.stackRevision,
        instruction,
        selectedTaskIds: workspace.selectedTaskId ? [workspace.selectedTaskId] : [],
        signal: controller.signal,
        workspace,
      })
      if (controller.signal.aborted) {
        return
      }
      set((store) => {
        let next = appendMessage(
          store.workspace ?? workspace,
          {
            role: 'assistant',
            content: response.content,
            selectedTaskIds: [],
            proposalId: response.proposal?.id ?? null,
            limited: response.limited,
          },
          new Date().toISOString(),
        )
        if (response.proposal) {
          next = { ...next, proposals: [...next.proposals, response.proposal] }
        }
        return {
          workspace: next,
          assistantLoading: false,
          saveStatus: 'dirty',
          proposalReviewId: response.proposal?.id ?? store.proposalReviewId,
        }
      })
    } catch (error) {
      if (controller.signal.aborted) {
        set({ assistantLoading: false })
        return
      }
      const failure = error as { code?: string; message?: string; canTopUp?: boolean }
      set({
        assistantLoading: false,
        assistantError: failure.message ?? 'The task assistant could not respond.',
        assistantCanTopUp: failure.canTopUp ?? false,
      })
    } finally {
      if (assistantController === controller) {
        assistantController = null
      }
    }
  },

  reviewProposal(proposalId) {
    set({ proposalReviewId: proposalId })
  },

  applyProposal(proposalId) {
    const workspace = get().workspace
    const proposal = workspace?.proposals.find((item) => item.id === proposalId)
    if (!workspace || !proposal) {
      return false
    }
    const ok = get().runCommand('Apply AI proposal', (current) =>
      applyProposalChanges(current, proposal),
    )
    if (ok) {
      set({ proposalReviewId: null })
    }
    return ok
  },

  discardProposal(proposalId) {
    set((store) =>
      store.workspace
        ? {
            workspace: {
              ...store.workspace,
              proposals: store.workspace.proposals.map((item) =>
                item.id === proposalId ? { ...item, status: 'discarded' as const } : item,
              ),
            },
            proposalReviewId: null,
            saveStatus: 'dirty',
          }
        : {},
    )
  },

  async retryCli(scenario) {
    const workspace = get().workspace
    if (!workspace) {
      return
    }
    set({ cliBusy: true })
    try {
      const response = await mockCliProgressService.waitForEvents({
        projectId: workspace.projectId,
        artifactId: workspace.artifactId,
        artifactSlug: 'tasks',
        availableTaskIds: workspace.tasks.map((task) => task.id),
        planRevision: workspace.planRevision,
        lastSequence: workspace.cli.lastSequence,
        simulateOutcome: scenario,
      })
      if (response.error || response.connection === 'disconnected') {
        set((store) => ({
          workspace: store.workspace
            ? {
                ...store.workspace,
                cli: {
                  ...store.workspace.cli,
                  status: 'failed',
                  failureMessage: response.error?.message ?? 'CLI stream disconnected.',
                },
              }
            : null,
          cliBusy: false,
        }))
        return
      }
      for (const event of response.events) {
        get().runCommand('CLI status update', (current) => applyCliProgressEvent(current, event))
      }
      set({ cliBusy: false })
    } catch (error) {
      set({
        cliBusy: false,
        errorMessage: error instanceof Error ? error.message : 'CLI status update failed.',
      })
    }
  },

  dismissCliNotice() {
    set((store) =>
      store.workspace
        ? {
            workspace: {
              ...store.workspace,
              cli: { ...store.workspace.cli, incomingNotice: null },
              updatedAt: new Date().toISOString(),
            },
            saveStatus: 'dirty',
          }
        : {},
    )
  },

  markSaving() {
    set({ saveStatus: 'saving', saveError: null })
  },

  markSaved(savedAt = new Date().toISOString()) {
    set({ saveStatus: 'saved', saveError: null, lastSavedAt: savedAt })
  },

  markSaveError(message) {
    set({ saveStatus: 'error', saveError: message })
  },

  clearError() {
    set({ errorMessage: null, saveError: null, assistantError: null, layoutError: null })
  },
}))
