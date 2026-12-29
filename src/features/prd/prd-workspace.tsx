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
import {
  resolveArtifactAvailability,
  resolveDesignApplicability,
} from '@/features/projects/domain/artifact-availability'
import { projectLegacySpecContent } from '@/features/prd/domain/legacy-projection'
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
  useProjectQuery,
  useSavePrdWorkspaceMutation,
} from '@/features/projects/hooks/use-projects'
import {
  artifactIsOpenable,
  GenerationWorkflowBoundary,
  GenerationOperation,
  useGenerationWorkflow,
} from '@/features/generation/generation-workflow'
import { recoverGenerationOperations } from '@/features/generation/generation-manager'
import { SpecGenerationView } from '@/features/generation/components/generation-progress'
import type {
  PrdConversation,
  PrdJsonNode,
  PrdVersion,
  ProjectPrdWorkspaceState,
  SelectedPrdContext,
} from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import type {
  AcGenerationOutcome,
  AcceptanceCriteriaGenerationService,
} from '@/services/acceptance-criteria-generation'
import { serverPrdAssistantService } from '@/services/assistant-client'
import { serverProjectService } from '@/services/project-client'
import type { PrdAssistantOutcome, PrdAssistantService } from '@/services/prd-assistant'
import type { ProjectAssistantServices } from '@/features/project-assistant/domain/request-dispatcher'
import type { ProjectService, WorkspaceMutationIntent } from '@/services/projects'
import { useSessionStore } from '@/stores/session'
import { useToast } from '@/components/ui/toast'
import { useWorkspaceImplementationActions } from '@/features/project-handoff/hooks/use-workspace-implementation'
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
  targetSectionId?: string
}

interface PrdWorkspaceSessionProps {
  project: ProjectRecord
  ownerId: string
  initialState: ProjectPrdWorkspaceState
  shouldPersistInitialSeed: boolean
  projectService: ProjectService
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
  targetSectionId,
}: PrdWorkspaceSessionProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const assistant = useProjectAssistant()
  const generation = useGenerationWorkflow(project.id)
  const { activateArtifact, consumePendingReview, pendingReview, assistantOpen, setAssistantOpen } =
    assistant
  useEffect(() => {
    void activateArtifact('prd')
  }, [activateArtifact])
  const saveMutation = useSavePrdWorkspaceMutation(ownerId, projectService)
  // Authoritative committed-artifact availability: the single source shared with the
  // route guards and the workspace navbar.
  const artifactAvailability = resolveArtifactAvailability(project)
  const designNotApplicable = resolveDesignApplicability(project) === 'not-applicable'
  const implementationActions = useWorkspaceImplementationActions(project)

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

  const [actionError, setActionError] = useState<string | null>(null)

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

  // Persist workspace state with strict revision + sequence protection against out-of-order writes.
  // Saves are serialized; each request carries the write revision returned by the
  // previous accepted save, and the server rejects stale snapshots.
  const saveChainRef = useRef<Promise<boolean>>(Promise.resolve(true))
  const prdWriteRevisionRef = useRef(project.prdWriteRevision)
  useEffect(() => {
    if (saveState === 'saved') {
      prdWriteRevisionRef.current = project.prdWriteRevision
    }
  }, [project.prdWriteRevision, saveState])
  const persistStateNow = useCallback(
    (
      finalState: ProjectPrdWorkspaceState,
      mutation: WorkspaceMutationIntent = { kind: 'document' },
    ): Promise<boolean> => {
      const run = async (): Promise<boolean> => {
        if (!isOnline) {
          return false
        }
        const seq = saveSeqRef.current + 1
        saveSeqRef.current = seq
        const localRevisionAtCall = workspaceRef.current.document.documentRevision
        setSaveState('saving')
        try {
          const updated = await saveMutation.mutateAsync({
            projectId: project.id,
            prdWorkspaceState: finalState,
            expectedWriteRevision: prdWriteRevisionRef.current,
            mutation,
          })
          prdWriteRevisionRef.current = updated.prdWriteRevision
          if (saveSeqRef.current === seq) {
            if (workspaceRef.current.document.documentRevision === localRevisionAtCall) {
              const canonical = updated.prdWorkspaceState
              if (canonical) {
                const merged: ProjectPrdWorkspaceState = {
                  ...canonical,
                  conversations: finalState.conversations,
                  activeConversationId: finalState.activeConversationId,
                }
                workspaceRef.current = merged
                setWorkspaceState(merged)
              }
              setSaveState('saved')
            } else {
              // The user kept editing while the save was in flight. Mark the
              // newer local document dirty so the debounced autosave runs again.
              setSaveState('dirty')
            }
          }
          return true
        } catch {
          if (saveSeqRef.current === seq) {
            setSaveState('error')
          }
          return false
        }
      }
      const next = saveChainRef.current.then(run, run)
      saveChainRef.current = next.catch(() => false)
      return next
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

  // Canonical direct editing. The editor emits the full JSON document; the
  // existing autosave effect persists it through the Spec save contract with
  // reconciled section mappings, never a second persistence path.
  const handleEditorContentChange = useCallback(
    (content: PrdJsonNode) => {
      const current = workspaceRef.current
      const normalized = normalizeBlockIdentities(content)
      const documentRevision = computeContentRevision(normalized)
      if (documentRevision === current.document.documentRevision) return
      const meaningfulRevision = computeMeaningfulRequirementRevision(normalized)
      const sectionMappings = reconcileSectionMappings(
        normalized,
        current.document.sectionMappings,
        project.initialPrdHandoff?.featureTraceability,
      )
      const nowIso = new Date().toISOString()
      updateWorkspaceState((prev) => ({
        ...prev,
        document: {
          ...prev.document,
          content: normalized,
          documentRevision,
          meaningfulRevision,
          sectionMappings,
          updatedAt: nowIso,
        },
      }))
      setSaveState('dirty')
    },
    [project.initialPrdHandoff?.featureTraceability, updateWorkspaceState],
  )

  // Active conversation lookup. The shared Workspace Assistant owns Spec
  // conversations now, so the legacy PRD conversation list can legitimately be
  // empty; proposal handlers only run when a legacy conversation exists.
  const activeConversation = useMemo<PrdConversation | undefined>(() => {
    const found = workspaceState.conversations.find(
      (c) => c.id === workspaceState.activeConversationId,
    )
    return found ?? workspaceState.conversations[0]
  }, [workspaceState.activeConversationId, workspaceState.conversations])

  const tocVersion = previewVersionId
    ? workspaceState.versions.find((version) => version.id === previewVersionId)
    : undefined
  const projectedCurrentContent = useMemo(
    () => projectLegacySpecContent(workspaceState.document.content),
    [workspaceState.document.content],
  )
  const displayedPrdContent = tocVersion?.content ?? projectedCurrentContent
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
      const proposal = conv?.proposals.find((p) => p.id === proposalId)
      const currentState = workspaceRef.current
      if (!conv || !proposal) {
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
        const saved = await persistStateNow(candidateState, {
          kind: 'proposal',
          baseRevision: proposal.baseRevision,
          title: aiVersion.title,
        })
        if (!saved) {
          throw new Error('The proposed changes could not be saved.')
        }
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
      persistStateNow,
      project.id,
      project.initialPrdHandoff?.featureTraceability,
      updateWorkspaceState,
    ],
  )

  const handleDiscardProposal = useCallback(
    (proposalId: string) => {
      if (!activeConversation) {
        return
      }
      const conversationId = activeConversation.id
      const next = updateWorkspaceState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((c) =>
          c.id === conversationId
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
    [activeConversation, persistStateNow, updateWorkspaceState],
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
    setIsRestoringVersion(true)
    setRestoreError(null)
    try {
      // The canonical server restores by version id; the locally restored
      // state keeps the prototype project service (isolated tests) coherent.
      const nextState = restorePrdVersion(workspaceRef.current, targetVersion)
      if (!nextState) {
        setRestoreError("Couldn't restore this version. Please try again.")
        return
      }
      const saved = await persistStateNow(nextState, {
        kind: 'restore',
        versionId: targetVersion.id,
      })
      if (!saved) {
        setRestoreError("Couldn't restore this version. Please try again.")
        return
      }
      setRestoreTargetVersionId(null)
      setCompareVersionId(null)
      setPreviewVersionId(null)
      setActiveSectionId(
        extractTocHeadings(workspaceRef.current.document.content)[0]?.sectionId ?? null,
      )
      toast.add({ title: 'Version restored.', timeout: 5000 })
    } catch {
      setRestoreError("Couldn't restore this version. Please try again.")
    } finally {
      restoreInFlightRef.current = false
      setIsRestoringVersion(false)
    }
  }, [restoreTargetVersionId, persistStateNow, toast])

  // Acceptance Criteria Generation Transition (Sections 67-71): persist the
  // current Spec first, then open the AC workspace immediately while the
  // shared generation controller runs and commits the result.
  const executeGenerateAc = useCallback(async () => {
    if (generation.isActive('ac')) {
      await navigate({
        to: '/projects/$projectId/ac',
        params: { projectId: project.id },
      })
      return
    }
    if (resolveArtifactAvailability(project).ac) {
      await navigate({
        to: '/projects/$projectId/ac',
        params: { projectId: project.id },
      })
      return
    }
    const current = workspaceRef.current
    setActionError(null)
    if (saveState !== 'saved' || !isOnline) {
      const saved = await persistStateNow(current)
      if (!saved) {
        setActionError(
          "Your Spec couldn't be saved, so acceptance criteria generation did not start. Retry saving and try again.",
        )
        return
      }
    }
    const started = generation.startAcGeneration({ project, prdWorkspaceState: current })
    if (!started.ok) {
      setActionError(started.error ?? "Couldn't start acceptance criteria generation.")
      return
    }
    await navigate({
      to: '/projects/$projectId/ac',
      params: { projectId: project.id },
    })
  }, [generation, isOnline, navigate, persistStateNow, project, saveState])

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
              : target === 'design'
                ? '/projects/$projectId/design'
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
  const activeReviewProposal =
    reviewProposalId && activeConversation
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
          selectedContext ? `Selected Spec section: ${selectedContext.sectionTitle}` : null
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
        hasAc={artifactIsOpenable('ac', artifactAvailability.ac, generation.operations)}
        acNeedsReview={Boolean(project.downstreamArtifactStatus?.acNeedsReview)}
        hasDesign={artifactIsOpenable('design', artifactAvailability.design, generation.operations)}
        designNotApplicable={designNotApplicable}
        hasTasks={artifactIsOpenable('tasks', artifactAvailability.tasks, generation.operations)}
        tasksNeedsReview={Boolean(project.downstreamArtifactStatus?.tasksNeedsReview)}
        saveState={resolvedSaveIndicator}
        activePanel={visiblePanel}
        implementationEntitled={implementationActions.implementationEntitled}
        implementationAccessLoading={implementationActions.implementationAccessLoading}
        implementationTriggerRef={implementationActions.implementationTriggerRef}
        exportPending={implementationActions.exportPending}
        primaryActionDisabled={Boolean(
          generation.isActive('ac') || previewVersion || compareVersion,
        )}
        secondaryPanelContent={secondaryPanel}
        onTogglePanel={handleTogglePanel}
        onClosePanel={() => {
          setActivePanel(null)
          assistant.setAssistantOpen(false)
          setPreviewVersionId(null)
          setCompareVersionId(null)
        }}
        onSelectArtifact={(artifact: WorkspaceArtifactId) => {
          // Locked tabs are genuinely disabled; this guard only protects against a
          // stale callback and never announces the unavailable artifact.
          if (artifact === 'prd') return
          const openable =
            artifactAvailability[artifact] || Boolean(generation.operations[artifact])
          if (!openable) return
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
        onOpenExport={implementationActions.exportProjectZip}
        onImplementWithAI={implementationActions.openImplementationPrompt}
        onPrimaryAction={() => void executeGenerateAc()}
        onRetrySave={() => void persistStateNow(workspaceRef.current)}
      >
        {/* Status & Sync Banners */}
        {!isOnline ? <PrdOfflineBanner /> : null}
        {saveState === 'error' ? (
          <PrdSaveErrorBanner onRetry={() => void persistStateNow(workspaceRef.current)} />
        ) : null}
        {actionError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/35 bg-danger-soft/25 px-4 py-2 text-[12px] text-foreground"
          >
            <span>{actionError}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[12px]"
              onClick={() => setActionError(null)}
            >
              Dismiss
            </Button>
          </div>
        ) : null}
        {project.acceptanceCriteriaGenerationResult &&
        project.downstreamArtifactStatus?.acNeedsReview ? (
          <DownstreamNeedsReviewBanner />
        ) : null}
        {upstreamDrift.changed && !generation.isActive('ac') ? (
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
                `Review upstream project context updates (${upstreamDrift.reasons.join('; ')}) and propose updates to this Spec.`,
                { target: 'prd' },
              )
            }}
          />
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
            editable
            onContentChange={handleEditorContentChange}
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

      {implementationActions.dialogs}

      <RestoreArtifactVersionDialog
        open={Boolean(restoreTargetVersion)}
        artifactName="Spec"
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
              We couldn&apos;t save your latest edits right now. Stay in the Spec to retry saving,
              or leave and return later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPendingNavConfirmation(null)}
            >
              Stay on Spec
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
  const service = props.assistantService ?? serverPrdAssistantService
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
      <GenerationWorkflowBoundary
        projectId={props.projectId}
        overrides={{
          projectService: props.projectService,
          acGenerationService: props.acGenerationService,
          acDelayMs: props.acDelayMs,
          simulateAcOutcome: props.simulateAcOutcome,
          planTier: props.planTier,
        }}
      >
        <PrdWorkspacePageContent key={props.projectId} {...props} />
      </GenerationWorkflowBoundary>
    </ProjectAssistantBoundary>
  )
}

function PrdWorkspacePageContent({
  projectId,
  targetSectionId,
  projectService = serverProjectService,
}: PrdWorkspacePageProps) {
  const user = useSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const generation = useGenerationWorkflow(projectId)
  const project = projectQuery.data ?? null
  const isCanonicalWorkspace = projectService === serverProjectService

  // Owner-scoped durable recovery of any in-flight or unaccepted Spec operation.
  // Runs before deciding whether the workspace can render, because a pending
  // operation is what keeps the Spec workspace openable.
  const recoveredProjectRef = useRef<string | null>(null)
  useEffect(() => {
    if (!isCanonicalWorkspace) return
    if (!project || recoveredProjectRef.current === project.id) return
    recoveredProjectRef.current = project.id
    void recoverGenerationOperations(project)
  }, [project, isCanonicalWorkspace])

  const initResult = useMemo(() => {
    if (!project) return null
    // Canonical Spec content comes from PostgreSQL; the P07 prototype handoff
    // document is never used as a silent Spec fallback.
    if (isCanonicalWorkspace && !project.prdWorkspaceState) return null
    return initializePrdWorkspaceFromProject(project)
  }, [project, isCanonicalWorkspace])

  if (project && !project.prdWorkspaceState && generation.hasOperation('prd')) {
    return <SpecPendingWorkspace project={project} />
  }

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
          Restore this project from Archived projects before editing its Spec workspace.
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
        message={
          initResult
            ? initResult.error
            : 'No Spec document is saved yet. Generate the Spec from the Feature Canvas to open this workspace.'
        }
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
      targetSectionId={targetSectionId}
    />
  )
}

function SpecPendingWorkspace({ project }: { project: ProjectRecord }) {
  const navigate = useNavigate()
  const assistant = useProjectAssistant()
  const [activePanel, setActivePanel] = useState<WorkspacePanelId>(null)
  const visiblePanel: WorkspacePanelId = assistant.assistantOpen ? 'ai' : activePanel

  const { activateArtifact } = assistant
  useEffect(() => {
    void activateArtifact('prd')
  }, [activateArtifact])

  const navigateToArtifact = (target: ProjectAssistantArtifactTarget) => {
    void navigate({
      to:
        target === 'prd'
          ? '/projects/$projectId/prd'
          : target === 'ac'
            ? '/projects/$projectId/ac'
            : target === 'design'
              ? '/projects/$projectId/design'
              : '/projects/$projectId/tasks',
      params: { projectId: project.id },
    })
  }

  return (
    <WorkspaceLayout
      projectName={project.name}
      activeArtifact="prd"
      hasAc={false}
      acNeedsReview={false}
      hasDesign={false}
      designNotApplicable={false}
      hasTasks={false}
      tasksNeedsReview={false}
      saveState="saved"
      implementationEntitled={false}
      activePanel={visiblePanel}
      primaryActionDisabled
      secondaryPanelContent={
        visiblePanel === 'ai' ? (
          <ProjectAssistantWorkspacePanel
            artifactTarget="prd"
            selectedContext={null}
            onClearContext={() => assistant.clearSelectedContext()}
            onReviewProposal={() => undefined}
            onNavigateArtifact={navigateToArtifact}
          />
        ) : null
      }
      onTogglePanel={(panel) => {
        if (panel === 'ai') {
          setActivePanel(null)
          assistant.setAssistantOpen(!assistant.assistantOpen)
        } else {
          assistant.setAssistantOpen(false)
          setActivePanel((current) => (current === panel ? null : panel))
        }
      }}
      onClosePanel={() => {
        setActivePanel(null)
        assistant.setAssistantOpen(false)
      }}
      onSelectArtifact={() => undefined}
      onNavigateFeatureCanvas={() =>
        void navigate({ to: '/projects/$projectId/features', params: { projectId: project.id } })
      }
      onNavigateTechStack={() =>
        void navigate({
          to: '/projects/$projectId/workspace/tech-stack',
          params: { projectId: project.id },
          search: { from: 'prd' },
        })
      }
      onNavigateDiscovery={() =>
        void navigate({
          to: '/projects/$projectId/workspace/discovery',
          params: { projectId: project.id },
          search: { from: 'prd' },
        })
      }
      onBackToProjects={() => void navigate({ to: '/app' })}
      onOpenExport={() => undefined}
      onPrimaryAction={() => undefined}
      onRetrySave={() => undefined}
    >
      <GenerationOperation projectId={project.id} target="prd">
        {(operation) => <SpecGenerationView project={project} operation={operation} />}
      </GenerationOperation>
    </WorkspaceLayout>
  )
}
