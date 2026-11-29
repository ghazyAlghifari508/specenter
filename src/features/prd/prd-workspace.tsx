import { Link, useNavigate } from '@tanstack/react-router'
import type { Editor } from '@tiptap/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { WorkspaceArtifactId } from '@/components/layout/main-workspace/artifact-tabs'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
import type { WorkspaceSaveState } from '@/components/layout/main-workspace/workspace-topbar'
import { Button, getButtonClassName } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { MissingDraftRecoveryCard } from '@/features/discovery/components/discovery-recovery-state'
import {
  useCompletePrdAndGenerateAcMutation,
  useProjectQuery,
  useSavePrdWorkspaceMutation,
} from '@/features/projects/hooks/use-projects'
import type {
  PrdConversation,
  PrdJsonNode,
  PrdVersion,
  ProjectPrdWorkspaceState,
  SelectedPrdContext,
} from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import {
  AcGenerationError,
  type AcGenerationOutcome,
  type AcceptanceCriteriaGenerationService,
} from '@/services/acceptance-criteria-generation'
import { mockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'
import { mockPrdAssistantService } from '@/services/mock/prd-assistant'
import { mockProjectService } from '@/services/mock/projects'
import {
  PrdAssistantError,
  type PrdAssistantOutcome,
  type PrdAssistantService,
  type PrdContextualAction,
  type PrdQuickAction,
} from '@/services/prd-assistant'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { type AssistantFailureState, AssistantPanel } from './assistant/assistant-panel'
import { AcGenerationStageView, type AcGenerationUiPhase } from './components/ac-generation-state'
import { ExportPrdDialog } from './components/export-dialog'
import {
  DocumentLoadingSkeleton,
  DownstreamNeedsReviewBanner,
  PrdLoadFailureCard,
  PrdOfflineBanner,
  PrdSaveErrorBanner,
  UpstreamContextChangedBanner,
} from './components/prd-recovery-states'
import { PrdTableOfContents } from './components/table-of-contents'
import { ProjectContextPanel } from './context/project-context-panel'
import { computePrdDiff } from './diff/document-diff'
import { DiffReviewSurface } from './diff/unified-diff'
import { detectUpstreamContextDrift } from './domain/context-sync'
import {
  computeContentRevision,
  computeMeaningfulRequirementRevision,
  extractTocHeadings,
  normalizeBlockIdentities,
  reconcileSectionMappings,
} from './domain/document-identity'
import { initializePrdWorkspaceFromProject } from './domain/document-seed'
import { PrdEditor } from './editor/prd-editor'
import { HistoricalPreview } from './history/historical-preview'
import { RestoreVersionDialog } from './history/restore-version-dialog'
import { formatVersionTimestamp, VersionHistoryPanel } from './history/version-history'

export interface PrdWorkspacePageProps {
  projectId: string
  projectService?: ProjectService
  assistantService?: PrdAssistantService
  acGenerationService?: AcceptanceCriteriaGenerationService
  assistantDelayMs?: number
  acDelayMs?: number
  simulateAssistantOutcome?: PrdAssistantOutcome
  simulateAcOutcome?: AcGenerationOutcome
  planTier?: 'free' | 'pro' | 'max' | string
  onExportComplete?: (filename: string, markdown: string) => void
  targetSectionId?: string
}

const MANUAL_CHECKPOINT_INTERVAL_MS = 60_000

function createManualSnapshotIfNeeded(
  state: ProjectPrdWorkspaceState,
  nowIso: string,
): ProjectPrdWorkspaceState {
  const latestVersion = state.versions[state.versions.length - 1]
  if (latestVersion && latestVersion.revision === state.document.documentRevision) {
    return state
  }

  const headings = extractTocHeadings(state.document.content)
  const snapshot: PrdVersion = {
    id: `ver_${state.document.projectId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    documentId: state.document.id,
    projectId: state.document.projectId,
    revision: state.document.documentRevision,
    meaningfulRevision: state.document.meaningfulRevision,
    content: state.document.content,
    sectionMappings: state.document.sectionMappings,
    source: 'manual',
    title: headings[0] ? `Edited ${headings[0].text}` : 'Manual changes',
    createdAt: nowIso,
  }

  return {
    ...state,
    versions: [...state.versions, snapshot],
    lastManualCheckpointAt: nowIso,
  }
}

interface PrdWorkspaceSessionProps {
  project: ProjectRecord
  ownerId: string
  initialState: ProjectPrdWorkspaceState
  shouldPersistInitialSeed: boolean
  projectService: ProjectService
  assistantService: PrdAssistantService
  acGenerationService: AcceptanceCriteriaGenerationService
  assistantDelayMs?: number
  acDelayMs?: number
  simulateAssistantOutcome?: PrdAssistantOutcome
  simulateAcOutcome?: AcGenerationOutcome
  planTier: string
  onExportComplete?: (filename: string, markdown: string) => void
  targetSectionId?: string
}

function PrdWorkspaceSession({
  project,
  ownerId,
  initialState,
  shouldPersistInitialSeed,
  projectService,
  assistantService,
  acGenerationService,
  assistantDelayMs,
  acDelayMs,
  simulateAssistantOutcome,
  simulateAcOutcome,
  planTier,
  onExportComplete,
  targetSectionId,
}: PrdWorkspaceSessionProps) {
  const navigate = useNavigate()
  const saveMutation = useSavePrdWorkspaceMutation(ownerId, projectService)
  const generateAcMutation = useCompletePrdAndGenerateAcMutation(ownerId, projectService)

  const [workspaceState, setWorkspaceState] = useState<ProjectPrdWorkspaceState>(initialState)
  const workspaceRef = useRef<ProjectPrdWorkspaceState>(initialState)

  const updateWorkspaceState = useCallback(
    (updater: (prev: ProjectPrdWorkspaceState) => ProjectPrdWorkspaceState) => {
      const next = updater(workspaceRef.current)
      workspaceRef.current = next
      setWorkspaceState(next)
      return next
    },
    [],
  )

  const [activePanel, setActivePanel] = useState<WorkspacePanelId>('ai')
  const [tocOpen, setTocOpen] = useState(true)
  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    () => extractTocHeadings(initialState.document.content)[0]?.sectionId ?? null,
  )
  const [scrollToSectionReq, setScrollToSectionReq] = useState<{
    sectionId: string
    nonce: number
  } | null>(null)

  useEffect(() => {
    if (!targetSectionId) {
      return undefined
    }
    const timer = window.setTimeout(() => {
      setScrollToSectionReq({ sectionId: targetSectionId, nonce: Date.now() })
    }, 120)
    return () => window.clearTimeout(timer)
  }, [targetSectionId])
  const [composerValue, setComposerValue] = useState('')
  const [selectedContext, setSelectedContext] = useState<SelectedPrdContext | null>(null)
  const [isAiGenerating, setIsAiGenerating] = useState(false)
  const [aiError, setAiError] = useState<AssistantFailureState | null>(null)
  const aiAbortRef = useRef<AbortController | null>(null)
  const lastAiArgsRef = useRef<{
    instruction: string
    quickAction?: PrdQuickAction
    contextualAction?: PrdContextualAction
    context?: SelectedPrdContext | null
  } | null>(null)

  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null)
  const [isApplyingProposal, setIsApplyingProposal] = useState(false)
  const [previewVersionId, setPreviewVersionId] = useState<string | null>(null)
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null)
  const [restoreTargetVersionId, setRestoreTargetVersionId] = useState<string | null>(null)
  const [isRestoringVersion, setIsRestoringVersion] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)

  const [exportOpen, setExportOpen] = useState(false)
  const [noticeToast, setNoticeToast] = useState<string | null>(null)
  const [acPhase, setAcPhase] = useState<AcGenerationUiPhase | null>(null)
  const acAbortRef = useRef<AbortController | null>(null)
  const activeAcOpIdRef = useRef<string | null>(null)

  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty' | 'error'>(
    shouldPersistInitialSeed ? 'dirty' : 'saved',
  )
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const saveSeqRef = useRef(0)
  const editorRef = useRef<Editor | null>(null)
  const [pendingNavConfirmation, setPendingNavConfirmation] = useState<(() => void) | null>(null)

  // Track connectivity
  useEffect(() => {
    function onOnline() {
      setIsOnline(true)
    }
    function onOffline() {
      setIsOnline(false)
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Persist workspace state with strict revision + sequence protection against out-of-order writes
  const persistStateNow = useCallback(
    async (
      stateToPersist: ProjectPrdWorkspaceState,
      options?: { createManualCheckpoint?: boolean },
    ): Promise<boolean> => {
      const nowIso = new Date().toISOString()
      const finalState = options?.createManualCheckpoint
        ? createManualSnapshotIfNeeded(stateToPersist, nowIso)
        : stateToPersist

      if (finalState !== stateToPersist) {
        workspaceRef.current = finalState
        setWorkspaceState(finalState)
      }

      if (!isOnline) {
        return false
      }

      const seq = saveSeqRef.current + 1
      saveSeqRef.current = seq
      const persistingRevision = finalState.document.documentRevision
      setSaveState('saving')

      try {
        await saveMutation.mutateAsync({
          projectId: project.id,
          prdWorkspaceState: finalState,
        })
        if (
          saveSeqRef.current === seq &&
          workspaceRef.current.document.documentRevision === persistingRevision
        ) {
          setSaveState('saved')
        }
        return true
      } catch {
        if (saveSeqRef.current === seq) {
          setSaveState('error')
        }
        return false
      }
    },
    [isOnline, project.id, saveMutation],
  )

  // Debounced autosave + coalesced manual Version History checkpointing
  useEffect(() => {
    if (saveState !== 'dirty') {
      return undefined
    }
    const timer = window.setTimeout(() => {
      const current = workspaceRef.current
      const lastCheckpointMs = current.lastManualCheckpointAt
        ? new Date(current.lastManualCheckpointAt).getTime()
        : 0
      const shouldCheckpoint = Date.now() - lastCheckpointMs >= MANUAL_CHECKPOINT_INTERVAL_MS
      void persistStateNow(current, { createManualCheckpoint: shouldCheckpoint })
    }, 600)
    return () => window.clearTimeout(timer)
  }, [persistStateNow, saveState, workspaceState.document.documentRevision])

  // Active conversation lookup
  const activeConversation = useMemo<PrdConversation>(() => {
    const found = workspaceState.conversations.find(
      (c) => c.id === workspaceState.activeConversationId,
    )
    return found ?? workspaceState.conversations[0]!
  }, [workspaceState.activeConversationId, workspaceState.conversations])

  const tocHeadings = useMemo(
    () => extractTocHeadings(workspaceState.document.content),
    [workspaceState.document.content],
  )

  const upstreamDrift = useMemo(
    () => detectUpstreamContextDrift(project, workspaceState.document),
    [project, workspaceState.document],
  )

  // Handle manual live editor edits
  const handleDocumentChange = useCallback(
    (rawContent: PrdJsonNode) => {
      const normalized = normalizeBlockIdentities(rawContent)
      const nextRevision = computeContentRevision(normalized)
      if (nextRevision === workspaceRef.current.document.documentRevision) {
        return
      }

      const nextMeaningful = computeMeaningfulRequirementRevision(normalized)
      const nowIso = new Date().toISOString()

      updateWorkspaceState((prev) => ({
        ...prev,
        document: {
          ...prev.document,
          content: normalized,
          documentRevision: nextRevision,
          meaningfulRevision: nextMeaningful,
          sectionMappings: reconcileSectionMappings(
            normalized,
            prev.document.sectionMappings,
            project.initialPrdHandoff?.featureTraceability,
          ),
          updatedAt: nowIso,
        },
        // Unsaved manual edits immediately mark conflicting ready proposals outdated!
        conversations: prev.conversations.map((conv) => ({
          ...conv,
          proposals: conv.proposals.map((prop) =>
            prop.status === 'ready' && prop.baseRevision !== nextRevision
              ? { ...prop, status: 'outdated' }
              : prop,
          ),
        })),
      }))
      setSaveState('dirty')
    },
    [project.initialPrdHandoff?.featureTraceability, updateWorkspaceState],
  )

  // AI Assistant execution
  const executeAssistantInstruction = useCallback(
    async (args: {
      instruction: string
      quickAction?: PrdQuickAction
      contextualAction?: PrdContextualAction
      context?: SelectedPrdContext | null
      clearComposer?: boolean
    }) => {
      const trimmed = args.instruction.trim()
      if (!trimmed || isAiGenerating) {
        return
      }

      aiAbortRef.current?.abort()
      const controller = new AbortController()
      aiAbortRef.current = controller
      lastAiArgsRef.current = args
      setAiError(null)
      setIsAiGenerating(true)

      const nowIso = new Date().toISOString()
      const targetConvId = workspaceRef.current.activeConversationId
      const userMsgId = `msg_u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`

      updateWorkspaceState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((conv) =>
          conv.id === targetConvId
            ? {
                ...conv,
                messages: [
                  ...conv.messages,
                  {
                    id: userMsgId,
                    role: 'user',
                    content: trimmed,
                    selectedContext: args.context ?? null,
                    proposalId: null,
                    createdAt: nowIso,
                  },
                ],
                updatedAt: nowIso,
              }
            : conv,
        ),
      }))

      if (args.clearComposer) {
        setComposerValue('')
      }

      try {
        const res = await assistantService.sendInstruction({
          project,
          document: workspaceRef.current.document,
          instruction: trimmed,
          quickAction: args.quickAction,
          contextualAction: args.contextualAction,
          selectedContext: args.context ?? null,
          planTier,
          signal: controller.signal,
          delayMs: assistantDelayMs,
          simulateOutcome: simulateAssistantOutcome,
        })

        if (controller.signal.aborted) {
          return
        }

        const respIso = new Date().toISOString()
        const assistantMsgId = `msg_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
        const proposal = res.kind === 'proposal' ? res.proposal : null

        const updated = updateWorkspaceState((prev) => ({
          ...prev,
          conversations: prev.conversations.map((conv) =>
            conv.id === targetConvId
              ? {
                  ...conv,
                  messages: [
                    ...conv.messages,
                    {
                      id: assistantMsgId,
                      role: 'assistant',
                      content: res.assistantMessage,
                      selectedContext: null,
                      proposalId: proposal?.id ?? null,
                      createdAt: respIso,
                    },
                  ],
                  proposals: proposal ? [...conv.proposals, proposal] : conv.proposals,
                  updatedAt: respIso,
                }
              : conv,
          ),
        }))

        if (args.context) {
          setSelectedContext(null)
        }
        void persistStateNow(updated)
      } catch (err) {
        if (err instanceof PrdAssistantError) {
          if (err.code === 'cancelled') {
            return
          }
          setAiError({
            kind:
              err.code === 'insufficient-usage'
                ? 'insufficient-usage'
                : err.code === 'offline'
                  ? 'offline'
                  : 'failed',
            message: err.message,
            canUpgrade: err.canUpgrade,
            lastInstruction: trimmed,
          })
          return
        }
        setAiError({
          kind: 'failed',
          message:
            err instanceof Error
              ? err.message
              : "Couldn't complete your request. Previous conversation and instructions are preserved.",
        })
      } finally {
        if (aiAbortRef.current === controller) {
          aiAbortRef.current = null
          setIsAiGenerating(false)
        }
      }
    },
    [
      assistantDelayMs,
      assistantService,
      isAiGenerating,
      persistStateNow,
      planTier,
      project,
      simulateAssistantOutcome,
      updateWorkspaceState,
    ],
  )

  const handleNewConversation = useCallback(() => {
    aiAbortRef.current?.abort()
    setIsAiGenerating(false)
    setAiError(null)
    setReviewProposalId(null)
    const nowIso = new Date().toISOString()
    const newId = `conv_${project.id}_${Date.now()}`
    updateWorkspaceState((prev) => ({
      ...prev,
      activeConversationId: newId,
      conversations: [
        ...prev.conversations,
        {
          id: newId,
          projectId: project.id,
          title: `Conversation ${prev.conversations.length + 1}`,
          messages: [],
          proposals: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
    }))
  }, [project.id, updateWorkspaceState])

  // Apply Proposal Transaction (Section 42 & 44 & 45)
  const handleApplyProposal = useCallback(
    async (proposalId: string) => {
      if (isApplyingProposal) {
        return
      }

      const conv = activeConversation
      const proposal = conv.proposals.find((p) => p.id === proposalId)
      const currentState = workspaceRef.current
      if (!proposal) {
        return
      }

      if (proposal.baseRevision !== currentState.document.documentRevision) {
        updateWorkspaceState((prev) => ({
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id === conv.id
              ? {
                  ...c,
                  proposals: c.proposals.map((p) =>
                    p.id === proposalId ? { ...p, status: 'outdated' } : p,
                  ),
                }
              : c,
          ),
        }))
        return
      }

      setIsApplyingProposal(true)
      const nowIso = new Date().toISOString()

      // Preserve pre-apply state cleanly in Version History before applying AI proposal
      const withCheckpoint = createManualSnapshotIfNeeded(currentState, nowIso)
      const nextContent = normalizeBlockIdentities(proposal.proposedContent)
      const nextRevision = computeContentRevision(nextContent)
      const nextMeaningful = computeMeaningfulRequirementRevision(nextContent)
      const nextMappings = reconcileSectionMappings(
        nextContent,
        proposal.proposedMappings,
        project.initialPrdHandoff?.featureTraceability,
      )

      const aiVersion: PrdVersion = {
        id: `ver_${project.id}_ai_${Date.now()}`,
        documentId: currentState.document.id,
        projectId: project.id,
        revision: nextRevision,
        meaningfulRevision: nextMeaningful,
        content: nextContent,
        sectionMappings: nextMappings,
        source: 'ai-assisted',
        title: proposal.affectedSections[0]
          ? `Updated ${proposal.affectedSections[0].heading}`
          : 'AI-assisted revision',
        createdAt: nowIso,
      }

      const candidateState: ProjectPrdWorkspaceState = {
        ...withCheckpoint,
        document: {
          ...withCheckpoint.document,
          content: nextContent,
          documentRevision: nextRevision,
          meaningfulRevision: nextMeaningful,
          sectionMappings: nextMappings,
          updatedAt: nowIso,
        },
        versions: [...withCheckpoint.versions, aiVersion],
        conversations: withCheckpoint.conversations.map((c) =>
          c.id === conv.id
            ? {
                ...c,
                proposals: c.proposals.map((p) =>
                  p.id === proposalId
                    ? { ...p, status: 'applied' }
                    : p.status === 'ready'
                      ? { ...p, status: 'outdated' }
                      : p,
                ),
              }
            : c,
        ),
      }

      try {
        await saveMutation.mutateAsync({
          projectId: project.id,
          prdWorkspaceState: candidateState,
        })
        workspaceRef.current = candidateState
        setWorkspaceState(candidateState)
        setSaveState('saved')
        setReviewProposalId(null)
      } catch {
        // Persistence failed -> preserve previous document cleanly and mark apply-failed!
        updateWorkspaceState((prev) => ({
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id === conv.id
              ? {
                  ...c,
                  proposals: c.proposals.map((p) =>
                    p.id === proposalId ? { ...p, status: 'apply-failed' } : p,
                  ),
                }
              : c,
          ),
        }))
        setSaveState('error')
      } finally {
        setIsApplyingProposal(false)
      }
    },
    [
      activeConversation,
      isApplyingProposal,
      project.id,
      project.initialPrdHandoff?.featureTraceability,
      saveMutation,
      updateWorkspaceState,
    ],
  )

  const handleDiscardProposal = useCallback(
    (proposalId: string) => {
      const next = updateWorkspaceState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.id === activeConversation.id
            ? {
                ...c,
                proposals: c.proposals.map((p) =>
                  p.id === proposalId ? { ...p, status: 'discarded' } : p,
                ),
              }
            : c,
        ),
      }))
      setReviewProposalId(null)
      void persistStateNow(next)
    },
    [activeConversation.id, persistStateNow, updateWorkspaceState],
  )

  // Version Restoration Transaction (Section 51)
  const handleConfirmRestore = useCallback(async () => {
    if (!restoreTargetVersionId || isRestoringVersion) {
      return
    }
    const targetVersion = workspaceRef.current.versions.find((v) => v.id === restoreTargetVersionId)
    if (!targetVersion) {
      setRestoreTargetVersionId(null)
      return
    }

    setIsRestoringVersion(true)
    setRestoreError(null)
    const nowIso = new Date().toISOString()

    // Preserve pre-restore current working document in Version History if not yet archived
    const preserved = createManualSnapshotIfNeeded(workspaceRef.current, nowIso)
    const restoredContent = normalizeBlockIdentities(targetVersion.content)
    const nextRevision = computeContentRevision(restoredContent)
    const nextMeaningful = computeMeaningfulRequirementRevision(restoredContent)
    const nextMappings = reconcileSectionMappings(
      restoredContent,
      targetVersion.sectionMappings,
      project.initialPrdHandoff?.featureTraceability,
    )

    const restoredVersionRecord: PrdVersion = {
      id: `ver_${project.id}_restore_${Date.now()}`,
      documentId: preserved.document.id,
      projectId: project.id,
      revision: nextRevision,
      meaningfulRevision: nextMeaningful,
      content: restoredContent,
      sectionMappings: nextMappings,
      source: 'restored',
      title: `Restored ${targetVersion.title}`,
      createdAt: nowIso,
      restoredFromVersionId: targetVersion.id,
    }

    const nextState: ProjectPrdWorkspaceState = {
      ...preserved,
      document: {
        ...preserved.document,
        content: restoredContent,
        documentRevision: nextRevision,
        meaningfulRevision: nextMeaningful,
        sectionMappings: nextMappings,
        updatedAt: nowIso,
      },
      versions: [...preserved.versions, restoredVersionRecord],
      conversations: preserved.conversations.map((conv) => ({
        ...conv,
        proposals: conv.proposals.map((p) =>
          p.status === 'ready' && p.baseRevision !== nextRevision
            ? { ...p, status: 'outdated' }
            : p,
        ),
      })),
    }

    try {
      await saveMutation.mutateAsync({
        projectId: project.id,
        prdWorkspaceState: nextState,
      })
      workspaceRef.current = nextState
      setWorkspaceState(nextState)
      setSaveState('saved')
      setRestoreTargetVersionId(null)
      setCompareVersionId(null)
      setPreviewVersionId(null)
    } catch {
      setRestoreError("Couldn't restore this version. Please try again.")
    } finally {
      setIsRestoringVersion(false)
    }
  }, [
    isRestoringVersion,
    project.id,
    project.initialPrdHandoff?.featureTraceability,
    restoreTargetVersionId,
    saveMutation,
  ])

  // Acceptance Criteria Generation Transition (Sections 67-71)
  const executeGenerateAc = useCallback(async () => {
    const current = createManualSnapshotIfNeeded(workspaceRef.current, new Date().toISOString())
    if (current !== workspaceRef.current) {
      workspaceRef.current = current
      setWorkspaceState(current)
    }

    if (saveState === 'dirty') {
      await persistStateNow(current)
    }

    const controller = new AbortController()
    const opId = `ac_op_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    acAbortRef.current = controller
    activeAcOpIdRef.current = opId
    setAcPhase({ status: 'generating' })

    const targetPrdRevision = current.document.documentRevision

    try {
      const result = await acGenerationService.generateAcceptanceCriteria({
        operationId: opId,
        project,
        document: current.document,
        planTier,
        signal: controller.signal,
        delayMs: acDelayMs,
        simulateOutcome: simulateAcOutcome,
      })

      if (
        controller.signal.aborted ||
        activeAcOpIdRef.current !== opId ||
        result.projectId !== project.id ||
        result.sourcePrdRevision !== targetPrdRevision
      ) {
        return
      }

      await generateAcMutation.mutateAsync({
        projectId: project.id,
        prdWorkspaceState: current,
        acGenerationResult: result,
      })
      setSaveState('saved')
      setAcPhase(null)
      await navigate({
        to: '/projects/$projectId/ac',
        params: { projectId: project.id },
      })
    } catch (err) {
      if (err instanceof AcGenerationError) {
        if (err.code === 'cancelled') {
          setAcPhase(null)
          return
        }
        if (err.code === 'insufficient-usage') {
          setAcPhase({
            status: 'insufficient-usage',
            message: err.message,
            canUpgrade: err.canUpgrade,
          })
          return
        }
        if (err.code === 'offline') {
          setAcPhase({ status: 'offline', message: err.message })
          return
        }
        setAcPhase({ status: 'failed', message: err.message })
        return
      }
      setAcPhase({
        status: 'failed',
        message: 'Your PRD content and revision history are preserved.',
      })
    } finally {
      if (acAbortRef.current === controller) {
        acAbortRef.current = null
      }
    }
  }, [
    acDelayMs,
    acGenerationService,
    generateAcMutation,
    navigate,
    persistStateNow,
    planTier,
    project,
    saveState,
    simulateAcOutcome,
  ])

  const handleTogglePanel = useCallback((panel: Exclude<WorkspacePanelId, null>) => {
    setActivePanel((prev) => {
      const next = prev === panel ? null : panel
      if (next !== 'history') {
        setPreviewVersionId(null)
        setCompareVersionId(null)
      }
      return next
    })
  }, [])

  const handleGuardedNavigation = useCallback(
    (destinationAction: () => void) => {
      if (saveState === 'dirty' || saveState === 'error') {
        void persistStateNow(workspaceRef.current, { createManualCheckpoint: true }).then((ok) => {
          if (ok) {
            destinationAction()
          } else {
            setPendingNavConfirmation(() => destinationAction)
          }
        })
        return
      }
      destinationAction()
    },
    [persistStateNow, saveState],
  )

  const resolvedSaveIndicator: WorkspaceSaveState = !isOnline
    ? 'offline'
    : saveState === 'saving'
      ? 'saving'
      : saveState === 'error'
        ? 'error'
        : saveState === 'dirty'
          ? 'saving'
          : 'saved'

  // Determine central workspace view mode
  const activeReviewProposal = reviewProposalId
    ? (activeConversation.proposals.find((p) => p.id === reviewProposalId) ?? null)
    : null
  const previewVersion = previewVersionId
    ? (workspaceState.versions.find((v) => v.id === previewVersionId) ?? null)
    : null
  const compareVersion = compareVersionId
    ? (workspaceState.versions.find((v) => v.id === compareVersionId) ?? null)
    : null

  const proposalDiff = useMemo(() => {
    if (!activeReviewProposal) return null
    return computePrdDiff(workspaceState.document.content, activeReviewProposal.proposedContent)
  }, [activeReviewProposal, workspaceState.document.content])

  const versionCompareDiff = useMemo(() => {
    if (!compareVersion) return null
    return computePrdDiff(compareVersion.content, workspaceState.document.content)
  }, [compareVersion, workspaceState.document.content])

  const secondaryPanel =
    activePanel === 'ai' ? (
      <AssistantPanel
        conversation={activeConversation}
        composerValue={composerValue}
        selectedContext={selectedContext}
        isGenerating={isAiGenerating}
        errorState={aiError}
        onClose={() => setActivePanel(null)}
        onNewConversation={handleNewConversation}
        onComposerChange={setComposerValue}
        onSendInstruction={(instruction) =>
          void executeAssistantInstruction({
            instruction,
            context: selectedContext,
            clearComposer: true,
          })
        }
        onTriggerQuickAction={(quickAction) => {
          const prompts: Record<PrdQuickAction, string> = {
            review: 'Review product requirements across this PRD.',
            missing: 'Find missing requirements or edge cases in this PRD.',
            improve: 'Suggest improvements for the selected PRD section.',
            scope: 'Check scope consistency between this PRD and project context.',
          }
          void executeAssistantInstruction({
            instruction: prompts[quickAction],
            quickAction,
            context: selectedContext,
          })
        }}
        onRunContextualAction={(contextualAction) => {
          const labels: Record<PrdContextualAction, string> = {
            clarity: 'Improve clarity of this selected requirement.',
            concise: 'Make this selected requirement more concise.',
            expand: 'Expand this requirement with validation and edge-case details.',
            rewrite: 'Rewrite this requirement cleanly.',
            custom: composerValue || 'Improve this section.',
          }
          void executeAssistantInstruction({
            instruction: labels[contextualAction],
            contextualAction,
            context: selectedContext,
          })
        }}
        onClearContext={() => setSelectedContext(null)}
        onStopGenerating={() => {
          aiAbortRef.current?.abort()
          setIsAiGenerating(false)
        }}
        onRetryLastRequest={() => {
          if (lastAiArgsRef.current) {
            void executeAssistantInstruction(lastAiArgsRef.current)
          }
        }}
        onDismissError={() => setAiError(null)}
        onReviewChanges={(proposalId) => {
          setPreviewVersionId(null)
          setCompareVersionId(null)
          setReviewProposalId(proposalId)
        }}
        onReviewUpdatedDocument={() => setReviewProposalId(null)}
        onRegenerateProposal={(proposal) =>
          void executeAssistantInstruction({
            instruction: proposal.instruction,
            context: selectedContext,
          })
        }
        onRetryApplyProposal={(proposalId) => void handleApplyProposal(proposalId)}
      />
    ) : activePanel === 'context' ? (
      <ProjectContextPanel
        project={project}
        onOpenFeatureCanvas={() =>
          handleGuardedNavigation(
            () =>
              void navigate({
                to: '/projects/$projectId/features',
                params: { projectId: project.id },
              }),
          )
        }
        onClose={() => setActivePanel(null)}
      />
    ) : activePanel === 'history' ? (
      <VersionHistoryPanel
        versions={workspaceState.versions}
        selectedVersionId={previewVersionId}
        onSelectCurrent={() => {
          setPreviewVersionId(null)
          setCompareVersionId(null)
        }}
        onSelectVersion={(versionId) => {
          setReviewProposalId(null)
          setCompareVersionId(null)
          setPreviewVersionId(versionId)
        }}
        onClose={() => {
          setActivePanel(null)
          setPreviewVersionId(null)
          setCompareVersionId(null)
        }}
      />
    ) : null

  const showTocPane =
    tocOpen && !activeReviewProposal && !compareVersion && !previewVersion && !acPhase

  return (
    <>
      <WorkspaceLayout
        projectName={project.name}
        activeArtifact="prd"
        hasAc={Boolean(project.acceptanceCriteriaGenerationResult)}
        acNeedsReview={Boolean(project.downstreamArtifactStatus?.acNeedsReview)}
        hasTasks={Boolean(project.taskGraphPreview)}
        tasksNeedsReview={Boolean(project.downstreamArtifactStatus?.tasksNeedsReview)}
        saveState={resolvedSaveIndicator}
        activePanel={acPhase ? null : activePanel}
        tocOpen={showTocPane}
        primaryActionLabel="Generate AC"
        primaryActionDisabled={Boolean(acPhase)}
        secondaryPanelContent={secondaryPanel}
        tocContent={
          <PrdTableOfContents
            headings={tocHeadings}
            activeSectionId={activeSectionId}
            onSelectSection={(sectionId) => {
              setActiveSectionId(sectionId)
              setScrollToSectionReq((prev) => ({ sectionId, nonce: (prev?.nonce ?? 0) + 1 }))
            }}
          />
        }
        onTogglePanel={handleTogglePanel}
        onClosePanel={() => setActivePanel(null)}
        onToggleToc={() => setTocOpen((prev) => !prev)}
        onCloseToc={() => setTocOpen(false)}
        onSelectArtifact={(artifact: WorkspaceArtifactId) => {
          if (artifact === 'prd') return
          if (artifact === 'ac') {
            if (project.acceptanceCriteriaGenerationResult) {
              handleGuardedNavigation(
                () =>
                  void navigate({
                    to: '/projects/$projectId/ac',
                    params: { projectId: project.id },
                  }),
              )
            } else {
              setNoticeToast(
                'Click "Generate AC" when your PRD is ready to create acceptance criteria.',
              )
            }
            return
          }
          setNoticeToast('Task workspace is scheduled for F16 after Acceptance Criteria.')
        }}
        onNavigateFeatureCanvas={() =>
          handleGuardedNavigation(
            () =>
              void navigate({
                to: '/projects/$projectId/features',
                params: { projectId: project.id },
              }),
          )
        }
        onNavigateTechStack={() =>
          handleGuardedNavigation(
            () =>
              void navigate({
                to: '/projects/$projectId/tech-stack',
                params: { projectId: project.id },
              }),
          )
        }
        onNavigateDiscovery={() =>
          handleGuardedNavigation(
            () =>
              void navigate({
                to: '/projects/$projectId/discovery',
                params: { projectId: project.id },
              }),
          )
        }
        onBackToProjects={() => handleGuardedNavigation(() => void navigate({ to: '/app' }))}
        onOpenExport={() => setExportOpen(true)}
        onPrimaryAction={() => void executeGenerateAc()}
        onRetrySave={() => void persistStateNow(workspaceRef.current)}
      >
        {/* Status & Sync Banners */}
        {!isOnline ? <PrdOfflineBanner /> : null}
        {saveState === 'error' ? (
          <PrdSaveErrorBanner onRetry={() => void persistStateNow(workspaceRef.current)} />
        ) : null}
        {project.acceptanceCriteriaGenerationResult &&
        project.downstreamArtifactStatus?.acNeedsReview ? (
          <DownstreamNeedsReviewBanner />
        ) : null}
        {upstreamDrift.changed && !acPhase ? (
          <UpstreamContextChangedBanner
            reasons={upstreamDrift.reasons}
            onKeepCurrentDocument={() => {
              const next = updateWorkspaceState((prev) => ({
                ...prev,
                document: {
                  ...prev.document,
                  acknowledgedContextRevision: upstreamDrift.latestContextRevision,
                },
              }))
              void persistStateNow(next)
            }}
            onReviewChanges={() => {
              setActivePanel('ai')
              void executeAssistantInstruction({
                instruction: `Review upstream project context updates (${upstreamDrift.reasons.join('; ')}) and propose updates to this PRD.`,
              })
            }}
          />
        ) : null}

        {noticeToast ? (
          <div
            role="status"
            className="flex items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-1.5 text-[12px] text-foreground-secondary"
          >
            <span>{noticeToast}</span>
            <button
              type="button"
              onClick={() => setNoticeToast(null)}
              className="text-foreground underline underline-offset-2"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Active Center View */}
        {acPhase ? (
          <AcGenerationStageView
            phase={acPhase}
            onCancel={() => {
              setAcPhase({ status: 'cancelling' })
              acAbortRef.current?.abort()
            }}
            onRetry={() => void executeGenerateAc()}
            onBackToPrd={() => setAcPhase(null)}
          />
        ) : activeReviewProposal && proposalDiff ? (
          <DiffReviewSurface
            mode="proposal"
            proposal={activeReviewProposal}
            diff={proposalDiff}
            isOutdated={
              activeReviewProposal.status === 'outdated' ||
              activeReviewProposal.baseRevision !== workspaceState.document.documentRevision
            }
            isApplying={isApplyingProposal}
            onClose={() => setReviewProposalId(null)}
            onDiscard={handleDiscardProposal}
            onApply={(pid) => void handleApplyProposal(pid)}
            onRegenerate={(prop) => {
              setReviewProposalId(null)
              setActivePanel('ai')
              void executeAssistantInstruction({
                instruction: prop.instruction,
              })
            }}
          />
        ) : compareVersion && versionCompareDiff ? (
          <DiffReviewSurface
            mode="version-comparison"
            versionLabel={formatVersionTimestamp(compareVersion.createdAt)}
            diff={versionCompareDiff}
            isRestoring={isRestoringVersion}
            onClose={() => setCompareVersionId(null)}
            onRestoreVersion={() => setRestoreTargetVersionId(compareVersion.id)}
          />
        ) : previewVersion ? (
          <HistoricalPreview
            projectName={project.name}
            version={previewVersion}
            onCompareWithCurrent={() => setCompareVersionId(previewVersion.id)}
            onRestoreVersion={() => setRestoreTargetVersionId(previewVersion.id)}
            onExitPreview={() => setPreviewVersionId(null)}
          />
        ) : (
          <PrdEditor
            projectId={project.id}
            projectName={project.name}
            documentId={workspaceState.document.id}
            documentRevision={workspaceState.document.documentRevision}
            initialContent={workspaceState.document.content}
            readOnly={false}
            tocOpen={tocOpen}
            scrollToSectionRequest={scrollToSectionReq}
            onEditorReady={(ed) => {
              editorRef.current = ed
            }}
            onDocumentChange={handleDocumentChange}
            onActiveSectionChange={setActiveSectionId}
            onOpenOutline={() => setTocOpen(true)}
            onEditWithAi={(ctx) => {
              setSelectedContext(ctx)
              setActivePanel('ai')
            }}
          />
        )}
      </WorkspaceLayout>

      <ExportPrdDialog
        open={exportOpen}
        projectName={project.name}
        getCurrentContent={() =>
          editorRef.current
            ? normalizeBlockIdentities(editorRef.current.getJSON() as PrdJsonNode)
            : workspaceRef.current.document.content
        }
        onOpenChange={setExportOpen}
        onExportComplete={onExportComplete}
      />

      <RestoreVersionDialog
        open={Boolean(restoreTargetVersionId)}
        isRestoring={isRestoringVersion}
        errorMessage={restoreError}
        onOpenChange={(open) => {
          if (!open) {
            setRestoreTargetVersionId(null)
            setRestoreError(null)
          }
        }}
        onConfirmRestore={() => void handleConfirmRestore()}
      />

      {/* Pending Unsaved Navigation Recovery Dialog when persistence unavailable */}
      <Dialog
        open={Boolean(pendingNavConfirmation)}
        onOpenChange={(open) => {
          if (!open) setPendingNavConfirmation(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Leave without saving latest edits?</DialogTitle>
            <DialogDescription>
              We couldn&apos;t save your latest edits right now. Stay in the PRD to retry saving, or
              leave and return later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPendingNavConfirmation(null)}
            >
              Stay on PRD
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const actFn = pendingNavConfirmation
                setPendingNavConfirmation(null)
                actFn?.()
              }}
            >
              Leave anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function PrdWorkspacePage({
  projectId,
  targetSectionId,
  projectService = mockProjectService,
  assistantService = mockPrdAssistantService,
  acGenerationService = mockAcceptanceCriteriaGenerationService,
  assistantDelayMs,
  acDelayMs,
  simulateAssistantOutcome,
  simulateAcOutcome,
  planTier,
  onExportComplete,
}: PrdWorkspacePageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const effectivePlan = planTier ?? 'free'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)

  const project = projectQuery.data ?? null

  const initResult = useMemo(() => {
    if (!project) return null
    return initializePrdWorkspaceFromProject(project)
  }, [project])

  if (projectQuery.isLoading && !project) {
    return <DocumentLoadingSkeleton />
  }

  if (projectQuery.isError) {
    return (
      <PrdLoadFailureCard
        message={
          projectQuery.error.message || "We couldn't load this document. Your project data is safe."
        }
        onRetry={() => void projectQuery.refetch()}
      />
    )
  }

  if (!project) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <MissingDraftRecoveryCard projectId={projectId} />
      </div>
    )
  }

  if (project.lifecycle === 'archived') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center text-foreground">
        <h1 className="text-[18px] font-medium">{project.name} is archived</h1>
        <p className="mt-1.5 max-w-[420px] text-[13px] text-foreground-secondary">
          Restore this project from Archived projects before editing its PRD workspace.
        </p>
        <div className="mt-5 flex gap-2.5">
          <Link to="/app/archived" className={getButtonClassName({ variant: 'primary' })}>
            Open Archived projects
          </Link>
          <Link to="/app" className={getButtonClassName({ variant: 'secondary' })}>
            Back to All projects
          </Link>
        </div>
      </div>
    )
  }

  if (!initResult || !initResult.ok) {
    return (
      <PrdLoadFailureCard
        projectName={project.name}
        message={initResult ? initResult.error : "Couldn't initialize PRD document."}
        onRetry={() => void projectQuery.refetch()}
        featureCanvasProjectId={project.id}
      />
    )
  }

  return (
    <PrdWorkspaceSession
      key={project.id}
      project={project}
      ownerId={ownerId}
      initialState={initResult.state}
      shouldPersistInitialSeed={initResult.seededNow}
      projectService={projectService}
      assistantService={assistantService}
      acGenerationService={acGenerationService}
      assistantDelayMs={assistantDelayMs}
      acDelayMs={acDelayMs}
      simulateAssistantOutcome={simulateAssistantOutcome}
      simulateAcOutcome={simulateAcOutcome}
      planTier={effectivePlan}
      targetSectionId={targetSectionId}
      onExportComplete={onExportComplete}
    />
  )
}
