import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ProjectAssistantArtifactTarget,
  ProjectAssistantConversation,
  ProjectAssistantState,
  SelectedProjectAssistantContext,
} from '@/schemas/project-assistant'
import {
  appendProjectAssistantMessage,
  createLockedAssistantRequest,
  createProjectAssistantConversation,
  migrateProjectAssistantConversations,
} from '@/features/project-assistant/domain/project-assistant'
import { normalizeLegacyConversationTitles } from '@/features/project-assistant/domain/conversation-title'
import { resolveAssistantRequestTarget } from '@/features/project-assistant/domain/request-routing'
import { runAssistantPersistence } from '@/features/project-assistant/domain/assistant-persistence-queue'
import {
  applyProjectAssistantProposal,
  discardProjectAssistantProposal,
  findProjectAssistantProposalRecord,
  getActiveProjectAssistantConversation,
} from '@/features/project-assistant/domain/proposals'
import { saveAppliedProposal } from '@/features/project-assistant/save-applied-proposal'
import {
  dispatchProjectAssistantRequest,
  rebaseProjectAssistantProposalUpdate,
  type LockedProjectAssistantRequest,
  type ProjectAssistantServices,
} from '@/features/project-assistant/domain/request-dispatcher'
import {
  projectQueryKeys,
  useProjectQuery,
  useSaveProjectAssistantStateMutation,
} from '@/features/projects/hooks/use-projects'
import type { ProjectService } from '@/services/projects'
import { getArtifactBaseRevision } from './domain/artifact-revision'
import {
  serverAcAssistantService,
  serverDesignAssistantService,
  serverPrdAssistantService,
  serverTaskAssistantService,
} from '@/services/assistant-client'
import {
  serverWorkspaceSuggestionService,
  type WorkspaceSuggestionService,
} from '@/services/workspace-suggestions'
import { serverProjectService } from '@/services/project-client'
import { useSessionStore } from '@/stores/session'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { resolveDesignArtifactScreens } from '@/features/design/domain/artifact-content'
import { designDraftId } from '@/features/design/domain/generation/draft-artifact'
import { describeDesignElementTarget } from '@/features/design/domain/content-editing'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { resolveArtifactAvailability } from '@/features/projects/domain/artifact-availability'
import {
  buildGenerationCompletion,
  resolveCommittedArtifactRevision,
} from '@/features/generation/domain/generation-conversation'
import {
  generationSteps,
  getGenerationOperations,
  isGenerationActive,
  subscribeGenerationProject,
  type GenerationTarget,
} from '@/features/generation/generation-manager'

function isStaleWrite(cause: unknown): boolean {
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 'stale'
}

export interface ProjectAssistantFailure {
  message: string
  canTopUp?: boolean
}

/**
 * Recovers an Assistant response that was persisted as thinking/streaming when
 * the browser disconnected or the workspace crashed before the completion
 * write. A committed artifact plus no active generation is proof the operation
 * reached canonical acceptance; mark the response complete instead of leaving
 * a permanent thinking state.
 */
function reconcileAssistantGenerations(
  state: ProjectAssistantState,
  project: ProjectRecord,
): ProjectAssistantState {
  const operations = getGenerationOperations(project.id)
  let changed = false
  const conversations = state.conversations.map((conversation) => ({
    ...conversation,
    messages: conversation.messages.map((message) => {
      const generation = message.generation
      if (!generation || generation.kind !== 'completion') return message
      if (generation.status !== 'thinking' && generation.status !== 'streaming') return message
      if (generation.projectId !== project.id) return message
      if (isGenerationActive(operations[generation.target])) return message
      if (!resolveCommittedArtifactRevision(project, generation.target)) return message
      const completion = buildGenerationCompletion(
        { target: generation.target, projectName: project.name },
        project,
      )
      if (!completion) return message
      changed = true
      return {
        ...message,
        content: completion.content,
        generation: {
          ...generation,
          status: 'complete' as const,
          artifactRevision: completion.artifactRevision,
          steps: generationSteps(generation.target, 'complete'),
        },
      }
    }),
  }))
  return changed ? { ...state, conversations } : state
}

export interface ProjectAssistantSubmitOptions {
  target?: ProjectAssistantArtifactTarget
  context?: SelectedProjectAssistantContext | null
  quickAction?: string
  contextualAction?: string
  /** Skips routing by wording for requests that were built for one artifact. */
  keepTarget?: boolean
}

export interface ProjectAssistantContextValue {
  project: ProjectRecord | null
  state: ProjectAssistantState | null
  conversation: ProjectAssistantConversation | null
  target: ProjectAssistantArtifactTarget
  activeArtifact: ProjectAssistantArtifactTarget | null
  availableTargets: Record<ProjectAssistantArtifactTarget, boolean>
  isGenerating: boolean
  error: ProjectAssistantFailure | null
  lastAttempt: (ProjectAssistantSubmitOptions & { message: string }) | null
  selectedContext: SelectedProjectAssistantContext | null
  assistantOpen: boolean
  /** Whether an assistant panel is on screen, which not every page has. */
  assistantVisible: boolean
  suggestionService: WorkspaceSuggestionService
  pendingReview: { target: ProjectAssistantArtifactTarget; proposalId: string } | null
  setDraft: (value: string) => void
  setTarget: (target: ProjectAssistantArtifactTarget) => void
  setSelectedContext: (context: SelectedProjectAssistantContext | null) => void
  clearSelectedContext: () => void
  setAssistantOpen: (open: boolean) => void
  setAssistantVisible: (visible: boolean) => void
  activateArtifact: (target: ProjectAssistantArtifactTarget) => Promise<void>
  ensureInitialized: (target: ProjectAssistantArtifactTarget) => Promise<void>
  createConversation: () => Promise<void>
  selectConversation: (conversationId: string) => Promise<void>
  submit: (message: string, options?: ProjectAssistantSubmitOptions) => Promise<void>
  stop: () => void
  retryLastRequest: () => Promise<void>
  dismissError: () => void
  applyProposal: (proposalId: string) => Promise<void>
  discardProposal: (proposalId: string) => Promise<void>
  requestProposalReview: (proposalId: string, target: ProjectAssistantArtifactTarget) => void
  consumePendingReview: (target: ProjectAssistantArtifactTarget) => string | null
}

const ProjectAssistantContext = createContext<ProjectAssistantContextValue | null>(null)
// The composer text changes on every keystroke, so it is read apart: a workspace
// page that only talks to the assistant must not be drawn again while typing.
const ProjectAssistantDraftContext = createContext('')

export interface ProjectAssistantProviderServices extends ProjectAssistantServices {
  suggestions: WorkspaceSuggestionService
}

const DEFAULT_SERVICES: ProjectAssistantProviderServices = {
  suggestions: serverWorkspaceSuggestionService,
  prd: serverPrdAssistantService,
  ac: serverAcAssistantService,
  design: serverDesignAssistantService,
  tasks: serverTaskAssistantService,
}

export interface ProjectAssistantProviderProps {
  projectId: string
  projectService?: ProjectService
  services?: Partial<ProjectAssistantProviderServices>
  children: ReactNode
}

export function ProjectAssistantProvider({
  projectId,
  projectService = serverProjectService,
  services: serviceOverrides,
  children,
}: ProjectAssistantProviderProps) {
  const queryClient = useQueryClient()
  const user = useSessionStore((store) => store.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const saveMutation = useSaveProjectAssistantStateMutation(ownerId, projectService)
  const saveMutationRef = useRef(saveMutation)
  useEffect(() => {
    saveMutationRef.current = saveMutation
  }, [saveMutation])
  const project = projectQuery.data?.id === projectId ? projectQuery.data : null
  const services = useMemo(() => ({ ...DEFAULT_SERVICES, ...serviceOverrides }), [serviceOverrides])

  const [state, setState] = useState<ProjectAssistantState | null>(
    project?.projectAssistantState ?? null,
  )
  const stateRef = useRef<ProjectAssistantState | null>(state)
  const projectRef = useRef<ProjectRecord | null>(project)
  const initializationRef = useRef<Promise<void> | null>(null)
  useEffect(() => {
    projectRef.current = project
  }, [project])
  const adoptedSourceRef = useRef<ProjectAssistantState | null>(null)
  const initializedProjectRef = useRef<string | null>(null)
  const legacyTitlePersistRef = useRef<ProjectAssistantState | null>(null)
  const currentArtifactRef = useRef<ProjectAssistantArtifactTarget | null>(null)
  const [activeArtifact, setActiveArtifact] = useState<ProjectAssistantArtifactTarget | null>(null)
  const [target, setTargetState] = useState<ProjectAssistantArtifactTarget>('prd')
  const targetRef = useRef<ProjectAssistantArtifactTarget>('prd')
  const [draft, setDraftState] = useState('')
  const draftRef = useRef('')
  const draftsByTargetRef = useRef<Record<ProjectAssistantArtifactTarget, string>>({
    prd: '',
    ac: '',
    design: '',
    tasks: '',
  })
  const [selectedContext, setSelectedContextState] =
    useState<SelectedProjectAssistantContext | null>(null)
  const selectedContextRef = useRef<SelectedProjectAssistantContext | null>(null)
  const contextsByTargetRef = useRef<
    Record<ProjectAssistantArtifactTarget, SelectedProjectAssistantContext | null>
  >({
    prd: null,
    ac: null,
    design: null,
    tasks: null,
  })
  const submittingRef = useRef(false)
  const [assistantOpen, setAssistantOpen] = useState(true)
  const [assistantVisible, setAssistantVisible] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<ProjectAssistantFailure | null>(null)
  const [lastAttempt, setLastAttempt] = useState<
    (ProjectAssistantSubmitOptions & { message: string }) | null
  >(null)
  const [pendingReview, setPendingReview] = useState<{
    target: ProjectAssistantArtifactTarget
    proposalId: string
  } | null>(null)
  const activeRequestRef = useRef<{
    requestId: string
    controller: AbortController
    request: LockedProjectAssistantRequest
  } | null>(null)

  const availableTargets = useMemo(
    () => ({
      prd: Boolean(project?.prdWorkspaceState?.document),
      ac: Boolean(project?.acWorkspaceState || project?.acceptanceCriteriaGenerationResult),
      // Design follows the same committed-artifact rule as the navbar and route
      // guards: available only once a Design artifact is committed.
      design: project ? resolveArtifactAvailability(project).design : false,
      tasks: Boolean(project?.taskWorkspaceState || project?.taskGenerationResult),
    }),
    [project],
  )

  const commitState = useCallback(
    async (
      nextState: ProjectAssistantState,
      workspaceUpdate: Parameters<typeof saveMutation.mutateAsync>[0]['workspaceUpdate'],
      previousState: ProjectAssistantState | null,
    ) => {
      try {
        const latest = queryClient.getQueryData<ProjectRecord>(
          projectQueryKeys.detail(ownerId, projectId),
        )
        const updatedProject = await saveMutationRef.current.mutateAsync({
          projectId,
          projectAssistantState: nextState,
          expectedAssistantWriteRevision: latest?.assistantWriteRevision ?? 0,
          ...(workspaceUpdate ? { workspaceUpdate } : {}),
        })
        const savedState = updatedProject.projectAssistantState ?? nextState
        if (stateRef.current === nextState) {
          stateRef.current = savedState
          setState(savedState)
        }
        return updatedProject
      } catch (cause) {
        if (stateRef.current === nextState) {
          stateRef.current = previousState
          setState(previousState)
        }
        // Something else wrote first. Without the saved copy every retry would
        // be rejected the same way.
        if (isStaleWrite(cause)) {
          await queryClient.invalidateQueries({
            queryKey: projectQueryKeys.detail(ownerId, projectId),
          })
        }
        throw cause
      }
    },
    [ownerId, projectId, queryClient],
  )

  const persistState = useCallback(
    async (
      nextState: ProjectAssistantState,
      workspaceUpdate?: Parameters<typeof saveMutation.mutateAsync>[0]['workspaceUpdate'],
    ) => {
      const previousState = stateRef.current
      stateRef.current = nextState
      setState(nextState)
      return runAssistantPersistence(projectId, () =>
        commitState(nextState, workspaceUpdate, previousState),
      )
    },
    [commitState, projectId],
  )

  // Adopts a persisted state, replacing legacy generic conversation titles
  // ("Conversation 2", …) with contextual ones derived from each
  // conversation's own messages. The normalization is idempotent and is
  // persisted at most once per loaded source state; ids and timestamps are
  // never touched.
  const adoptLoadedState = useCallback(
    async (
      savedState: ProjectAssistantState,
      persistNormalizedTitle: boolean,
      alreadyQueued = false,
    ) => {
      const currentProject = projectRef.current
      const reconciled = currentProject
        ? reconcileAssistantGenerations(savedState, currentProject)
        : savedState
      const normalized = normalizeLegacyConversationTitles(reconciled)
      adoptedSourceRef.current = savedState
      stateRef.current = normalized
      setState(normalized)
      initializedProjectRef.current = projectId
      if (!persistNormalizedTitle || normalized === savedState) return
      if (legacyTitlePersistRef.current === savedState) return
      legacyTitlePersistRef.current = savedState
      if (alreadyQueued) {
        await commitState(normalized, undefined, normalized).catch(() => undefined)
      } else {
        await persistState(normalized).catch(() => undefined)
      }
    },
    [commitState, persistState, projectId],
  )

  useEffect(() => {
    const savedState = project?.projectAssistantState
    if (!savedState || stateRef.current === savedState || adoptedSourceRef.current === savedState) {
      return
    }
    void adoptLoadedState(savedState, true)
  }, [adoptLoadedState, project?.projectAssistantState])

  const ensureInitialized = useCallback(
    async (preferredTarget: ProjectAssistantArtifactTarget) => {
      if (initializedProjectRef.current === projectId && stateRef.current) return
      if (initializationRef.current) return initializationRef.current
      const initialization = runAssistantPersistence(projectId, async () => {
        const latestProject =
          queryClient.getQueryData<ProjectRecord>(projectQueryKeys.detail(ownerId, projectId)) ??
          project
        if (!latestProject) return
        if (latestProject.projectAssistantState) {
          await adoptLoadedState(latestProject.projectAssistantState, true, true)
          return
        }

        const migratedState = migrateProjectAssistantConversations(
          projectId,
          {
            prd: latestProject.prdWorkspaceState?.conversations ?? [],
            ac: latestProject.acWorkspaceState?.conversations ?? [],
            tasks: latestProject.taskWorkspaceState?.conversations ?? [],
            activeConversationIds: {
              prd: latestProject.prdWorkspaceState?.activeConversationId,
              ac: latestProject.acWorkspaceState?.activeConversationId,
              tasks: latestProject.taskWorkspaceState?.activeConversationId ?? undefined,
            },
          },
          preferredTarget,
        )
        const previousState = stateRef.current
        stateRef.current = migratedState
        setState(migratedState)
        await commitState(migratedState, undefined, previousState)
        initializedProjectRef.current = projectId
      })
      initializationRef.current = initialization
      try {
        await initialization
      } finally {
        if (initializationRef.current === initialization) {
          initializationRef.current = null
        }
      }
    },
    [adoptLoadedState, commitState, ownerId, project, projectId, queryClient],
  )

  const setDraft = useCallback((value: string) => {
    draftRef.current = value
    draftsByTargetRef.current[targetRef.current] = value
    setDraftState(value)
  }, [])

  const setTarget = useCallback((nextTarget: ProjectAssistantArtifactTarget) => {
    if (targetRef.current === nextTarget) return
    targetRef.current = nextTarget
    setTargetState(nextTarget)
    const nextDraft = draftsByTargetRef.current[nextTarget] ?? ''
    draftRef.current = nextDraft
    setDraftState(nextDraft)
    const storedContext = contextsByTargetRef.current[nextTarget] ?? null
    const reconciled = storedContext && storedContext.target === nextTarget ? storedContext : null
    selectedContextRef.current = reconciled
    setSelectedContextState(reconciled)
  }, [])

  const setSelectedContext = useCallback((context: SelectedProjectAssistantContext | null) => {
    const reconciled = context?.target === targetRef.current ? context : null
    selectedContextRef.current = reconciled
    contextsByTargetRef.current[targetRef.current] = reconciled
    setSelectedContextState(reconciled)
  }, [])

  const clearSelectedContext = useCallback(() => setSelectedContext(null), [setSelectedContext])

  const reconcileContext = useCallback(
    (contextTarget: ProjectAssistantArtifactTarget, latest: ProjectRecord | null | undefined) => {
      const current = contextsByTargetRef.current[contextTarget]
      if (!current) return
      const next = reconcileSelectedContext(latest, current)
      if (next === current) return
      contextsByTargetRef.current[contextTarget] = next
      if (targetRef.current !== contextTarget) return
      selectedContextRef.current = next
      setSelectedContextState(next)
    },
    [],
  )

  // Drop a stored selection as soon as the underlying artifact changes or is
  // removed, so a stale frame/element can never be sent with a request.
  useEffect(() => {
    if (!project || project.id !== projectId) return
    reconcileContext(targetRef.current, project)
  }, [project, projectId, reconcileContext])

  const seenGenerationOpsRef = useRef(new Set<string>())
  useEffect(() => {
    const handleGenerationState = () => {
      const operations = getGenerationOperations(projectId)
      for (const target of ['prd', 'ac', 'design', 'tasks'] as GenerationTarget[]) {
        const operation = operations[target]
        if (!operation) continue
        if (
          operation.status === 'preparing' ||
          operation.status === 'generating' ||
          operation.status === 'saving'
        ) {
          if (seenGenerationOpsRef.current.has(operation.operationId)) continue
          seenGenerationOpsRef.current.add(operation.operationId)
          setAssistantOpen(true)
          setTarget(target)
        } else if (operation.status === 'completed') {
          seenGenerationOpsRef.current.delete(operation.operationId)
        }
      }
      // A frame selected in the Design draft follows it into the saved design.
      reconcileContext(
        'design',
        queryClient.getQueryData<ProjectRecord>(projectQueryKeys.detail(ownerId, projectId)),
      )
    }
    handleGenerationState()
    return subscribeGenerationProject(projectId, handleGenerationState)
  }, [ownerId, projectId, queryClient, reconcileContext, setTarget])

  const activateArtifact = useCallback(
    async (nextArtifact: ProjectAssistantArtifactTarget) => {
      // The active workspace is the default target. Drafts and contexts are
      // stored per target, so switching workspaces never sends an old draft
      // or context to the new artifact and restores valid state on return.
      if (currentArtifactRef.current !== nextArtifact) {
        currentArtifactRef.current = nextArtifact
        setActiveArtifact(nextArtifact)
      }
      setTarget(nextArtifact)
      reconcileContext(nextArtifact, project)
      await ensureInitialized(nextArtifact)
    },
    [ensureInitialized, project, reconcileContext, setTarget],
  )

  const createConversation = useCallback(async () => {
    const current = stateRef.current
    if (!current) return
    // Reuse the current empty conversation instead of stacking up
    // indistinguishable empty "New chat" entries.
    if (getActiveProjectAssistantConversation(current)?.messages.length === 0) {
      setError(null)
      return
    }
    const next = createProjectAssistantConversation(
      current,
      targetRef.current,
      new Date().toISOString(),
    )
    await persistState(next)
    setError(null)
  }, [persistState])

  const selectConversation = useCallback(
    async (conversationId: string) => {
      const current = stateRef.current
      if (
        !current ||
        !current.conversations.some((conversation) => conversation.id === conversationId)
      ) {
        return
      }
      await persistState({ ...current, activeConversationId: conversationId })
    },
    [persistState],
  )

  const submit = useCallback(
    async (message: string, options: ProjectAssistantSubmitOptions = {}) => {
      const trimmed = message.trim()
      const workspaceTarget = targetRef.current
      const explicitDifferentTarget =
        options.target && options.target !== workspaceTarget && options.target !== activeArtifact
          ? options.target
          : null
      const lockedTarget =
        explicitDifferentTarget ?? (options.keepTarget ? (options.target ?? workspaceTarget) : null)
      const routing =
        lockedTarget !== null
          ? { kind: 'target' as const, target: lockedTarget, explicit: true }
          : resolveAssistantRequestTarget({
              instruction: trimmed,
              activeTarget: workspaceTarget,
              availableTargets,
            })
      const requestTarget = routing.kind === 'target' ? routing.target : workspaceTarget
      if (!trimmed || submittingRef.current || isGenerating || activeRequestRef.current) return
      const initialProject =
        queryClient.getQueryData<ProjectRecord>(projectQueryKeys.detail(ownerId, projectId)) ??
        project
      if (!initialProject) return
      submittingRef.current = true
      try {
        await ensureInitialized(requestTarget)
      } catch (cause) {
        submittingRef.current = false
        setError({
          message:
            cause instanceof Error ? cause.message : 'The project assistant could not be opened.',
        })
        return
      }
      const projectSnapshot =
        queryClient.getQueryData<ProjectRecord>(projectQueryKeys.detail(ownerId, projectId)) ??
        initialProject
      const currentState = stateRef.current
      const conversation = getActiveProjectAssistantConversation(currentState)
      if (!currentState || !conversation || activeRequestRef.current) {
        submittingRef.current = false
        return
      }

      if (routing.kind === 'clarify') {
        const requestId = createId('request')
        const userMessage = {
          id: createId('message'),
          role: 'user' as const,
          content: trimmed,
          createdAt: new Date().toISOString(),
          target: workspaceTarget,
          requestId,
          proposalId: null,
        }
        const assistantMessage = {
          id: createId('message'),
          role: 'assistant' as const,
          content: routing.message,
          createdAt: new Date().toISOString(),
          target: workspaceTarget,
          requestId,
          proposalId: null,
        }
        const nextState = appendProjectAssistantMessage(
          appendProjectAssistantMessage(currentState, conversation.id, userMessage),
          conversation.id,
          assistantMessage,
        )
        setDraft('')
        submittingRef.current = false
        await persistState(nextState)
        return
      }

      if (!availableTargets[requestTarget]) {
        submittingRef.current = false
        // The draft stays: it can be sent once the artifact exists.
        const requestId = createId('request')
        const userMessage = {
          id: createId('message'),
          role: 'user' as const,
          content: trimmed,
          createdAt: new Date().toISOString(),
          target: workspaceTarget,
          requestId,
          proposalId: null,
        }
        const assistantMessage = {
          id: createId('message'),
          role: 'assistant' as const,
          content:
            requestTarget === 'prd'
              ? 'Generate the Spec before asking for a revision.'
              : requestTarget === 'ac'
                ? 'Generate acceptance criteria before asking for a revision.'
                : requestTarget === 'design'
                  ? 'Generate design before asking for a revision.'
                  : 'Generate a build plan before asking for a revision.',
          createdAt: new Date().toISOString(),
          target: workspaceTarget,
          requestId,
          proposalId: null,
        }
        setError(null)
        await persistState(
          appendProjectAssistantMessage(
            appendProjectAssistantMessage(currentState, conversation.id, userMessage),
            conversation.id,
            assistantMessage,
          ),
        ).catch(() => undefined)
        return
      }

      const baseRevision = getArtifactBaseRevision(projectSnapshot, requestTarget)
      // An explicit null context (cleared in the composer) must win over the
      // stored context; only an omitted option falls back to it.
      const selectedContext =
        options.context === undefined ? selectedContextRef.current : options.context
      const requestContext = selectedContext?.target === requestTarget ? selectedContext : null
      const requestId = createId('request')
      const controller = new AbortController()
      const request = createLockedAssistantRequest({
        requestId,
        projectId,
        conversationId: conversation.id,
        target: requestTarget,
        message: trimmed,
        baseRevision,
        conversationHistory: conversation.messages,
        context: requestContext,
        quickAction: options.quickAction,
        contextualAction: options.contextualAction,
        signal: controller.signal,
      })
      activeRequestRef.current = { requestId, controller, request }
      setIsGenerating(true)
      setError(null)
      setLastAttempt({
        message: trimmed,
        ...options,
        target: requestTarget,
        context: requestContext,
      })

      const userMessage = {
        id: createId('message'),
        role: 'user' as const,
        content: trimmed,
        createdAt: new Date().toISOString(),
        target: requestTarget,
        requestId,
        proposalId: null,
        ...(requestContext ? { context: requestContext } : {}),
      }
      const stateWithUser = appendProjectAssistantMessage(
        currentState,
        conversation.id,
        userMessage,
      )

      // The composer is free for the next message as soon as this one is sent, so
      // nothing typed while it saves is cleared with it.
      const composerTarget = targetRef.current
      if (draftRef.current.trim() === trimmed) setDraft('')
      let messageSaved = false

      try {
        await persistState(stateWithUser)
        messageSaved = true
        submittingRef.current = false
        if (controller.signal.aborted) return
        const response = await dispatchProjectAssistantRequest(projectSnapshot, request, services)
        if (controller.signal.aborted || activeRequestRef.current?.requestId !== requestId) {
          return
        }
        const latestProject =
          queryClient.getQueryData<ProjectRecord>(projectQueryKeys.detail(ownerId, projectId)) ??
          projectSnapshot
        const workspaceUpdate = response.workspaceUpdate
          ? rebaseProjectAssistantProposalUpdate(
              latestProject,
              response.workspaceUpdate,
              response.proposalId ?? '',
            )
          : undefined
        const latestState = stateRef.current
        if (!latestState) return
        const scopeProposal = response.scopeProposal
        const stateWithScope = scopeProposal
          ? {
              ...latestState,
              scopeProposals: [
                ...(latestState.scopeProposals ?? []).filter(
                  (proposal) => proposal.id !== scopeProposal.id,
                ),
                scopeProposal,
              ],
            }
          : latestState
        const assistantMessage = {
          id: createId('message'),
          role: 'assistant' as const,
          content: response.content,
          createdAt: new Date().toISOString(),
          target: requestTarget,
          requestId,
          proposalId: response.proposalId,
          ...(scopeProposal ? { scopeProposalId: scopeProposal.id } : {}),
          ...(response.limited ? { limited: true } : {}),
        }
        await persistState(
          appendProjectAssistantMessage(stateWithScope, conversation.id, assistantMessage),
          workspaceUpdate,
        )
      } catch (cause) {
        submittingRef.current = false
        // An unsent message returns to its composer unless the next one was started.
        if (!messageSaved && !draftsByTargetRef.current[composerTarget]) {
          if (targetRef.current === composerTarget) setDraft(trimmed)
          else draftsByTargetRef.current[composerTarget] = trimmed
        }
        if (controller.signal.aborted || activeRequestRef.current?.requestId !== requestId) return
        const failure =
          cause instanceof Error ? cause : new Error('The assistant could not respond.')
        const canTopUp =
          typeof cause === 'object' && cause !== null && 'canTopUp' in cause
            ? Boolean(cause.canTopUp)
            : false
        setError({ message: failure.message, canTopUp })
      } finally {
        submittingRef.current = false
        if (activeRequestRef.current?.requestId === requestId) {
          activeRequestRef.current = null
          setIsGenerating(false)
        }
      }
    },
    [
      activeArtifact,
      availableTargets,
      ensureInitialized,
      isGenerating,
      ownerId,
      persistState,
      project,
      projectId,
      queryClient,
      services,
      setDraft,
    ],
  )

  const stop = useCallback(() => {
    const activeRequest = activeRequestRef.current
    if (!activeRequest) return
    activeRequest.controller.abort()
    activeRequestRef.current = null
    setIsGenerating(false)

    // The question stays in the conversation, so what became of it does too.
    const { conversationId, requestId, target } = activeRequest.request
    const current = stateRef.current
    const exchange = current?.conversations
      .find((conversation) => conversation.id === conversationId)
      ?.messages.filter((message) => message.requestId === requestId)
    // A reply already on its way into the conversation is left to speak for itself.
    if (!current || !exchange?.length || exchange.some((message) => message.role === 'assistant')) {
      return
    }
    void persistState(
      appendProjectAssistantMessage(current, conversationId, {
        id: createId('message'),
        role: 'assistant',
        content: 'Stopped before a reply was ready. Nothing was changed.',
        createdAt: new Date().toISOString(),
        target,
        requestId,
        proposalId: null,
      }),
    ).catch(() => undefined)
  }, [persistState])

  const retryLastRequest = useCallback(async () => {
    if (lastAttempt) await submit(lastAttempt.message, lastAttempt)
  }, [lastAttempt, submit])

  const applyProposal = useCallback(
    async (proposalId: string) => {
      const latestProject =
        queryClient.getQueryData<ProjectRecord>(projectQueryKeys.detail(ownerId, projectId)) ??
        project
      const currentState = stateRef.current
      if (!latestProject || !currentState) return
      const record = findProjectAssistantProposalRecord(latestProject, proposalId)

      if (record?.target === 'design') {
        const proposal = record.proposal
        const html = proposal.proposedScreens.find(
          (screen) => screen.id === proposal.screenId,
        )?.html
        if (html === undefined || latestProject.designWriteRevision === undefined) {
          throw new Error('The proposed design screen is no longer available.')
        }
        const updated = await projectService.applyDesignProposal({
          ownerId,
          projectId,
          proposalId: proposal.id,
          baseVersionId: proposal.baseVersionId,
          screenId: proposal.screenId,
          html,
          expectedWriteRevision: latestProject.designWriteRevision,
        })
        queryClient.setQueryData(projectQueryKeys.detail(ownerId, projectId), updated)
        return
      }

      if (record?.target === 'scope') {
        const updated = await projectService.applyScopeProposal({
          ownerId,
          projectId,
          proposalId: record.proposal.id,
          expectedAssistantWriteRevision: latestProject.assistantWriteRevision ?? 0,
        })
        queryClient.setQueryData(projectQueryKeys.detail(ownerId, projectId), updated)
        if (updated.projectAssistantState) {
          stateRef.current = updated.projectAssistantState
          setState(updated.projectAssistantState)
        }
        return
      }

      const result = applyProjectAssistantProposal(latestProject, proposalId)
      if (!result || !record) return
      // A design proposal for a missing artifact has already returned above.
      if (result.result === 'applied') {
        try {
          const saved = await saveAppliedProposal(
            projectService,
            latestProject,
            record,
            result.update,
          )
          queryClient.setQueryData(projectQueryKeys.detail(ownerId, projectId), saved)
        } catch {
          setError({
            message: "Couldn't apply changes. The artifact was not modified.",
            canTopUp: false,
          })
          return
        }
      }
      await persistState(currentState, result.update)
    },
    [ownerId, persistState, project, projectId, projectService, queryClient],
  )

  const discardProposal = useCallback(
    async (proposalId: string) => {
      const latestProject =
        queryClient.getQueryData<ProjectRecord>(projectQueryKeys.detail(ownerId, projectId)) ??
        project
      const currentState = stateRef.current
      if (!latestProject || !currentState) return
      const scopeProposal = (latestProject.projectAssistantState?.scopeProposals ?? []).find(
        (proposal) => proposal.id === proposalId,
      )
      if (scopeProposal) {
        if (scopeProposal.status === 'applied') return
        await persistState({
          ...currentState,
          scopeProposals: (currentState.scopeProposals ?? []).map((proposal) =>
            proposal.id === proposalId ? { ...proposal, status: 'discarded' as const } : proposal,
          ),
        })
        return
      }
      const update = discardProjectAssistantProposal(latestProject, proposalId)
      if (!update) return
      await persistState(currentState, update)
    },
    [ownerId, persistState, project, projectId, queryClient],
  )

  const requestProposalReview = useCallback(
    (proposalId: string, reviewTarget: ProjectAssistantArtifactTarget) => {
      setPendingReview({ target: reviewTarget, proposalId })
      if (reviewTarget !== activeArtifact) {
        setAssistantOpen(true)
      }
    },
    [activeArtifact],
  )

  const consumePendingReview = useCallback(
    (reviewTarget: ProjectAssistantArtifactTarget) => {
      const pending = pendingReview
      if (!pending || pending.target !== reviewTarget) return null
      setPendingReview(null)
      return pending.proposalId
    },
    [pendingReview],
  )

  useEffect(
    () => () => {
      activeRequestRef.current?.controller.abort()
    },
    [],
  )

  const value = useMemo<ProjectAssistantContextValue>(
    () => ({
      project,
      state,
      conversation: getActiveProjectAssistantConversation(state),
      target,
      activeArtifact,
      availableTargets,
      isGenerating,
      error,
      lastAttempt,
      selectedContext,
      assistantOpen,
      assistantVisible,
      suggestionService: services.suggestions,
      pendingReview,
      setDraft,
      setTarget,
      setSelectedContext,
      clearSelectedContext,
      setAssistantOpen,
      setAssistantVisible,
      activateArtifact,
      ensureInitialized,
      createConversation,
      selectConversation,
      submit,
      stop,
      retryLastRequest,
      dismissError: () => setError(null),
      applyProposal,
      discardProposal,
      requestProposalReview,
      consumePendingReview,
    }),
    [
      project,
      state,
      target,
      activeArtifact,
      availableTargets,
      isGenerating,
      error,
      lastAttempt,
      selectedContext,
      assistantOpen,
      assistantVisible,
      services.suggestions,
      pendingReview,
      setDraft,
      setTarget,
      setSelectedContext,
      clearSelectedContext,
      activateArtifact,
      ensureInitialized,
      createConversation,
      selectConversation,
      submit,
      stop,
      retryLastRequest,
      applyProposal,
      discardProposal,
      requestProposalReview,
      consumePendingReview,
    ],
  )

  return (
    <ProjectAssistantContext.Provider value={value}>
      <ProjectAssistantDraftContext.Provider value={draft}>
        {children}
      </ProjectAssistantDraftContext.Provider>
    </ProjectAssistantContext.Provider>
  )
}

export function ProjectAssistantBoundary({
  projectId,
  projectService,
  services,
  children,
}: {
  projectId: string
  projectService?: ProjectService
  services?: Partial<ProjectAssistantProviderServices>
  children: ReactNode
}) {
  const existing = useContext(ProjectAssistantContext)
  return existing ? (
    <>{children}</>
  ) : (
    <ProjectAssistantProvider
      key={projectId}
      projectId={projectId}
      projectService={projectService}
      services={services}
    >
      {children}
    </ProjectAssistantProvider>
  )
}

/** The text in the assistant composer of the current workspace. */
export function useProjectAssistantDraft(): string {
  return useContext(ProjectAssistantDraftContext)
}

export function useProjectAssistant(): ProjectAssistantContextValue {
  const context = useContext(ProjectAssistantContext)
  if (!context) {
    throw new Error('Project assistant components must be inside ProjectAssistantProvider.')
  }
  return context
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

/**
 * The selection as it applies to the current project, or null when what was
 * selected is gone. A frame or element of a Design draft stays bound to the
 * draft until that design and the edits made on it are saved.
 */
function reconcileSelectedContext(
  project: ProjectRecord | null | undefined,
  selected: SelectedProjectAssistantContext,
): SelectedProjectAssistantContext | null {
  if (!project) return null
  if (
    selected.target !== 'design' ||
    selected.context.sourceRevision !== designDraftId(project.id)
  ) {
    return isSelectedContextStillValid(project, selected) ? selected : null
  }
  const operation = getGenerationOperations(project.id).design
  const artifact = project.designGenerationResult
  if (!artifact || (operation && operation.status !== 'completed')) {
    const ready = operation?.progress?.design?.provisional.screens
    return ready?.some((screen) => screen.id === selected.context.screenId) ? selected : null
  }
  const accepted: SelectedProjectAssistantContext = {
    target: 'design',
    context: {
      ...selected.context,
      artifactId: artifact.id,
      versionId: artifact.versionId,
      sourceRevision: artifact.versionId,
    },
  }
  return isSelectedContextStillValid(project, accepted) ? accepted : null
}

function isSelectedContextStillValid(
  project: ProjectRecord | null,
  context: SelectedProjectAssistantContext,
): boolean {
  if (!project) return false
  if (context.target === 'prd') {
    if (!project.prdWorkspaceState?.document) return false
    return (
      context.context.projectId === project.id &&
      context.context.baseRevision === project.prdWorkspaceState.document.documentRevision
    )
  }
  if (context.target === 'ac') {
    const revision =
      project.acWorkspaceState?.revision ??
      (project.acceptanceCriteriaGenerationResult
        ? createAcWorkspaceFromGeneration(
            project.id,
            project.acceptanceCriteriaGenerationResult,
            undefined,
            project.featureCanvasState?.nodes ?? [],
          ).revision
        : null)
    return Boolean(
      revision &&
      context.context.projectId === project.id &&
      context.context.baseRevision === revision,
    )
  }
  if (context.target === 'tasks') {
    const tasks =
      project.taskWorkspaceState?.tasks ??
      (project.taskGenerationResult
        ? initializeTaskWorkspace(project.id, project.taskGenerationResult).tasks
        : [])
    return (
      context.context.projectId === project.id &&
      context.context.selectedTaskIds.every((id) => tasks.some((task) => task.id === id))
    )
  }
  const artifact = project.designGenerationResult
  if (!artifact || context.context.projectId !== project.id) return false
  if (context.context.sourceRevision !== artifact.versionId) return false
  const screen = artifact.screens.find((item) => item.id === context.context.screenId)
  if (!screen) return false
  if (context.context.scope === 'element') {
    const elementId = context.context.elementId
    const path = context.context.elementPath
    if (!elementId && (!path || path.length === 0)) return false
    const resolvedScreen = resolveDesignArtifactScreens(artifact).find(
      (item) => item.id === context.context.screenId,
    )
    if (!resolvedScreen?.html) return false
    const description = describeDesignElementTarget(resolvedScreen.html, {
      elementId: elementId ?? null,
      path,
      tag: context.context.elementTag ?? undefined,
      signature: context.context.elementSignature ?? undefined,
    })
    if (!description.ok) return false
  }
  return true
}
