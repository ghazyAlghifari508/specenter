import { useNavigate } from '@tanstack/react-router'
import { ChevronDown, ChevronRight, FileWarning, ListTree, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
import type { WorkspaceSaveState } from '@/components/layout/main-workspace/workspace-topbar'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import { Button } from '@/components/ui/button'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { ProjectContextPanel } from '@/features/prd/context/project-context-panel'
import { extractPlainText, extractTocHeadings } from '@/features/prd/domain/document-identity'
import type { PrdDocument } from '@/schemas/prd'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import {
  useCompletePrdAndGenerateAcMutation,
  useProjectQuery,
  useSaveAcWorkspaceMutation,
  useSaveTaskGenerationResultMutation,
} from '@/features/projects/hooks/use-projects'
import {
  allocateAcIdentity,
  buildHierarchyIndex,
  computeAcRevision,
  computeCoverage,
  createAcWorkspaceFromGeneration,
  createBlankCriterion,
  createConversation,
  duplicateCriterion,
  filterCriteria,
  groupCriteriaByModule,
  normalizeAcWorkspace,
  removeCriterion,
  resolveCriterionModule,
  resolveFeatureId,
  restoreAcVersion,
  serializeAcToMarkdown,
  upsertCriterion,
  validateAcWorkspace,
} from './domain/criteria'
import {
  applyAcProposal,
  compareVersionWithCurrent,
  invalidateStaleProposals,
  markProposalFailed,
} from './domain/diff'
import { detectWorkspaceDrift } from './domain/drift'
import type { AcAssistantErrorCode, AcQuickAction } from '@/services/ac-assistant'
import {
  AcAssistantError,
  type AcAssistantService,
  type SelectedAcContext,
} from '@/services/ac-assistant'
import type { AcceptanceCriteriaGenerationService } from '@/services/acceptance-criteria-generation'
import { mockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'
import { mockAcAssistantService } from '@/services/mock/ac-assistant'
import { mockProjectService } from '@/services/mock/projects'
import { mockTaskGenerationService } from '@/services/mock/task-generation'
import type { ProjectService } from '@/services/projects'
import type { TaskGenerationService } from '@/services/task-generation'
import type {
  AcFilterState,
  AcProposal,
  AcVersion,
  AcWorkspaceState,
  AcceptanceCriterion,
} from '@/schemas/ac'
import { AcAssistantPanel, type AcAssistantFailure } from './components/ac-assistant-panel'
import { AcHistoryPanel } from './components/ac-history-panel'
import {
  AcEmptyArtifactState,
  AcLoadFailureState,
  AcLoadingSkeleton,
  AcPartialGenerationState,
  AcSaveRecoveryBanner,
  TaskGenerationOverlay,
} from './components/ac-recovery-state'
import {
  CoverageReviewDialog,
  DeleteCriterionDialog,
  ExportAcDialog,
  LinkRequirementDialog,
  MoveCriterionDialog,
  RestoreVersionDialog,
  SourceRequirementDialog,
  TaskGenerationReviewDialog,
} from './components/ac-dialogs'
import { CriterionCard, type AcSourceState } from './components/criterion-card'
import { CriterionEditor } from './components/criterion-editor'
import { CriteriaFilters } from './components/criteria-filters'
import { ProposalDiffReview } from './components/proposal-diff-review'
import { RequirementsOutline, type OutlineModule } from './components/requirements-outline'
import { useMockSessionStore } from '@/stores/mock-session'

export interface AcWorkspacePageProps {
  projectId: string
  targetCriterionId?: string
  projectService?: ProjectService
  assistantService?: AcAssistantService
  acGenerationService?: AcceptanceCriteriaGenerationService
  taskGenerationService?: TaskGenerationService
  assistantDelayMs?: number
  taskGenerationDelayMs?: number
  planTier?: string
  onExportComplete?: (filename: string, markdown: string) => void
}

const CHECKPOINT_INTERVAL_MS = 60_000

interface AcWorkspaceSessionProps {
  project: ProjectRecord
  targetCriterionId?: string
  generationResult: AcceptanceCriteriaGenerationResult | null
  projectService: ProjectService
  assistantService: AcAssistantService
  acGenerationService: AcceptanceCriteriaGenerationService
  taskGenerationService: TaskGenerationService
  assistantDelayMs?: number
  taskGenerationDelayMs?: number
  planTier?: string
  onExportComplete?: (filename: string, markdown: string) => void
}

interface DraftCriterion {
  featureId: string | null
  moduleTitle: string
}

interface TaskGenerationState {
  phase: 'generating' | 'error'
  operationId: string
  message?: string
}

function createEmptyWorkspace(
  projectId: string,
  nowIso = new Date().toISOString(),
): AcWorkspaceState {
  const conversation = createConversation(projectId, nowIso)
  return normalizeAcWorkspace(
    {
      projectId,
      revision: computeAcRevision([]),
      criteria: [],
      versions: [],
      conversations: [conversation],
      activeConversationId: conversation.id,
      source: null,
      nextDisplayNumber: 1,
    },
    projectId,
    nowIso,
  )
}

function toggleInSet(current: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(current)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  return next
}

function requirementPreview(
  document: PrdDocument | null,
  sectionId: string,
): { heading: string; summary: string; state: 'current' | 'changed' | 'missing' } {
  const headings = extractTocHeadings(document?.content ?? { type: 'doc', content: [] })
  const heading = headings.find((item) => item.sectionId === sectionId)
  if (!heading) {
    return {
      heading: sectionId,
      summary: 'The source section no longer exists in this PRD.',
      state: 'missing',
    }
  }
  const content = document?.content?.content ?? []
  const start = content.findIndex(
    (node) => node.type === 'heading' && node.attrs?.blockId === sectionId,
  )
  const paragraphs: string[] = []
  if (start >= 0) {
    for (let index = start + 1; index < content.length; index += 1) {
      const node = content[index]!
      if (node.type === 'heading') {
        break
      }
      if (node.type === 'paragraph') {
        const text = extractPlainText(node).trim()
        if (text) {
          paragraphs.push(text)
        }
      }
    }
  }
  return {
    heading: heading.text,
    summary: paragraphs.join(' ') || 'No paragraph text is available for this section.',
    state: 'current',
  }
}

function AcWorkspaceSession({
  project,
  targetCriterionId,
  generationResult,
  projectService,
  assistantService,
  acGenerationService,
  taskGenerationService,
  assistantDelayMs,
  taskGenerationDelayMs,
  planTier,
  onExportComplete,
}: AcWorkspaceSessionProps) {
  const navigate = useNavigate()
  const ownerId = project.ownerId
  const saveMutation = useSaveAcWorkspaceMutation(ownerId, projectService)
  const generateAcMutation = useCompletePrdAndGenerateAcMutation(ownerId, projectService)
  const saveTaskMutation = useSaveTaskGenerationResultMutation(ownerId, projectService)

  const featureNodes = useMemo<FeatureHierarchyNode[]>(
    () => project.featureCanvasState?.nodes ?? [],
    [project.featureCanvasState?.nodes],
  )
  const document = project.prdWorkspaceState?.document ?? null

  const initialState = useMemo<AcWorkspaceState>(() => {
    if (project.acWorkspaceState) {
      return normalizeAcWorkspace(project.acWorkspaceState, project.id)
    }
    if (generationResult) {
      return createAcWorkspaceFromGeneration(project.id, generationResult, undefined, featureNodes)
    }
    return createEmptyWorkspace(project.id)
  }, [project.acWorkspaceState, project.id, generationResult, featureNodes])

  const [workspaceState, setWorkspaceState] = useState<AcWorkspaceState>(initialState)
  const workspaceRef = useRef<AcWorkspaceState>(initialState)
  const [saveState, setSaveState] = useState<WorkspaceSaveState>(
    project.acWorkspaceState ? 'saved' : 'saving',
  )
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const saveSeqRef = useRef(0)

  const [activePanel, setActivePanel] = useState<WorkspacePanelId>(null)
  const [tocOpen, setTocOpen] = useState(true)
  const [filters, setFilters] = useState<AcFilterState>(() =>
    targetCriterionId ? { query: targetCriterionId } : {},
  )
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<DraftCriterion | null>(null)
  const draftCommittingRef = useRef(false)
  const [collapsedModules, setCollapsedModules] = useState<ReadonlySet<string>>(new Set())
  const [collapsedFeatures, setCollapsedFeatures] = useState<ReadonlySet<string>>(new Set())
  const [collapsedCriteria, setCollapsedCriteria] = useState<ReadonlySet<string>>(new Set())
  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null)
  const [selectedContext, setSelectedContext] = useState<SelectedAcContext | null>(null)
  const [composerValue, setComposerValue] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [assistantError, setAssistantError] = useState<AcAssistantFailure | null>(null)
  const aiAbortRef = useRef<AbortController | null>(null)
  const requestSeqRef = useRef(0)
  const lastRequestRef = useRef<{ instruction: string; quickAction?: AcQuickAction } | null>(null)

  const [sourceRequirementId, setSourceRequirementId] = useState<string | null>(null)
  const [coverageOpen, setCoverageOpen] = useState(false)
  const [moveCriterionId, setMoveCriterionId] = useState<string | null>(null)
  const [deleteCriterionId, setDeleteCriterionId] = useState<string | null>(null)
  const [linkCriterionId, setLinkCriterionId] = useState<string | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [undoCriterion, setUndoCriterion] = useState<AcceptanceCriterion | null>(null)
  const [reviewNoticeOpen, setReviewNoticeOpen] = useState(false)
  const [reviewedCriterionIds, setReviewedCriterionIds] = useState<ReadonlySet<string>>(new Set())
  const [historyVersionId, setHistoryVersionId] = useState<string | null>(null)
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null)
  const [restoreVersionId, setRestoreVersionId] = useState<string | null>(null)
  const [applyFailureProposalId, setApplyFailureProposalId] = useState<string | null>(null)
  const [generationFailureMessage, setGenerationFailureMessage] = useState<string | null>(null)
  const [taskGeneration, setTaskGeneration] = useState<TaskGenerationState | null>(null)
  const [taskReviewOpen, setTaskReviewOpen] = useState(false)
  const taskAbortRef = useRef<AbortController | null>(null)
  const taskSeqRef = useRef(0)

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const updateState = useCallback((updater: (prev: AcWorkspaceState) => AcWorkspaceState) => {
    const next = updater(workspaceRef.current)
    workspaceRef.current = next
    setWorkspaceState(next)
    return next
  }, [])

  const persistNow = useCallback(
    async (state: AcWorkspaceState, acknowledgeReview = false): Promise<boolean> => {
      if (!isOnline) {
        setSaveState('offline')
        return false
      }
      const seq = saveSeqRef.current + 1
      saveSeqRef.current = seq
      setSaveState('saving')
      try {
        await saveMutation.mutateAsync({
          projectId: project.id,
          acWorkspaceState: state,
          acknowledgeReview,
        })
        if (saveSeqRef.current === seq) {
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

  useEffect(() => {
    if (saveState !== 'saving') {
      return undefined
    }
    const timer = window.setTimeout(() => {
      const state = workspaceRef.current
      const lastCheckpoint = state.lastManualCheckpointAt
        ? new Date(state.lastManualCheckpointAt).getTime()
        : 0
      let finalState = state
      if (state.criteria.length > 0 && Date.now() - lastCheckpoint >= CHECKPOINT_INTERVAL_MS) {
        const nowIso = new Date().toISOString()
        finalState = {
          ...state,
          lastManualCheckpointAt: nowIso,
          versions: [
            ...state.versions,
            {
              id: `acver_${project.id}_${nowIso}`,
              projectId: project.id,
              revision: state.revision,
              criteria: state.criteria.map((criterion) => ({
                ...criterion,
                additionalConditions: criterion.additionalConditions.map((condition) => ({
                  ...condition,
                })),
              })),
              source: 'manual',
              title: 'Manual criterion revisions',
              createdAt: nowIso,
              sourcePrdRevision: state.source?.sourcePrdRevision ?? null,
              sourceFeatureRevision: state.source?.sourceFeatureRevision ?? null,
              nextDisplayNumber: state.nextDisplayNumber,
            },
          ],
        }
        workspaceRef.current = finalState
        setWorkspaceState(finalState)
      }
      void persistNow(finalState)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [saveState, persistNow, project.id, workspaceState.revision])

  const applyManualUpdate = useCallback(
    (updater: (prev: AcWorkspaceState) => AcWorkspaceState) => {
      const changed = updateState(updater)
      updateState((state) => invalidateStaleProposals(state))
      setSaveState(isOnline ? 'saving' : 'offline')
      return changed
    },
    [isOnline, updateState],
  )

  const hierarchyIndex = useMemo(() => buildHierarchyIndex(featureNodes), [featureNodes])
  const requirementOptions = useMemo(() => {
    if (!document) {
      return []
    }
    return extractTocHeadings(document.content).map((heading) => ({
      id: heading.sectionId,
      label: heading.text,
    }))
  }, [document])
  const headingById = useMemo(
    () => new Map(requirementOptions.map((option) => [option.id, option.label])),
    [requirementOptions],
  )
  const validRequirementIds = useMemo(
    () => new Set(requirementOptions.map((option) => option.id)),
    [requirementOptions],
  )
  const validFeatureIds = useMemo(
    () => new Set(featureNodes.filter((node) => node.kind === 'feature').map((node) => node.id)),
    [featureNodes],
  )
  const validationIssues = useMemo(
    () => validateWorkspace(workspaceState, project.id, validFeatureIds, validRequirementIds),
    [workspaceState, project.id, validFeatureIds, validRequirementIds],
  )
  const allGroups = useMemo(
    () => groupCriteriaByModule(workspaceState.criteria, featureNodes),
    [workspaceState.criteria, featureNodes],
  )
  const filteredCriteria = useMemo(
    () => filterCriteria(workspaceState.criteria, filters, featureNodes, validRequirementIds),
    [workspaceState.criteria, filters, featureNodes, validRequirementIds],
  )
  const groups = useMemo(
    () => groupCriteriaByModule(filteredCriteria, featureNodes),
    [filteredCriteria, featureNodes],
  )
  const coverage = useMemo(
    () => computeCoverage(workspaceState.criteria, featureNodes),
    [workspaceState.criteria, featureNodes],
  )
  const drift = useMemo(
    () =>
      detectWorkspaceDrift(
        workspaceState.source,
        document,
        project.downstreamArtifactStatus?.affectedRequirementIds ?? [],
      ),
    [workspaceState.source, document, project.downstreamArtifactStatus?.affectedRequirementIds],
  )

  const nodeById = useMemo(
    () => new Map(featureNodes.map((node) => [node.id, node])),
    [featureNodes],
  )
  const outlineModules = useMemo<OutlineModule[]>(() => {
    return allGroups.map((group) => {
      const featureIds = new Set(
        group.criteria
          .map((criterion) => resolveFeatureId(criterion.featureId, hierarchyIndex))
          .filter((id): id is string => Boolean(id)),
      )
      return {
        id: group.id,
        title: group.title,
        count: group.count,
        features: [...featureIds].map((id) => ({
          id,
          title: nodeById.get(id)?.title ?? id,
          count: group.criteria.filter(
            (criterion) => resolveFeatureId(criterion.featureId, hierarchyIndex) === id,
          ).length,
        })),
      }
    })
  }, [allGroups, hierarchyIndex, nodeById])

  const moduleFilterOptions = useMemo(() => {
    const seen = new Set<string>()
    const options: Array<{ id: string; title: string }> = []
    for (const group of allGroups) {
      if (seen.has(group.title)) continue
      seen.add(group.title)
      options.push({ id: group.title, title: group.title })
    }
    return options
  }, [allGroups])

  const activeConversation =
    workspaceState.conversations.find(
      (conversation) => conversation.id === workspaceState.activeConversationId,
    ) ?? workspaceState.conversations[0]
  const reviewProposal =
    reviewProposalId && activeConversation
      ? activeConversation.proposals.find((proposal) => proposal.id === reviewProposalId)
      : undefined
  const applyFailureProposal =
    applyFailureProposalId && activeConversation
      ? activeConversation.proposals.find((proposal) => proposal.id === applyFailureProposalId)
      : undefined
  const moveCriterion = workspaceState.criteria.find(
    (criterion) => criterion.id === moveCriterionId,
  )
  const deleteCriterion = workspaceState.criteria.find(
    (criterion) => criterion.id === deleteCriterionId,
  )
  const linkCriterion = workspaceState.criteria.find(
    (criterion) => criterion.id === linkCriterionId,
  )
  const historicalVersion = workspaceState.versions.find(
    (version) => version.id === historyVersionId,
  )
  const compareVersion = workspaceState.versions.find((version) => version.id === compareVersionId)
  const restoreVersion = workspaceState.versions.find((version) => version.id === restoreVersionId)
  const compareChanges = useMemo(
    () => (compareVersion ? compareVersionWithCurrent(compareVersion, workspaceState) : []),
    [compareVersion, workspaceState],
  )

  const artifactId = `ac_${project.id}`
  const sourcePrdRevision =
    workspaceState.source?.sourcePrdRevision ??
    document?.meaningfulRevision ??
    project.acceptanceCriteriaGenerationResult?.sourcePrdRevision ??
    ''
  const sourceFeatureRevision =
    workspaceState.source?.sourceFeatureRevision ??
    project.featureCanvasState?.hierarchyRevision ??
    ''

  function sourceStateFor(criterion: AcceptanceCriterion): AcSourceState {
    if (criterion.sourceRequirementIds.length === 0) {
      return 'unlinked'
    }
    if (criterion.sourceRequirementIds.some((id) => !validRequirementIds.has(id))) {
      return 'missing'
    }
    if (
      drift.hasDrift &&
      criterion.sourceRequirementIds.some((id) =>
        (project.downstreamArtifactStatus?.affectedRequirementIds ?? []).includes(id),
      )
    ) {
      return 'changed'
    }
    if (reviewedCriterionIds.has(criterion.id)) {
      return 'valid'
    }
    return 'valid'
  }

  function handleSaveCriterion(criterion: AcceptanceCriterion) {
    applyManualUpdate((state) => upsertCriterion(state, criterion))
    setEditingId(null)
    setNotice(`${criterion.displayId || criterion.id} saved.`)
  }

  function handleSaveDraft(criterion: AcceptanceCriterion) {
    if (draftCommittingRef.current) {
      return
    }
    draftCommittingRef.current = true
    applyManualUpdate((state) => {
      const identity = allocateAcIdentity(state)
      const nowIso = new Date().toISOString()
      const committed: AcceptanceCriterion = {
        ...criterion,
        id: identity.id,
        displayId: identity.displayId,
        projectId: project.id,
        order: state.criteria.length,
        sourcePrdRevision: sourcePrdRevision || null,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      const criteria = [...state.criteria, committed]
      return { ...identity.state, criteria, revision: computeAcRevision(criteria) }
    })
    setDraft(null)
    setFilters({})
    setNotice('Criterion added.')
    draftCommittingRef.current = false
  }

  function handleAddCriterion(featureId: string | null = null) {
    const resolved = featureId ? resolveFeatureId(featureId, hierarchyIndex) : null
    const module = resolved
      ? resolveCriterionModule(
          { moduleTitle: '', featureId: resolved } as AcceptanceCriterion,
          hierarchyIndex,
        )
      : null
    const moduleTitle = module?.title ?? allGroups[0]?.title ?? 'General'
    setEditingId(null)
    setDraft({ featureId: resolved, moduleTitle })
    setFilters({})
  }

  function handleDuplicate(criterionId: string) {
    applyManualUpdate((state) => duplicateCriterion(state, criterionId))
    setNotice('Criterion duplicated.')
  }

  function handleDelete() {
    if (!deleteCriterion) {
      return
    }
    const target = deleteCriterion
    applyManualUpdate((state) => removeCriterion(state, target.id))
    setUndoCriterion(target)
    setNotice(`${target.displayId || target.id} deleted.`)
    setDeleteCriterionId(null)
  }

  function handleUndoDelete() {
    if (!undoCriterion) {
      return
    }
    applyManualUpdate((state) => upsertCriterion(state, undoCriterion))
    setUndoCriterion(null)
    setNotice(null)
  }

  function handleMove(featureId: string | null) {
    if (!moveCriterion) {
      return
    }
    applyManualUpdate((state) => upsertCriterion(state, { ...moveCriterion, featureId }))
    setMoveCriterionId(null)
    setNotice('Criterion moved.')
  }

  function handleLink(requirementId: string) {
    if (!linkCriterion) {
      return
    }
    applyManualUpdate((state) =>
      upsertCriterion(state, {
        ...linkCriterion,
        sourceRequirementIds: [...new Set([...linkCriterion.sourceRequirementIds, requirementId])],
        sourcePrdRevision: sourcePrdRevision || linkCriterion.sourcePrdRevision,
      }),
    )
    setLinkCriterionId(null)
    setNotice('Requirement linked.')
  }

  function handleEditWithAi(criterion: AcceptanceCriterion) {
    setSelectedContext({
      projectId: project.id,
      artifactId,
      criterionId: criterion.id,
      moduleTitle: criterion.moduleTitle,
      title: criterion.title,
      givenText: criterion.givenText,
      whenText: criterion.whenText,
      thenText: criterion.thenText,
      additionalConditions: criterion.additionalConditions.map((condition) => ({ ...condition })),
      featureId: criterion.featureId,
      sourceRequirementIds: [...criterion.sourceRequirementIds],
      baseRevision: workspaceRef.current.revision,
    })
    setActivePanel('ai')
    setComposerValue(
      `Improve the Given/When/Then steps for ${criterion.displayId || criterion.id}.`,
    )
  }

  const sendInstruction = useCallback(
    async (instruction: string, quickAction?: AcQuickAction) => {
      const trimmed = instruction.trim()
      if (!trimmed || !activeConversation) {
        return
      }
      const requestId = requestSeqRef.current + 1
      requestSeqRef.current = requestId
      lastRequestRef.current = { instruction: trimmed, quickAction }
      const nowIso = new Date().toISOString()
      const contextCriterionId = selectedContext?.criterionId ?? null
      setComposerValue('')
      setAssistantError(null)
      setIsGenerating(true)
      updateState((state) => ({
        ...state,
        conversations: state.conversations.map((conversation) =>
          conversation.id === activeConversation.id
            ? {
                ...conversation,
                updatedAt: nowIso,
                messages: [
                  ...conversation.messages,
                  {
                    id: `msg_${nowIso}_${requestId}_user`,
                    role: 'user' as const,
                    content: trimmed,
                    selectedContext: contextCriterionId,
                    createdAt: nowIso,
                  },
                ],
              }
            : conversation,
        ),
      }))

      const controller = new AbortController()
      aiAbortRef.current = controller
      try {
        const response = await assistantService.sendInstruction({
          project,
          workspace: workspaceRef.current,
          projectId: project.id,
          artifactId,
          baseAcRevision: workspaceRef.current.revision,
          sourcePrdRevision,
          sourceFeatureRevision,
          instruction: trimmed,
          quickAction,
          selectedContext,
          selectedCriterionIds: contextCriterionId ? [contextCriterionId] : [],
          selectedFeatureIds: selectedContext?.featureId ? [selectedContext.featureId] : [],
          planTier,
          signal: controller.signal,
          delayMs: assistantDelayMs,
        })
        if (requestId !== requestSeqRef.current || controller.signal.aborted) {
          return
        }
        const responseIso = new Date().toISOString()
        updateState((state) => ({
          ...state,
          conversations: state.conversations.map((conversation) => {
            if (conversation.id !== activeConversation.id) {
              return conversation
            }
            const proposal = response.kind === 'proposal' ? response.proposal : null
            if (
              proposal &&
              (proposal.projectId !== project.id ||
                proposal.artifactId !== artifactId ||
                proposal.baseRevision !== state.revision)
            ) {
              return conversation
            }
            return {
              ...conversation,
              updatedAt: responseIso,
              proposals: proposal
                ? [...conversation.proposals.filter((item) => item.id !== proposal.id), proposal]
                : conversation.proposals,
              messages: [
                ...conversation.messages,
                {
                  id: `msg_${responseIso}_${requestId}_assistant`,
                  role: 'assistant' as const,
                  content: response.assistantMessage,
                  selectedContext: contextCriterionId,
                  proposalId: proposal?.id ?? null,
                  createdAt: responseIso,
                },
              ],
            }
          }),
        }))
        setSaveState(isOnline ? 'saving' : 'offline')
      } catch (error) {
        if (requestId !== requestSeqRef.current) {
          return
        }
        if (error instanceof AcAssistantError && error.code === 'cancelled') {
          return
        }
        const code: AcAssistantErrorCode = error instanceof AcAssistantError ? error.code : 'failed'
        setAssistantError({
          kind: code,
          canUpgrade: error instanceof AcAssistantError ? error.canUpgrade : false,
          message: error instanceof Error ? error.message : 'Could not reach the AC assistant.',
          lastInstruction: trimmed,
        })
      } finally {
        if (requestId === requestSeqRef.current) {
          setIsGenerating(false)
          aiAbortRef.current = null
        }
      }
    },
    [
      activeConversation,
      assistantDelayMs,
      assistantService,
      artifactId,
      isOnline,
      planTier,
      project,
      selectedContext,
      sourceFeatureRevision,
      sourcePrdRevision,
      updateState,
    ],
  )

  function handleQuickAction(action: AcQuickAction) {
    const instructions: Record<AcQuickAction, string> = {
      coverage: 'Review requirement coverage gaps.',
      'edge-cases': 'Generate two validation edge cases.',
      clarity: 'Review the clarity of the acceptance criteria.',
      validation: 'Add validation scenarios for recording expenses.',
    }
    void sendInstruction(instructions[action], action)
  }

  function handleApplyProposal(proposalId: string | null = reviewProposalId) {
    if (!proposalId) {
      return
    }
    const proposal = activeConversation?.proposals.find((item) => item.id === proposalId)
    if (!proposal || proposal.status !== 'ready') {
      setNotice('This proposal can no longer be applied.')
      return
    }
    const result = applyAcProposal(workspaceRef.current, proposal, {
      validFeatureIds,
      validRequirementIds,
    })
    if (!result) {
      updateState((state) => markProposalFailed(state, proposalId))
      setApplyFailureProposalId(proposalId)
      setReviewProposalId(null)
      setNotice("Couldn't apply changes. The artifact was not modified.")
      return
    }
    updateState(() => result)
    setReviewProposalId(null)
    setApplyFailureProposalId(null)
    setSelectedContext(null)
    setNotice('Proposed changes applied.')
    setSaveState(isOnline ? 'saving' : 'offline')
  }

  function handleDiscardProposal() {
    if (!reviewProposal) {
      return
    }
    const discarded: AcProposal = { ...reviewProposal, status: 'discarded' }
    updateState((state) => ({
      ...state,
      conversations: state.conversations.map((conversation) => ({
        ...conversation,
        proposals: conversation.proposals.map((proposal) =>
          proposal.id === discarded.id ? discarded : proposal,
        ),
      })),
    }))
    setReviewProposalId(null)
    setNotice('Proposal discarded.')
    setSaveState(isOnline ? 'saving' : 'offline')
  }

  function handleRestoreVersion(version: AcVersion | null) {
    if (!version) {
      return
    }
    applyManualUpdate((state) => {
      const restored = restoreAcVersion(state, version)
      return invalidateStaleProposals(normalizeAcWorkspace(restored, state.projectId))
    })
    setRestoreVersionId(null)
    setHistoryVersionId(null)
    setCompareVersionId(null)
    setNotice('Version restored.')
  }

  async function handleGenerateFromPrd() {
    if (!document) {
      setGenerationFailureMessage('A confirmed PRD is required before generating criteria.')
      return
    }
    setGenerationFailureMessage(null)
    const controller = new AbortController()
    const operationId = `ac_op_${Date.now()}`
    try {
      const result = await acGenerationService.generateAcceptanceCriteria({
        operationId,
        project,
        document,
        planTier,
        signal: controller.signal,
        delayMs: assistantDelayMs,
      })
      if (
        result.projectId !== project.id ||
        result.sourcePrdRevision !== document.meaningfulRevision
      ) {
        throw new Error('The generated result no longer matches this project.')
      }
      await generateAcMutation.mutateAsync({
        projectId: project.id,
        prdWorkspaceState: project.prdWorkspaceState!,
        acGenerationResult: result,
      })
      setNotice('Acceptance criteria generated from the PRD.')
    } catch (error) {
      setGenerationFailureMessage(
        error instanceof Error ? error.message : 'Could not generate acceptance criteria.',
      )
    }
  }

  async function startTaskGeneration() {
    if (!document) {
      setTaskGeneration({
        phase: 'error',
        operationId: '',
        message: 'A confirmed PRD is required before generating tasks.',
      })
      return
    }
    if (
      drift.hasDrift &&
      project.downstreamArtifactStatus?.acknowledgedPrdRevision !== document.meaningfulRevision
    ) {
      setTaskReviewOpen(true)
      return
    }
    setTaskReviewOpen(false)
    await runTaskGeneration(document)
  }

  async function runTaskGeneration(activeDocument: PrdDocument) {
    const operationId = `taskgen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const requestId = taskSeqRef.current + 1
    taskSeqRef.current = requestId
    const snapshot = workspaceRef.current
    const revisions = {
      projectId: project.id,
      sourcePrdRevision: activeDocument.documentRevision,
      sourceAcRevision: snapshot.revision,
      sourceFeatureRevision: project.featureCanvasState?.hierarchyRevision ?? '',
      sourceStackRevision: project.techStackDraft?.stackRevision ?? '',
    }
    await persistNow(snapshot)
    const controller = new AbortController()
    taskAbortRef.current = controller
    setTaskGeneration({ phase: 'generating', operationId })
    try {
      const result = await taskGenerationService.generateTasks({
        project,
        workspace: snapshot,
        operationId,
        ...revisions,
        signal: controller.signal,
        delayMs: taskGenerationDelayMs,
      })
      if (
        requestId !== taskSeqRef.current ||
        controller.signal.aborted ||
        result.projectId !== project.id ||
        result.sourceAcRevision !== workspaceRef.current.revision ||
        result.sourcePrdRevision !== revisions.sourcePrdRevision
      ) {
        return
      }
      await saveTaskMutation.mutateAsync({ projectId: project.id, result })
      setTaskGeneration(null)
      await navigate({ to: '/projects/$projectId/tasks', params: { projectId: project.id } })
    } catch (error) {
      if (requestId !== taskSeqRef.current || controller.signal.aborted) {
        return
      }
      setTaskGeneration({
        phase: 'error',
        operationId,
        message: error instanceof Error ? error.message : undefined,
      })
    }
  }

  function cancelTaskGeneration() {
    taskSeqRef.current += 1
    taskAbortRef.current?.abort()
    taskAbortRef.current = null
    setTaskGeneration(null)
    setNotice('Task generation cancelled. Planning artifacts were preserved.')
  }

  function navigateToArtifact(artifact: 'prd' | 'ac' | 'tasks', sectionId?: string) {
    void navigate({
      to:
        artifact === 'prd'
          ? '/projects/$projectId/prd'
          : artifact === 'ac'
            ? '/projects/$projectId/ac'
            : '/projects/$projectId/tasks',
      params: { projectId: project.id },
      search: artifact === 'prd' && sectionId ? { section: sectionId } : {},
    })
  }

  async function handleCopyMarkdown(criterion: AcceptanceCriterion) {
    const markdown = serializeAcToMarkdown(project.name, [criterion], document, featureNodes)
    try {
      await navigator.clipboard.writeText(markdown)
      setNotice(`${criterion.displayId || criterion.id} copied as Markdown.`)
    } catch {
      setNotice('Could not access the clipboard. Export the artifact instead.')
    }
  }

  const affectedRequirementIds = project.downstreamArtifactStatus?.affectedRequirementIds ?? []
  const sourcePreview = sourceRequirementId
    ? (() => {
        const preview = requirementPreview(document, sourceRequirementId)
        const state: 'current' | 'changed' | 'missing' =
          preview.state === 'missing'
            ? 'missing'
            : affectedRequirementIds.includes(sourceRequirementId)
              ? 'changed'
              : preview.state
        return { ...preview, state }
      })()
    : null
  const sourceHeading = sourcePreview?.heading ?? sourceRequirementId ?? ''
  const driftedCriteria = workspaceState.criteria.filter((criterion) =>
    affectedRequirementIds.some((id) => criterion.sourceRequirementIds.includes(id)),
  )

  const assistantPanel = activeConversation ? (
    <AcAssistantPanel
      conversation={activeConversation}
      composerValue={composerValue}
      isGenerating={isGenerating}
      error={assistantError}
      selectedContext={selectedContext}
      onComposerChange={setComposerValue}
      onSend={(instruction) => void sendInstruction(instruction)}
      onQuickAction={handleQuickAction}
      onStop={() => {
        requestSeqRef.current += 1
        aiAbortRef.current?.abort()
        setIsGenerating(false)
      }}
      onRetry={() => {
        const last = lastRequestRef.current
        if (last) {
          void sendInstruction(last.instruction, last.quickAction)
        }
      }}
      onDismissError={() => setAssistantError(null)}
      onClearContext={() => setSelectedContext(null)}
      onClose={() => setActivePanel(null)}
      onReviewProposal={setReviewProposalId}
    />
  ) : null
  const historyPanel = (
    <AcHistoryPanel
      versions={workspaceState.versions}
      selectedVersionId={historyVersionId}
      currentRevision={workspaceState.revision}
      onSelectVersion={(versionId) => {
        setHistoryVersionId(versionId)
        setCompareVersionId(null)
      }}
      onCompare={(version) => setCompareVersionId(version.id)}
      onRestore={(version) => setRestoreVersionId(version.id)}
      onClose={() => setActivePanel(null)}
    />
  )
  const secondaryPanelContent =
    activePanel === 'ai' ? (
      assistantPanel
    ) : activePanel === 'history' ? (
      historyPanel
    ) : activePanel === 'context' ? (
      <ProjectContextPanel
        project={project}
        onOpenFeatureCanvas={() =>
          void navigate({
            to: '/projects/$projectId/features',
            params: { projectId: project.id },
          })
        }
        onClose={() => setActivePanel(null)}
      />
    ) : null

  const draftCriterion = draft
    ? createBlankCriterion(
        project.id,
        draft.moduleTitle,
        { id: 'draft', displayId: '' },
        workspaceState.criteria.length,
        sourcePrdRevision || null,
      )
    : null

  function renderCriterion(criterion: AcceptanceCriterion, options: { readOnly?: boolean } = {}) {
    const firstRequirementId = criterion.sourceRequirementIds[0] ?? null
    const requirementLabel = firstRequirementId
      ? `PRD ${headingById.get(firstRequirementId) ?? firstRequirementId}`
      : undefined
    const resolvedFeatureId = resolveFeatureId(criterion.featureId, hierarchyIndex)
    const isCollapsed = collapsedCriteria.has(criterion.id)
    const readOnly = options.readOnly === true
    return (
      <CriterionCard
        key={criterion.id}
        criterion={criterion}
        featureTitle={
          resolvedFeatureId ? (nodeById.get(resolvedFeatureId)?.title ?? undefined) : undefined
        }
        requirementLabel={requirementLabel}
        sourceState={sourceStateFor(criterion)}
        isEditing={editingId === criterion.id && !readOnly}
        collapsed={isCollapsed && !readOnly}
        readOnly={readOnly}
        onToggleCollapse={() =>
          setCollapsedCriteria((current) => toggleInSet(current, criterion.id))
        }
        onEdit={() => setEditingId(criterion.id)}
        onEditWithAi={() => handleEditWithAi(criterion)}
        onDuplicate={() => handleDuplicate(criterion.id)}
        onMoveToFeature={() => setMoveCriterionId(criterion.id)}
        onLinkRequirement={() => setLinkCriterionId(criterion.id)}
        onCopyMarkdown={() => void handleCopyMarkdown(criterion)}
        onDelete={() => setDeleteCriterionId(criterion.id)}
        onOpenRequirement={() => firstRequirementId && setSourceRequirementId(firstRequirementId)}
      >
        {editingId === criterion.id && !readOnly ? (
          <CriterionEditor
            key={`editor-${criterion.id}`}
            criterion={criterion}
            featureOptions={featureNodes
              .filter((node) => node.kind === 'feature')
              .map((node) => ({ id: node.id, title: node.title }))}
            requirementOptions={requirementOptions}
            onSave={handleSaveCriterion}
            onCancel={() => setEditingId(null)}
          />
        ) : undefined}
      </CriterionCard>
    )
  }

  function renderDraft(featureKey: string) {
    if (!draft || !draftCriterion) {
      return null
    }
    const draftResolved = draft.featureId ? resolveFeatureId(draft.featureId, hierarchyIndex) : null
    if ((draftResolved ?? 'source') !== featureKey) {
      return null
    }
    return (
      <div className="rounded-[10px] border border-accent bg-accent-soft/10 p-3">
        <p className="mb-2 text-[12px] font-medium text-foreground">
          New criterion - {draft.moduleTitle}
        </p>
        <CriterionEditor
          key={`draft-${draft.featureId ?? 'source'}-${draft.moduleTitle}`}
          criterion={{ ...draftCriterion, featureId: draft.featureId }}
          featureOptions={featureNodes
            .filter((node) => node.kind === 'feature')
            .map((node) => ({ id: node.id, title: node.title }))}
          requirementOptions={requirementOptions}
          onSave={handleSaveDraft}
          onCancel={() => {
            draftCommittingRef.current = false
            setDraft(null)
          }}
          isNew
        />
      </div>
    )
  }

  const shownCriteria = historicalVersion?.criteria ?? workspaceState.criteria
  const shownGroups = groupCriteriaByModule(shownCriteria, featureNodes)

  return (
    <WorkspaceLayout
      projectName={project.name}
      activeArtifact="ac"
      hasAc={shownCriteria.length > 0}
      acNeedsReview={Boolean(project.downstreamArtifactStatus?.acNeedsReview) || drift.hasDrift}
      hasTasks={Boolean(project.taskGenerationResult ?? project.taskGraphPreview)}
      tasksNeedsReview={Boolean(project.downstreamArtifactStatus?.tasksNeedsReview)}
      saveState={saveState}
      activePanel={activePanel}
      tocOpen={tocOpen}
      primaryActionLabel="Generate tasks"
      secondaryPanelContent={secondaryPanelContent}
      tocContent={
        <RequirementsOutline
          modules={outlineModules}
          selectedModule={filters.moduleId ?? null}
          onSelectModule={(moduleTitle) =>
            setFilters((current) => ({ ...current, moduleId: moduleTitle }))
          }
          onOpenSourceDocument={() => navigateToArtifact('prd')}
          sourceDocumentLabel={`${project.name} PRD`}
          onClose={() => setTocOpen(false)}
        />
      }
      onTogglePanel={(panel) => setActivePanel((current) => (current === panel ? null : panel))}
      onClosePanel={() => setActivePanel(null)}
      onToggleToc={() => setTocOpen((current) => !current)}
      onCloseToc={() => setTocOpen(false)}
      onSelectArtifact={(artifact) => navigateToArtifact(artifact)}
      onNavigateFeatureCanvas={() =>
        void navigate({ to: '/projects/$projectId/features', params: { projectId: project.id } })
      }
      onNavigateTechStack={() =>
        void navigate({ to: '/projects/$projectId/tech-stack', params: { projectId: project.id } })
      }
      onNavigateDiscovery={() =>
        void navigate({ to: '/projects/$projectId/discovery', params: { projectId: project.id } })
      }
      onBackToProjects={() => void navigate({ to: '/app' })}
      onOpenExport={() => setExportOpen(true)}
      onPrimaryAction={() => void startTaskGeneration()}
      onRetrySave={() => void persistNow(workspaceRef.current)}
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {saveState === 'error' ? (
          <AcSaveRecoveryBanner
            message="Couldn't save your changes. Please try again."
            operationLabel="Retry save"
            onRetry={() => void persistNow(workspaceRef.current)}
          />
        ) : null}
        {applyFailureProposal ? (
          <AcSaveRecoveryBanner
            message="Couldn't apply the proposed changes. Your artifact is unchanged."
            operationLabel="Retry apply"
            onRetry={() => handleApplyProposal(applyFailureProposal.id)}
          />
        ) : null}

        {workspaceState.partialGeneration ? (
          <AcPartialGenerationState
            generated={workspaceState.partialGeneration.generatedModuleTitles}
            missing={workspaceState.partialGeneration.missingModuleTitles}
            onAddManually={() => handleAddCriterion()}
            onRetryMissing={() => void handleGenerateFromPrd()}
          />
        ) : null}

        {!historicalVersion &&
        !compareVersion &&
        (drift.hasDrift || project.downstreamArtifactStatus?.acNeedsReview) ? (
          <div className="shrink-0 border-b border-amber-500/35 bg-amber-500/10 px-5 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[12px] text-amber-700 dark:text-amber-200">
                <FileWarning className="size-3.5" aria-hidden="true" />
                <span>
                  Requirements have changed. Some acceptance criteria may need to be updated.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReviewNoticeOpen((current) => !current)}
                className="shrink-0 rounded-[6px] border border-amber-500/40 px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-200"
              >
                Review affected criteria
              </button>
            </div>
            {reviewNoticeOpen ? (
              <div className="mt-2 rounded-[7px] border border-amber-500/25 bg-surface-elevated p-2.5">
                {driftedCriteria.length > 0 ? (
                  <ul className="space-y-1 text-[11px] text-foreground-secondary">
                    {driftedCriteria.map((criterion) => (
                      <li key={criterion.id} className="flex items-center justify-between gap-2">
                        <span>
                          {criterion.displayId || criterion.id} - {criterion.title}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setReviewedCriterionIds((current) => toggleInSet(current, criterion.id))
                          }
                          className="text-accent hover:underline"
                        >
                          {reviewedCriterionIds.has(criterion.id) ? 'Reviewed' : 'Mark reviewed'}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-foreground-secondary">
                    No criterion is linked to the changed requirements. Review the PRD section
                    mappings.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setReviewNoticeOpen(false)
                    void persistNow(workspaceRef.current, true)
                  }}
                  className="mt-2 text-[11px] font-medium text-accent hover:underline"
                >
                  Acknowledge review for this PRD revision
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {historicalVersion ? (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted px-5 py-2">
            <span className="text-[12px] font-medium text-foreground">
              Viewing a previous version (Read-only)
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCompareVersionId(historicalVersion.id)}
              >
                Compare with current
              </Button>
              <Button size="sm" onClick={() => setRestoreVersionId(historicalVersion.id)}>
                Restore this version
              </Button>
            </div>
          </div>
        ) : null}

        <header className="flex shrink-0 items-start justify-between gap-4 px-5 pb-3 pt-5">
          <div>
            <h1 className="text-[18px] font-semibold text-foreground">Acceptance criteria</h1>
            <p className="mt-0.5 text-[12px] text-foreground-secondary">
              {allGroups.length} module{allGroups.length === 1 ? '' : 's'} -{' '}
              {workspaceState.criteria.length} criteria
            </p>
            {validationIssues.some((issue) => issue.severity === 'error') ? (
              <p className="mt-1 text-[11px] text-danger-text">
                {validationIssues.filter((issue) => issue.severity === 'error').length} records need
                review. Recoverable content has been preserved.
              </p>
            ) : null}
          </div>
          {!historicalVersion ? (
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setCoverageOpen(true)}>
                <ListTree className="size-3.5" aria-hidden="true" />
                Review coverage
              </Button>
              <Button size="sm" onClick={() => handleAddCriterion()}>
                <Plus className="size-3.5" aria-hidden="true" />
                Add criterion
              </Button>
            </div>
          ) : null}
        </header>

        {!historicalVersion ? (
          <div className="shrink-0 px-5 pb-3">
            <CriteriaFilters
              filters={filters}
              modules={moduleFilterOptions}
              onChange={setFilters}
              onClear={() => setFilters({})}
            />
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-10">
          {compareVersion ? (
            <ProposalDiffReview
              changes={compareChanges}
              heading="Compare historical version with current"
              readOnly
              onClose={() => setCompareVersionId(null)}
              onRestore={() => setRestoreVersionId(compareVersion.id)}
            />
          ) : reviewProposal ? (
            <ProposalDiffReview
              proposal={reviewProposal}
              onApply={() => handleApplyProposal(reviewProposal.id)}
              onDiscard={handleDiscardProposal}
              onClose={() => setReviewProposalId(null)}
            />
          ) : workspaceState.criteria.length === 0 && !historicalVersion && !draft ? (
            <>
              <AcEmptyArtifactState
                onGenerate={() => void handleGenerateFromPrd()}
                onAddManually={() => handleAddCriterion()}
              />
              {generationFailureMessage ? (
                <p className="mt-3 text-center text-[12px] text-danger-text" role="alert">
                  {generationFailureMessage}
                </p>
              ) : null}
            </>
          ) : groups.length === 0 && !historicalVersion ? (
            <div className="mx-auto max-w-[740px]">
              {draft
                ? renderDraft(
                    draft.featureId
                      ? (resolveFeatureId(draft.featureId, hierarchyIndex) ?? 'source')
                      : 'source',
                  )
                : null}
              {!draft ? (
                <div className="rounded-[10px] border border-dashed border-border p-8 text-center">
                  <p className="text-[13px] font-medium text-foreground">No matching criteria</p>
                  <p className="mt-1 text-[12px] text-foreground-secondary">
                    Try another search or clear your filters.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-3"
                    onClick={() => setFilters({})}
                  >
                    Clear filters
                  </Button>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              {!historicalVersion && draft
                ? renderDraft(
                    draft.featureId
                      ? (resolveFeatureId(draft.featureId, hierarchyIndex) ?? 'source')
                      : 'source',
                  )
                : null}
              <div className="mx-auto max-w-[740px] space-y-5">
                {shownGroups.map((group) => {
                  const moduleCollapsed = collapsedModules.has(group.id)
                  return (
                    <section key={group.id}>
                      <div className="flex items-center justify-between border-b border-border pb-1.5">
                        <button
                          type="button"
                          aria-label={`${moduleCollapsed ? 'Expand' : 'Collapse'} ${group.title}`}
                          onClick={() =>
                            setCollapsedModules((current) => toggleInSet(current, group.id))
                          }
                          className="inline-flex items-center gap-2 text-[13px] font-medium text-foreground"
                        >
                          {moduleCollapsed ? (
                            <ChevronRight className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="size-3.5" aria-hidden="true" />
                          )}
                          {group.title}
                        </button>
                        <span className="text-[11px] text-foreground-muted">
                          {group.count} criterion{group.count === 1 ? '' : 's'}
                        </span>
                      </div>
                      {moduleCollapsed ? null : (
                        <div className="mt-2 space-y-3">
                          {(() => {
                            const byFeature = new Map<string, AcceptanceCriterion[]>()
                            for (const criterion of group.criteria) {
                              const featureId =
                                resolveFeatureId(criterion.featureId, hierarchyIndex) ?? 'source'
                              const list = byFeature.get(featureId) ?? []
                              list.push(criterion)
                              byFeature.set(featureId, list)
                            }
                            return [...byFeature.entries()].map(([featureId, criteria]) => {
                              const featureCollapsed = collapsedFeatures.has(featureId)
                              const featureTitle =
                                featureId === 'source'
                                  ? 'Source review'
                                  : (nodeById.get(featureId)?.title ?? featureId)
                              return (
                                <div key={featureId}>
                                  {featureId === 'source' && criteria.length === 0 ? null : (
                                    <button
                                      type="button"
                                      aria-label={`${featureCollapsed ? 'Expand' : 'Collapse'} ${featureTitle}`}
                                      onClick={() =>
                                        setCollapsedFeatures((current) =>
                                          toggleInSet(current, featureId),
                                        )
                                      }
                                      className="mb-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-foreground-secondary"
                                    >
                                      {featureCollapsed ? (
                                        <ChevronRight className="size-3" aria-hidden="true" />
                                      ) : (
                                        <ChevronDown className="size-3" aria-hidden="true" />
                                      )}
                                      {featureTitle}
                                    </button>
                                  )}
                                  {featureCollapsed ? null : (
                                    <div className="space-y-2.5">
                                      {criteria.map((criterion) =>
                                        renderCriterion(criterion, {
                                          readOnly: Boolean(historicalVersion),
                                        }),
                                      )}
                                    </div>
                                  )}
                                </div>
                              )
                            })
                          })()}
                        </div>
                      )}
                    </section>
                  )
                })}
              </div>
            </>
          )}
        </div>

        {notice ? (
          <div className="pointer-events-auto absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-[9px] border border-border bg-surface-elevated px-3 py-2 text-[12px] text-foreground shadow-[var(--shadow-composer)]">
            <span>{notice}</span>
            {undoCriterion ? (
              <button
                type="button"
                onClick={handleUndoDelete}
                className="font-medium text-accent hover:underline"
              >
                Undo
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => {
                setNotice(null)
                setUndoCriterion(null)
              }}
            >
              Close
            </button>
          </div>
        ) : null}
      </div>

      <SourceRequirementDialog
        open={Boolean(sourceRequirementId)}
        requirementId={sourceRequirementId}
        heading={sourceHeading}
        summary={sourcePreview?.summary ?? ''}
        state={sourcePreview?.state ?? 'missing'}
        onOpenChange={(open) => !open && setSourceRequirementId(null)}
        onOpenInPrd={() => {
          const id = sourceRequirementId
          setSourceRequirementId(null)
          navigateToArtifact(
            'prd',
            sourcePreview?.state === 'missing' ? undefined : (id ?? undefined),
          )
        }}
      />
      <CoverageReviewDialog
        key={`coverage-${coverage.uncovered.map((item) => item.featureId).join(',')}`}
        open={coverageOpen}
        coverage={coverage}
        onOpenChange={setCoverageOpen}
        onAddManually={(featureId) => {
          setCoverageOpen(false)
          handleAddCriterion(featureId)
        }}
        onGenerateMissing={() => {
          setCoverageOpen(false)
          setActivePanel('ai')
          void sendInstruction('Generate missing criteria for uncovered features.')
        }}
      />
      <MoveCriterionDialog
        key={moveCriterionId ?? 'move-none'}
        open={Boolean(moveCriterionId)}
        criterion={moveCriterion ?? null}
        features={featureNodes
          .filter((node) => node.kind === 'feature')
          .map((node) => ({ id: node.id, title: node.title }))}
        onOpenChange={(open) => !open && setMoveCriterionId(null)}
        onMove={handleMove}
      />
      <DeleteCriterionDialog
        open={Boolean(deleteCriterionId)}
        criterion={deleteCriterion ?? null}
        onOpenChange={(open) => !open && setDeleteCriterionId(null)}
        onDelete={handleDelete}
      />
      <LinkRequirementDialog
        key={linkCriterionId ?? 'link-none'}
        open={Boolean(linkCriterionId)}
        criterion={linkCriterion ?? null}
        requirements={requirementOptions}
        onOpenChange={(open) => !open && setLinkCriterionId(null)}
        onLink={handleLink}
      />
      <ExportAcDialog
        open={exportOpen}
        projectName={project.name}
        workspace={workspaceState}
        prdDocument={document}
        featureNodes={featureNodes}
        onOpenChange={setExportOpen}
        onExportComplete={onExportComplete}
      />
      <RestoreVersionDialog
        open={Boolean(restoreVersion)}
        version={restoreVersion ?? null}
        onOpenChange={(open) => !open && setRestoreVersionId(null)}
        onRestore={() => handleRestoreVersion(restoreVersion ?? null)}
      />
      <TaskGenerationReviewDialog
        open={taskReviewOpen}
        onOpenChange={setTaskReviewOpen}
        onReviewCriteria={() => {
          setTaskReviewOpen(false)
          setReviewNoticeOpen(true)
        }}
        onContinue={() => document && void runTaskGeneration(document)}
      />
      {taskGeneration ? (
        <TaskGenerationOverlay
          phase={taskGeneration.phase}
          message={taskGeneration.message}
          onCancel={cancelTaskGeneration}
          onRetry={() => void startTaskGeneration()}
          onBack={() => {
            setTaskGeneration(null)
            setNotice('Task generation stopped. Your planning artifacts are preserved.')
          }}
        />
      ) : null}
    </WorkspaceLayout>
  )
}

function validateWorkspace(
  state: AcWorkspaceState,
  projectId: string,
  featureIds: ReadonlySet<string>,
  requirementIds: ReadonlySet<string>,
) {
  return validateAcWorkspace(state, projectId, {
    validFeatureIds: featureIds,
    validRequirementIds: requirementIds,
  })
}

function AcArtifactUnavailableShell({
  project,
  document,
  projectService,
  acGenerationService,
  assistantDelayMs,
  planTier,
}: {
  project: ProjectRecord
  document: PrdDocument | null
  projectService: ProjectService
  acGenerationService: AcceptanceCriteriaGenerationService
  assistantDelayMs?: number
  planTier?: string
}) {
  const navigate = useNavigate()
  const saveMutation = useSaveAcWorkspaceMutation(project.ownerId, projectService)
  const generateAcMutation = useCompletePrdAndGenerateAcMutation(project.ownerId, projectService)
  const [isGenerating, setIsGenerating] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleGenerate() {
    if (!document) {
      setErrorMessage('A confirmed PRD is required before generating criteria.')
      return
    }
    setIsGenerating(true)
    setErrorMessage(null)
    try {
      const result = await acGenerationService.generateAcceptanceCriteria({
        operationId: `ac_op_${Date.now()}`,
        project,
        document,
        planTier,
        delayMs: assistantDelayMs,
      })
      await generateAcMutation.mutateAsync({
        projectId: project.id,
        prdWorkspaceState: project.prdWorkspaceState!,
        acGenerationResult: result,
      })
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not generate criteria.')
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <WorkspaceLayout
      projectName={project.name}
      activeArtifact="ac"
      hasAc={false}
      acNeedsReview={false}
      hasTasks={Boolean(project.taskGenerationResult ?? project.taskGraphPreview)}
      tasksNeedsReview={Boolean(project.downstreamArtifactStatus?.tasksNeedsReview)}
      saveState="saved"
      activePanel={null}
      tocOpen={false}
      primaryActionLabel="Generate tasks"
      primaryActionDisabled
      onTogglePanel={() => undefined}
      onClosePanel={() => undefined}
      onToggleToc={() => undefined}
      onCloseToc={() => undefined}
      onSelectArtifact={(artifact) =>
        void navigate({
          to:
            artifact === 'prd'
              ? '/projects/$projectId/prd'
              : artifact === 'ac'
                ? '/projects/$projectId/ac'
                : '/projects/$projectId/tasks',
          params: { projectId: project.id },
        })
      }
      onNavigateFeatureCanvas={() =>
        void navigate({ to: '/projects/$projectId/features', params: { projectId: project.id } })
      }
      onNavigateTechStack={() =>
        void navigate({ to: '/projects/$projectId/tech-stack', params: { projectId: project.id } })
      }
      onNavigateDiscovery={() =>
        void navigate({ to: '/projects/$projectId/discovery', params: { projectId: project.id } })
      }
      onBackToProjects={() => void navigate({ to: '/app' })}
      onOpenExport={() => undefined}
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-surface">
        <header className="shrink-0 px-5 pb-3 pt-5">
          <h1 className="text-[18px] font-semibold text-foreground">Acceptance criteria</h1>
        </header>
        {isGenerating ? (
          <AcLoadingSkeleton />
        ) : (
          <AcEmptyArtifactState
            onGenerate={() => void handleGenerate()}
            onAddManually={() => {
              void saveMutation
                .mutateAsync({
                  projectId: project.id,
                  acWorkspaceState: createEmptyWorkspace(project.id),
                })
                .catch(() => setErrorMessage('Could not create an empty artifact. Try again.'))
            }}
          />
        )}
        {errorMessage ? (
          <p className="pb-6 text-center text-[12px] text-danger-text" role="alert">
            {errorMessage}
          </p>
        ) : null}
      </div>
    </WorkspaceLayout>
  )
}

export function AcWorkspacePage({
  projectId,
  targetCriterionId,
  projectService = mockProjectService,
  assistantService = mockAcAssistantService,
  acGenerationService = mockAcceptanceCriteriaGenerationService,
  taskGenerationService = mockTaskGenerationService,
  assistantDelayMs,
  taskGenerationDelayMs,
  planTier,
  onExportComplete,
}: AcWorkspacePageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const project = projectQuery.data ?? null

  if (projectQuery.isLoading && !project) {
    return <AcLoadingSkeleton />
  }

  if (projectQuery.isError || (!project && !projectQuery.isLoading)) {
    return <AcLoadFailureState onRetry={() => void projectQuery.refetch()} />
  }

  if (!project) {
    return <AcLoadFailureState onRetry={() => void projectQuery.refetch()} />
  }

  if (!project.acWorkspaceState && !project.acceptanceCriteriaGenerationResult) {
    return (
      <AcArtifactUnavailableShell
        project={project}
        document={project.prdWorkspaceState?.document ?? null}
        projectService={projectService}
        acGenerationService={acGenerationService}
        assistantDelayMs={assistantDelayMs}
        planTier={planTier}
      />
    )
  }

  return (
    <AcWorkspaceSession
      key={`${project.id}:${project.acceptanceCriteriaGenerationResult?.operationId ?? 'manual'}:${project.acceptanceCriteriaGenerationResult?.sourcePrdRevision ?? project.acWorkspaceState?.revision ?? ''}`}
      project={project}
      targetCriterionId={targetCriterionId}
      generationResult={project.acceptanceCriteriaGenerationResult ?? null}
      projectService={projectService}
      assistantService={assistantService}
      acGenerationService={acGenerationService}
      taskGenerationService={taskGenerationService}
      assistantDelayMs={assistantDelayMs}
      taskGenerationDelayMs={taskGenerationDelayMs}
      planTier={planTier}
      onExportComplete={onExportComplete}
    />
  )
}
