import { Link, useNavigate } from '@tanstack/react-router'
import {
  ProjectAssistantBoundary,
  useProjectAssistant,
} from '@/features/project-assistant/project-assistant-provider'
import { ProjectAssistantWorkspacePanel } from '@/features/project-assistant/components/project-assistant-workspace-panel'
import type { ProjectAssistantArtifactTarget } from '@/schemas/project-assistant'
import type { Editor } from '@tiptap/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { WorkspaceArtifactId } from '@/components/layout/main-workspace/artifact-tabs'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import { ArtifactHistoryActions } from '@/components/layout/main-workspace/artifact-history-actions'
import {
  ArtifactVersionDiff,
  type ArtifactVersionDiffSection,
} from '@/components/layout/main-workspace/artifact-version-diff'
import { RestoreArtifactVersionDialog } from '@/components/layout/main-workspace/restore-artifact-version-dialog'
import { VersionHistoryPanel } from '@/components/layout/main-workspace/version-history-panel'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
import type { WorkspaceSaveState } from '@/components/layout/main-workspace/workspace-topbar'
import { GENERATION_STATE_VISIBILITY_DELAY_MS } from '@/components/brand'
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
import type { PrdAssistantOutcome, PrdAssistantService } from '@/services/prd-assistant'
import type { ProjectAssistantServices } from '@/features/project-assistant/domain/request-dispatcher'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { useToast } from '@/components/ui/toast'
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
import { PrdOutlinePicker, PrdTableOfContents } from './components/table-of-contents'
import { ProjectContextPanel } from './context/project-context-panel'
import { computePrdDiff, type DiffSectionItem } from './diff/document-diff'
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
import { ensureCurrentRevisionArchived, restorePrdVersion } from './domain/revision-snapshot'
import { PrdEditor } from './editor/prd-editor'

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

interface PrdWorkspaceSessionProps {
  project: ProjectRecord
  ownerId: string
  initialState: ProjectPrdWorkspaceState
  shouldPersistInitialSeed: boolean
  projectService: ProjectService
  acGenerationService: AcceptanceCriteriaGenerationService
  acDelayMs?: number
  simulateAcOutcome?: AcGenerationOutcome
  planTier: string
  onExportComplete?: (filename: string, markdown: string) => void
  targetSectionId?: string
}

function toHistoryDiffSections(sections: readonly DiffSectionItem[]): ArtifactVersionDiffSection[] {
  return sections
    .filter((section) => section.status !== 'unchanged')
    .map((section) => {
      const changes: ArtifactVersionDiffSection['changes'] = []
      let index = 0
      while (index < section.changes.length) {
        const current = section.changes[index]!
        if (current.kind === 'unchanged') {
          index += 1
          continue
        }

        const blockId = current.blockId
        const nodeType = current.nodeType
        const removed: string[] = []
        const added: string[] = []
        while (
          index < section.changes.length &&
          section.changes[index]!.kind !== 'unchanged' &&
          section.changes[index]!.blockId === blockId &&
          section.changes[index]!.nodeType === nodeType
        ) {
          const item = section.changes[index]!
          if (item.kind === 'removed') removed.push(...item.lines)
          if (item.kind === 'added') added.push(...item.lines)
          index += 1
        }

        const kind =
          removed.length > 0 && added.length > 0
            ? 'modified'
            : added.length > 0
              ? 'added'
              : 'removed'
        changes.push({
          id: `${section.sectionId}-${changes.length}`,
          kind,
          before: removed,
          after: added,
        })
      }
      return { id: section.sectionId, heading: section.heading, changes }
    })
}

function PrdWorkspaceSession({
  project,
  ownerId,
  initialState,
  shouldPersistInitialSeed,
  projectService,
  acGenerationService,
  acDelayMs,
  simulateAcOutcome,
  planTier,
  onExportComplete,
  targetSectionId,
}: PrdWorkspaceSessionProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const assistant = useProjectAssistant()
  const { activateArtifact, consumePendingReview, pendingReview, assistantOpen, setAssistantOpen } =
    assistant
  const featureTraceability = project.initialPrdHandoff?.featureTraceability
  useEffect(() => {
    void activateArtifact('prd')
  }, [activateArtifact])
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

  const [activePanel, setActivePanel] = useState<WorkspacePanelId>(null)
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
  const [selectedContext, setSelectedContext] = useState<SelectedPrdContext | null>(null)
  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null)
  const [isApplyingProposal, setIsApplyingProposal] = useState(false)
  const [previewVersionId, setPreviewVersionId] = useState<string | null>(null)
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null)
  const [restoreTargetVersionId, setRestoreTargetVersionId] = useState<string | null>(null)
  const [isRestoringVersion, setIsRestoringVersion] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const restoreInFlightRef = useRef(false)

  useEffect(() => {
    const proposalId = consumePendingReview('prd')
    if (proposalId) setReviewProposalId(proposalId)
  }, [consumePendingReview, pendingReview])

  const [exportOpen, setExportOpen] = useState(false)
  const [noticeToast, setNoticeToast] = useState<string | null>(null)
  const [acPhase, setAcPhase] = useState<AcGenerationUiPhase | null>(null)
  const [isAcGenerationVisible, setIsAcGenerationVisible] = useState(false)
  const acAbortRef = useRef<AbortController | null>(null)
  const activeAcOpIdRef = useRef<string | null>(null)
  const acGenerationVisibilityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearAcGenerationVisibilityTimer = useCallback(() => {
    if (acGenerationVisibilityTimerRef.current) {
      clearTimeout(acGenerationVisibilityTimerRef.current)
      acGenerationVisibilityTimerRef.current = null
    }
  }, [])

  useEffect(
    () => () => {
      clearAcGenerationVisibilityTimer()
      activeAcOpIdRef.current = null
      acAbortRef.current?.abort()
    },
    [clearAcGenerationVisibilityTimer],
  )

  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty' | 'error'>(
    shouldPersistInitialSeed ? 'dirty' : 'saved',
  )
  useEffect(() => {
    if (!project.prdWorkspaceState || saveState !== 'saved') return
    if (workspaceRef.current === project.prdWorkspaceState) return
    workspaceRef.current = project.prdWorkspaceState
    setWorkspaceState(project.prdWorkspaceState)
  }, [project.prdWorkspaceState, saveState])
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const saveSeqRef = useRef(0)
  const initialSeedPersistedRef = useRef(false)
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
    async (finalState: ProjectPrdWorkspaceState): Promise<boolean> => {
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

  // Debounced autosave for AI conversation and proposal state.
  useEffect(() => {
    if (!shouldPersistInitialSeed || initialSeedPersistedRef.current) return
    initialSeedPersistedRef.current = true
    void persistStateNow(workspaceRef.current)
  }, [persistStateNow, shouldPersistInitialSeed])

  useEffect(() => {
    if (saveState !== 'dirty' || restoreInFlightRef.current) {
      return undefined
    }
    const timer = window.setTimeout(() => {
      if (!restoreInFlightRef.current) {
        void persistStateNow(workspaceRef.current)
      }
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

  const tocVersion = previewVersionId
    ? workspaceState.versions.find((version) => version.id === previewVersionId)
    : undefined
  const displayedPrdContent = tocVersion?.content ?? workspaceState.document.content
  const tocHeadings = useMemo(() => extractTocHeadings(displayedPrdContent), [displayedPrdContent])

  const upstreamDrift = useMemo(
    () => detectUpstreamContextDrift(project, workspaceState.document),
    [project, workspaceState.document],
  )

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
      const withCheckpoint = ensureCurrentRevisionArchived(currentState, nowIso)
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
    if (!restoreTargetVersionId || restoreInFlightRef.current) {
      return
    }
    const targetVersion = workspaceRef.current.versions.find((v) => v.id === restoreTargetVersionId)
    if (!targetVersion) {
      setRestoreTargetVersionId(null)
      return
    }

    restoreInFlightRef.current = true
    saveSeqRef.current += 1
    setIsRestoringVersion(true)
    setRestoreError(null)
    try {
      const nextState = restorePrdVersion(workspaceRef.current, targetVersion, featureTraceability)
      if (!nextState) {
        setRestoreError("Couldn't restore this version. Please try again.")
        return
      }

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
      setActiveSectionId(extractTocHeadings(nextState.document.content)[0]?.sectionId ?? null)
      toast.add({ title: 'Version restored.', timeout: 5000 })
    } catch {
      setRestoreError("Couldn't restore this version. Please try again.")
    } finally {
      restoreInFlightRef.current = false
      setIsRestoringVersion(false)
    }
  }, [project.id, featureTraceability, restoreTargetVersionId, saveMutation, toast])

  // Acceptance Criteria Generation Transition (Sections 67-71)
  const executeGenerateAc = useCallback(async () => {
    if (activeAcOpIdRef.current) return
    if (project.acceptanceCriteriaGenerationResult) {
      await navigate({
        to: '/projects/$projectId/ac',
        params: { projectId: project.id },
      })
      return
    }
    const current = workspaceRef.current
    const controller = new AbortController()
    const opId = `ac_op_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    acAbortRef.current = controller
    activeAcOpIdRef.current = opId

    try {
      if (saveState === 'dirty') {
        await persistStateNow(current)
      }
      if (controller.signal.aborted || activeAcOpIdRef.current !== opId) return

      setIsAcGenerationVisible(false)
      clearAcGenerationVisibilityTimer()
      setAcPhase({ status: 'generating' })
      acGenerationVisibilityTimerRef.current = setTimeout(() => {
        acGenerationVisibilityTimerRef.current = null
        if (
          !controller.signal.aborted &&
          activeAcOpIdRef.current === opId &&
          acAbortRef.current === controller
        ) {
          setIsAcGenerationVisible(true)
        }
      }, GENERATION_STATE_VISIBILITY_DELAY_MS)

      const targetPrdRevision = current.document.documentRevision
      const result = await acGenerationService.generateAcceptanceCriteria({
        operationId: opId,
        project,
        document: current.document,
        planTier,
        signal: controller.signal,
        delayMs: acDelayMs,
        simulateOutcome: simulateAcOutcome,
      })

      if (controller.signal.aborted || activeAcOpIdRef.current !== opId) return
      if (result.projectId !== project.id || result.sourcePrdRevision !== targetPrdRevision) {
        setAcPhase({
          status: 'failed',
          message: 'Project requirements changed during generation. Your PRD was preserved.',
        })
        return
      }

      await generateAcMutation.mutateAsync({
        projectId: project.id,
        prdWorkspaceState: current,
        acGenerationResult: result,
      })
      if (controller.signal.aborted || activeAcOpIdRef.current !== opId) return
      setSaveState('saved')
      clearAcGenerationVisibilityTimer()
      await navigate({
        to: '/projects/$projectId/ac',
        params: { projectId: project.id },
      })
      if (activeAcOpIdRef.current === opId) setAcPhase(null)
    } catch (err) {
      if (controller.signal.aborted || activeAcOpIdRef.current !== opId) return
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
      clearAcGenerationVisibilityTimer()
      if (acAbortRef.current === controller) {
        acAbortRef.current = null
      }
      if (activeAcOpIdRef.current === opId) activeAcOpIdRef.current = null
    }
  }, [
    acDelayMs,
    acGenerationService,
    clearAcGenerationVisibilityTimer,
    generateAcMutation,
    navigate,
    persistStateNow,
    planTier,
    project,
    saveState,
    simulateAcOutcome,
  ])

  const handleTogglePanel = useCallback(
    (panel: Exclude<WorkspacePanelId, null>) => {
      if (panel === 'ai') {
        setActivePanel(null)
        setAssistantOpen(!assistantOpen)
      } else {
        setAssistantOpen(false)
        setActivePanel((prev) => (prev === panel ? null : panel))
      }
      if (panel !== 'history' || activePanel === 'history') {
        setPreviewVersionId(null)
        setCompareVersionId(null)
      }
    },
    [activePanel, assistantOpen, setAssistantOpen],
  )

  const visiblePanel: WorkspacePanelId = assistantOpen ? 'ai' : activePanel

  function navigateToArtifact(target: ProjectAssistantArtifactTarget) {
    const destination = () => {
      void navigate({
        to:
          target === 'prd'
            ? '/projects/$projectId/prd'
            : target === 'ac'
              ? '/projects/$projectId/ac'
              : '/projects/$projectId/tasks',
        params: { projectId: project.id },
      })
    }
    handleGuardedNavigation(destination)
  }

  const handleGuardedNavigation = useCallback(
    (destinationAction: () => void) => {
      if (saveState === 'dirty' || saveState === 'error') {
        void persistStateNow(workspaceRef.current).then((ok) => {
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
  const restoreTargetVersion = restoreTargetVersionId
    ? (workspaceState.versions.find((version) => version.id === restoreTargetVersionId) ?? null)
    : null

  const proposalDiff = useMemo(() => {
    if (!activeReviewProposal) return null
    return computePrdDiff(workspaceState.document.content, activeReviewProposal.proposedContent)
  }, [activeReviewProposal, workspaceState.document.content])

  const versionCompareDiff = useMemo(() => {
    if (!compareVersion) return null
    return computePrdDiff(compareVersion.content, workspaceState.document.content)
  }, [compareVersion, workspaceState.document.content])
  const versionCompareSections = useMemo(
    () => (versionCompareDiff ? toHistoryDiffSections(versionCompareDiff.changedSections) : []),
    [versionCompareDiff],
  )

  const secondaryPanel =
    visiblePanel === 'ai' ? (
      <ProjectAssistantWorkspacePanel
        artifactTarget="prd"
        selectedContext={selectedContext ? { target: 'prd', context: selectedContext } : null}
        contextLabel={
          selectedContext ? `Selected PRD section: ${selectedContext.sectionTitle}` : null
        }
        contextualActions={[
          {
            label: 'Clearer',
            action: 'clarity',
            prompt: 'Improve clarity of this selected requirement.',
          },
          {
            label: 'Concise',
            action: 'concise',
            prompt: 'Make this selected requirement more concise.',
          },
          {
            label: 'Expand',
            action: 'expand',
            prompt: 'Expand this requirement with validation and edge-case details.',
          },
          { label: 'Rewrite', action: 'rewrite', prompt: 'Rewrite this requirement cleanly.' },
        ]}
        onClearContext={() => setSelectedContext(null)}
        onTargetChange={(target) => {
          if (target !== 'prd') setSelectedContext(null)
        }}
        onReviewProposal={(proposalId) => {
          const latestState = assistant.project?.prdWorkspaceState
          if (latestState && saveState === 'saved') {
            workspaceRef.current = latestState
            setWorkspaceState(latestState)
          }
          setPreviewVersionId(null)
          setCompareVersionId(null)
          setReviewProposalId(proposalId)
        }}
        onNavigateArtifact={navigateToArtifact}
      />
    ) : visiblePanel === 'context' ? (
      <ProjectContextPanel
        project={project}
        onOpenFeatureCanvas={() =>
          handleGuardedNavigation(
            () =>
              void navigate({
                to: '/projects/$projectId/features',
                params: { projectId: project.id },
                search: { returnTo: 'prd' },
              }),
          )
        }
        onClose={() => setActivePanel(null)}
      />
    ) : visiblePanel === 'history' ? (
      <VersionHistoryPanel
        versions={workspaceState.versions.filter(
          (version) => version.revision !== workspaceState.document.documentRevision,
        )}
        selectedVersionId={previewVersionId}
        artifact="prd"
        onSelectCurrent={() => {
          setPreviewVersionId(null)
          setCompareVersionId(null)
          setActiveSectionId(
            extractTocHeadings(workspaceState.document.content)[0]?.sectionId ?? null,
          )
        }}
        onSelectVersion={(versionId) => {
          setReviewProposalId(null)
          setCompareVersionId(null)
          setPreviewVersionId(versionId)
          setActiveSectionId(
            extractTocHeadings(
              workspaceState.versions.find((version) => version.id === versionId)?.content ??
                workspaceState.document.content,
            )[0]?.sectionId ?? null,
          )
        }}
        onClose={() => {
          setActivePanel(null)
          setPreviewVersionId(null)
          setCompareVersionId(null)
        }}
      />
    ) : null

  const acGenerationContent =
    acPhase && (acPhase.status !== 'generating' || isAcGenerationVisible) ? (
      <AcGenerationStageView
        phase={acPhase}
        onRetry={() => void executeGenerateAc()}
        onBackToPrd={() => setAcPhase(null)}
      />
    ) : undefined

  const handleSelectSection = (sectionId: string) => {
    setActiveSectionId(sectionId)
    setScrollToSectionReq((prev) => ({ sectionId, nonce: (prev?.nonce ?? 0) + 1 }))
  }
  const outlineList = (
    <PrdTableOfContents
      headings={tocHeadings}
      activeSectionId={activeSectionId}
      onSelectSection={handleSelectSection}
    />
  )
  const outlinePicker = (
    <PrdOutlinePicker
      headings={tocHeadings}
      activeSectionId={activeSectionId}
      onSelectSection={handleSelectSection}
    />
  )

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
        activePanel={acGenerationContent ? null : visiblePanel}
        tocOpen={false}
        generationContent={acGenerationContent}
        primaryActionLabel={project.acceptanceCriteriaGenerationResult ? 'Open AC' : 'Generate AC'}
        primaryActionDisabled={Boolean(acPhase || previewVersion || compareVersion)}
        secondaryPanelContent={secondaryPanel}
        onTogglePanel={handleTogglePanel}
        onClosePanel={() => {
          setActivePanel(null)
          assistant.setAssistantOpen(false)
          setPreviewVersionId(null)
          setCompareVersionId(null)
        }}
        onSelectArtifact={(artifact: WorkspaceArtifactId) => {
          if (artifact === 'prd') return
          if (
            artifact === 'ac' &&
            !project.acWorkspaceState &&
            !project.acceptanceCriteriaGenerationResult
          ) {
            setNoticeToast('Generate acceptance criteria before opening this workspace.')
            return
          }
          if (
            artifact === 'tasks' &&
            !project.taskWorkspaceState &&
            !project.taskGenerationResult &&
            !project.taskGraphPreview
          ) {
            setNoticeToast('Generate implementation tasks before opening this workspace.')
            return
          }
          navigateToArtifact(artifact)
        }}
        onNavigateFeatureCanvas={() =>
          handleGuardedNavigation(
            () =>
              void navigate({
                to: '/projects/$projectId/workspace/features',
                params: { projectId: project.id },
                search: { from: 'prd' },
              }),
          )
        }
        onNavigateTechStack={() =>
          handleGuardedNavigation(
            () =>
              void navigate({
                to: '/projects/$projectId/workspace/tech-stack',
                params: { projectId: project.id },
                search: { from: 'prd' },
              }),
          )
        }
        onNavigateDiscovery={() =>
          handleGuardedNavigation(
            () =>
              void navigate({
                to: '/projects/$projectId/workspace/discovery',
                params: { projectId: project.id },
                search: { from: 'prd' },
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
              setActivePanel(null)
              assistant.setTarget('prd')
              assistant.setAssistantOpen(true)
              void assistant.submit(
                `Review upstream project context updates (${upstreamDrift.reasons.join('; ')}) and propose updates to this PRD.`,
                { target: 'prd' },
              )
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
        {activeReviewProposal && proposalDiff ? (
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
              setActivePanel(null)
              assistant.setTarget('prd')
              assistant.setAssistantOpen(true)
              void assistant.submit(prop.instruction, { target: 'prd' })
            }}
          />
        ) : compareVersion && versionCompareDiff ? (
          <ArtifactVersionDiff
            historicalLabel={compareVersion.title}
            sections={versionCompareSections}
            onClose={() => setCompareVersionId(null)}
          />
        ) : previewVersion ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <ArtifactHistoryActions
              versionTitle={previewVersion.title}
              isRestoring={isRestoringVersion}
              onCompare={() => setCompareVersionId(previewVersion.id)}
              onRestore={() => {
                setRestoreError(null)
                setRestoreTargetVersionId(previewVersion.id)
              }}
            />
            <PrdEditor
              key={previewVersion.id}
              projectId={project.id}
              projectName={project.name}
              documentId={previewVersion.documentId}
              documentRevision={previewVersion.revision}
              initialContent={previewVersion.content}
              scrollToSectionRequest={scrollToSectionReq}
              onActiveSectionChange={setActiveSectionId}
              showSelectionToolbar={false}
              tocContent={outlineList}
              outlinePicker={outlinePicker}
            />
          </div>
        ) : (
          <PrdEditor
            projectId={project.id}
            projectName={project.name}
            documentId={workspaceState.document.id}
            documentRevision={workspaceState.document.documentRevision}
            initialContent={workspaceState.document.content}
            scrollToSectionRequest={scrollToSectionReq}
            onEditorReady={(ed) => {
              editorRef.current = ed
            }}
            onActiveSectionChange={setActiveSectionId}
            onEditWithAi={(ctx) => {
              setSelectedContext(ctx)
              setActivePanel(null)
              assistant.setTarget('prd')
              assistant.setAssistantOpen(true)
            }}
            tocContent={outlineList}
            outlinePicker={outlinePicker}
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

      <RestoreArtifactVersionDialog
        open={Boolean(restoreTargetVersion)}
        artifactName="PRD"
        versionTitle={restoreTargetVersion?.title ?? ''}
        isRestoring={isRestoringVersion}
        errorMessage={restoreError}
        onOpenChange={(open) => {
          if (!open) {
            setRestoreTargetVersionId(null)
            setRestoreError(null)
          }
        }}
        onConfirm={() => void handleConfirmRestore()}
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

export function PrdWorkspacePage(props: PrdWorkspacePageProps) {
  const service = props.assistantService ?? mockPrdAssistantService
  const services: Partial<ProjectAssistantServices> = {
    prd: {
      sendInstruction: (request) =>
        service.sendInstruction({
          ...request,
          planTier: props.planTier,
          delayMs: props.assistantDelayMs,
          simulateOutcome: props.simulateAssistantOutcome,
        }),
    },
  }
  return (
    <ProjectAssistantBoundary
      projectId={props.projectId}
      projectService={props.projectService}
      services={services}
    >
      <PrdWorkspacePageContent {...props} />
    </ProjectAssistantBoundary>
  )
}

function PrdWorkspacePageContent({
  projectId,
  targetSectionId,
  projectService = mockProjectService,
  acGenerationService = mockAcceptanceCriteriaGenerationService,
  acDelayMs,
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
      acGenerationService={acGenerationService}
      acDelayMs={acDelayMs}
      simulateAcOutcome={simulateAcOutcome}
      planTier={effectivePlan}
      targetSectionId={targetSectionId}
      onExportComplete={onExportComplete}
    />
  )
}
