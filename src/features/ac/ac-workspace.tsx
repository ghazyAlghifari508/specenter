import { useNavigate } from '@tanstack/react-router'
import { FileWarning, ListTree } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
import type { WorkspaceSaveState } from '@/components/layout/main-workspace/workspace-topbar'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import { GENERATION_STATE_VISIBILITY_DELAY_MS, GenerationState } from '@/components/brand'
import { Button } from '@/components/ui/button'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { ProjectContextPanel } from '@/features/prd/context/project-context-panel'
import {
  extractPlainText,
  extractTocHeadings,
  type ExtractedTocHeading,
} from '@/features/prd/domain/document-identity'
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
  computeAcRevision,
  computeCoverage,
  createAcWorkspaceFromGeneration,
  createConversation,
  normalizeAcWorkspace,
  restoreAcVersion,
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
import type { AcProposal, AcVersion, AcWorkspaceState, AcceptanceCriterion } from '@/schemas/ac'
import { AcAssistantPanel, type AcAssistantFailure } from './components/ac-assistant-panel'
import { AcHistoryPanel } from './components/ac-history-panel'
import {
  AcEmptyArtifactState,
  AcLoadFailureState,
  AcLoadingSkeleton,
  AcPartialGenerationState,
  AcSaveRecoveryBanner,
} from './components/ac-recovery-state'
import {
  ExportAcDialog,
  RestoreVersionDialog,
  SourceRequirementDialog,
  TaskGenerationReviewDialog,
} from './components/ac-dialogs'
import { ProposalDiffReview } from './components/proposal-diff-review'
import { PrdTableOfContents } from '@/features/prd/components/table-of-contents'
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

interface TaskGenerationState {
  phase: 'generating' | 'error'
  operationId: string
  message?: string
}

interface AcGenerationState {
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
    const startLevel = Number(content[start]?.attrs?.level ?? 2)
    for (let index = start + 1; index < content.length; index += 1) {
      const node = content[index]!
      if (node.type === 'heading' && Number(node.attrs?.level ?? 2) <= startLevel) {
        break
      }
      const text = extractPlainText(node).trim()
      if (text) {
        paragraphs.push(text)
      }
    }
  }
  return {
    heading: heading.text,
    summary: paragraphs.join('\n') || 'No paragraph text is available for this section.',
    state: 'current',
  }
}

function getPrdSectionText(document: PrdDocument | null, sectionId?: string): string {
  if (!document || !sectionId) return ''
  const preview = requirementPreview(document, sectionId)
  return preview.state === 'missing' || preview.summary.startsWith('No paragraph text')
    ? ''
    : preview.summary
}

function getAcGroupAnchor(groupId: string): string {
  return `ac-group-${groupId.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

function getAcCriterionAnchor(criterionId: string): string {
  return `ac-criterion-${criterionId.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

interface AcDocumentGroup {
  id: string
  title: string
  moduleTitle: string
  description: string
  criteria: AcceptanceCriterion[]
}

function groupCriteriaByFeature(
  criteria: readonly AcceptanceCriterion[],
  nodes: readonly FeatureHierarchyNode[],
): AcDocumentGroup[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const modules = nodes
    .filter((node) => node.kind === 'module')
    .sort((left, right) => left.order - right.order)
  const moduleOrder = new Map(modules.map((module, index) => [module.id, index]))
  const features = nodes
    .filter((node) => node.kind === 'feature')
    .sort((left, right) => {
      const leftOrder = left.parentId
        ? (moduleOrder.get(left.parentId) ?? Number.MAX_SAFE_INTEGER)
        : Number.MAX_SAFE_INTEGER
      const rightOrder = right.parentId
        ? (moduleOrder.get(right.parentId) ?? Number.MAX_SAFE_INTEGER)
        : Number.MAX_SAFE_INTEGER
      return leftOrder - rightOrder || left.order - right.order
    })
  const groups: AcDocumentGroup[] = []
  const assigned = new Set<string>()

  for (const feature of features) {
    const linked = criteria
      .filter((criterion) => criterion.featureId === feature.id)
      .sort((left, right) => left.order - right.order)
    if (linked.length === 0) continue
    for (const criterion of linked) assigned.add(criterion.id)
    const module = feature.parentId ? byId.get(feature.parentId) : undefined
    groups.push({
      id: feature.id,
      title: feature.title,
      moduleTitle: module?.kind === 'module' ? module.title : '',
      description: feature.description.trim(),
      criteria: linked,
    })
  }

  const unlinked = criteria.filter((criterion) => !assigned.has(criterion.id))
  const unlinkedGroups = new Map<string, AcceptanceCriterion[]>()
  for (const criterion of unlinked) {
    const key = criterion.moduleTitle.trim() || 'Unlinked criteria'
    const current = unlinkedGroups.get(key) ?? []
    current.push(criterion)
    unlinkedGroups.set(key, current)
  }
  for (const [title, groupedCriteria] of unlinkedGroups) {
    groups.push({
      id: `legacy-${title}`,
      title,
      moduleTitle: '',
      description: '',
      criteria: groupedCriteria.sort((left, right) => left.order - right.order),
    })
  }

  return groups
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
  const [saveState, setSaveState] = useState<WorkspaceSaveState>('saved')
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const saveSeqRef = useRef(0)

  const [activePanel, setActivePanel] = useState<WorkspacePanelId>('ai')
  const [tocOpen, setTocOpen] = useState(true)
  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null)
  const [selectedContext, setSelectedContext] = useState<SelectedAcContext | null>(null)
  const [composerValue, setComposerValue] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [assistantError, setAssistantError] = useState<AcAssistantFailure | null>(null)
  const aiAbortRef = useRef<AbortController | null>(null)
  const requestSeqRef = useRef(0)
  const lastRequestRef = useRef<{ instruction: string; quickAction?: AcQuickAction } | null>(null)

  const [sourceRequirementId, setSourceRequirementId] = useState<string | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [reviewNoticeOpen, setReviewNoticeOpen] = useState(false)
  const [reviewedCriterionIds, setReviewedCriterionIds] = useState<ReadonlySet<string>>(new Set())
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null)
  const [historyVersionId, setHistoryVersionId] = useState<string | null>(null)
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null)
  const [restoreVersionId, setRestoreVersionId] = useState<string | null>(null)
  const [applyFailureProposalId, setApplyFailureProposalId] = useState<string | null>(null)
  const [acGeneration, setAcGeneration] = useState<AcGenerationState | null>(null)
  const [taskGeneration, setTaskGeneration] = useState<TaskGenerationState | null>(null)
  const [isAcGenerationVisible, setIsAcGenerationVisible] = useState(false)
  const [isTaskGenerationVisible, setIsTaskGenerationVisible] = useState(false)
  const [taskReviewOpen, setTaskReviewOpen] = useState(false)
  const taskAbortRef = useRef<AbortController | null>(null)
  const taskSeqRef = useRef(0)
  const taskStartRef = useRef(false)
  const acAbortRef = useRef<AbortController | null>(null)
  const acGenerationVisibilityTimerRef = useRef<number | null>(null)
  const taskGenerationVisibilityTimerRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      requestSeqRef.current += 1
      taskSeqRef.current += 1
      aiAbortRef.current?.abort()
      acAbortRef.current?.abort()
      taskAbortRef.current?.abort()
      if (acGenerationVisibilityTimerRef.current) {
        clearTimeout(acGenerationVisibilityTimerRef.current)
      }
      if (taskGenerationVisibilityTimerRef.current) {
        clearTimeout(taskGenerationVisibilityTimerRef.current)
      }
    },
    [],
  )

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
      void persistNow(workspaceRef.current)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [saveState, persistNow, workspaceState.revision])

  const applyWorkspaceUpdate = useCallback(
    (updater: (prev: AcWorkspaceState) => AcWorkspaceState) => {
      const changed = updateState(updater)
      updateState((state) => invalidateStaleProposals(state))
      setSaveState(isOnline ? 'saving' : 'offline')
      return changed
    },
    [isOnline, updateState],
  )

  const requirementOptions = useMemo(() => {
    if (!document) {
      return []
    }
    return extractTocHeadings(document.content).map((heading) => ({
      id: heading.sectionId,
      label: heading.text,
    }))
  }, [document])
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
    () => groupCriteriaByFeature(workspaceState.criteria, featureNodes),
    [workspaceState.criteria, featureNodes],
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

  const tocHeadings = useMemo<ExtractedTocHeading[]>(() => {
    const headings: ExtractedTocHeading[] = [
      { sectionId: 'ac-scope', level: 2, text: 'Scope', index: 0 },
      { sectionId: 'ac-glossary', level: 2, text: 'Glossary', index: 1 },
    ]
    for (const [groupIndex, group] of allGroups.entries()) {
      headings.push({
        sectionId: getAcGroupAnchor(group.id),
        level: 2,
        text: `${groupIndex + 1}. ${group.title}`,
        index: headings.length,
      })
      for (const [criterionIndex, criterion] of group.criteria.entries()) {
        headings.push({
          sectionId: getAcCriterionAnchor(criterion.id),
          level: 3,
          text: `AC-${groupIndex + 1}.${criterionIndex + 1} ${criterion.title}`,
          index: headings.length,
        })
      }
    }
    headings.push({
      sectionId: 'ac-nfr',
      level: 2,
      text: 'Non-Functional Requirements',
      index: headings.length,
    })
    headings.push({
      sectionId: 'ac-definition-of-done',
      level: 2,
      text: 'Definition of Done',
      index: headings.length,
    })
    return headings
  }, [allGroups])

  function selectDocumentSection(sectionId: string) {
    setActiveSectionId(sectionId)
    globalThis.document
      .getElementById(sectionId)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  useEffect(() => {
    if (!targetCriterionId) return
    const anchorId = getAcCriterionAnchor(targetCriterionId)
    globalThis.document.getElementById(anchorId)?.scrollIntoView({ block: 'center' })
    setActiveSectionId(anchorId)
  }, [targetCriterionId, workspaceState.criteria.length])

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

  function handleNewConversation() {
    const createdAt = new Date().toISOString()
    const conversation = {
      ...createConversation(project.id, createdAt),
      id: `conv_ac_${project.id}_${workspaceRef.current.conversations.length + 1}_${createdAt}`,
    }
    updateState((state) => ({
      ...state,
      conversations: [...state.conversations, conversation],
      activeConversationId: conversation.id,
    }))
    setSaveState(isOnline ? 'saving' : 'offline')
  }

  function sourceStateFor(
    criterion: AcceptanceCriterion,
  ): 'valid' | 'unlinked' | 'missing' | 'changed' {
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
    if (reviewedCriterionIds.has(criterion.id)) return 'valid'
    return 'valid'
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
    applyWorkspaceUpdate((state) => {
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
      setAcGeneration({
        phase: 'error',
        operationId: '',
        message: 'A confirmed PRD is required before generating criteria.',
      })
      return
    }
    if (workspaceRef.current.criteria.length > 0 || acAbortRef.current) return
    const controller = new AbortController()
    acAbortRef.current = controller
    const operationId = `ac_op_${Date.now()}`
    setAcGeneration({ phase: 'generating', operationId })
    setIsAcGenerationVisible(false)
    if (acGenerationVisibilityTimerRef.current) {
      clearTimeout(acGenerationVisibilityTimerRef.current)
    }
    acGenerationVisibilityTimerRef.current = window.setTimeout(() => {
      acGenerationVisibilityTimerRef.current = null
      if (!controller.signal.aborted && acAbortRef.current === controller) {
        setIsAcGenerationVisible(true)
      }
    }, GENERATION_STATE_VISIBILITY_DELAY_MS)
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
        controller.signal.aborted ||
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
      if (controller.signal.aborted) return
      setAcGeneration(null)
      setIsAcGenerationVisible(false)
      setNotice('Acceptance criteria generated from the PRD.')
    } catch (error) {
      if (controller.signal.aborted) {
        setAcGeneration(null)
      } else {
        setAcGeneration({
          phase: 'error',
          operationId,
          message:
            error instanceof Error ? error.message : 'Could not generate acceptance criteria.',
        })
      }
    } finally {
      if (acGenerationVisibilityTimerRef.current) {
        clearTimeout(acGenerationVisibilityTimerRef.current)
        acGenerationVisibilityTimerRef.current = null
      }
      if (acAbortRef.current === controller) acAbortRef.current = null
    }
  }

  async function startTaskGeneration() {
    if (taskStartRef.current || taskGeneration?.phase === 'generating') return
    if (project.taskWorkspaceState || project.taskGenerationResult) {
      await navigate({ to: '/projects/$projectId/tasks', params: { projectId: project.id } })
      return
    }
    if (coverage.uncovered.length > 0) {
      setTaskGeneration({
        phase: 'error',
        operationId: '',
        message: `Add acceptance criteria linked to these confirmed features before generating tasks: ${coverage.uncovered.map((feature) => feature.title).join(', ')}.`,
      })
      return
    }
    const blockingIssues = validationIssues.filter((issue) => issue.severity === 'error')
    if (blockingIssues.length > 0) {
      setTaskGeneration({
        phase: 'error',
        operationId: '',
        message: `Acceptance criteria need repair before task generation: ${blockingIssues.map((issue) => issue.message).join(' ')}`,
      })
      return
    }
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
    if (taskStartRef.current) return
    if (project.taskWorkspaceState || project.taskGenerationResult) {
      await navigate({ to: '/projects/$projectId/tasks', params: { projectId: project.id } })
      return
    }
    taskStartRef.current = true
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
    const controller = new AbortController()
    taskAbortRef.current = controller
    setTaskGeneration({ phase: 'generating', operationId })
    setIsTaskGenerationVisible(false)
    if (taskGenerationVisibilityTimerRef.current) {
      clearTimeout(taskGenerationVisibilityTimerRef.current)
    }
    taskGenerationVisibilityTimerRef.current = window.setTimeout(() => {
      taskGenerationVisibilityTimerRef.current = null
      if (
        !controller.signal.aborted &&
        requestId === taskSeqRef.current &&
        taskAbortRef.current === controller
      ) {
        setIsTaskGenerationVisible(true)
      }
    }, GENERATION_STATE_VISIBILITY_DELAY_MS)
    try {
      const isPersisted = await persistNow(snapshot)
      if (requestId !== taskSeqRef.current || controller.signal.aborted) return
      if (!isPersisted) {
        taskStartRef.current = false
        setTaskGeneration({
          phase: 'error',
          operationId,
          message:
            'Acceptance criteria could not be saved before task generation. Retry the save, then try again.',
        })
        return
      }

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
        if (!controller.signal.aborted && requestId === taskSeqRef.current) {
          setTaskGeneration({
            phase: 'error',
            operationId,
            message:
              'The PRD or acceptance criteria changed during generation. The existing task artifact, if any, was preserved.',
          })
          taskStartRef.current = false
        }
        return
      }
      const latestProject = await projectService.getProject({ ownerId, projectId: project.id })
      if (requestId !== taskSeqRef.current || controller.signal.aborted) return
      if (latestProject?.taskWorkspaceState || latestProject?.taskGenerationResult) {
        taskStartRef.current = false
        await navigate({ to: '/projects/$projectId/tasks', params: { projectId: project.id } })
        if (requestId === taskSeqRef.current && !controller.signal.aborted) {
          setTaskGeneration(null)
          setIsTaskGenerationVisible(false)
        }
        return
      }
      await saveTaskMutation.mutateAsync({ projectId: project.id, result })
      if (requestId !== taskSeqRef.current || controller.signal.aborted) return
      taskStartRef.current = false
      await navigate({ to: '/projects/$projectId/tasks', params: { projectId: project.id } })
      if (requestId === taskSeqRef.current && !controller.signal.aborted) {
        setTaskGeneration(null)
        setIsTaskGenerationVisible(false)
      }
    } catch (error) {
      if (requestId !== taskSeqRef.current || controller.signal.aborted) {
        return
      }
      setTaskGeneration({
        phase: 'error',
        operationId,
        message: error instanceof Error ? error.message : undefined,
      })
      taskStartRef.current = false
    } finally {
      if (taskGenerationVisibilityTimerRef.current) {
        clearTimeout(taskGenerationVisibilityTimerRef.current)
        taskGenerationVisibilityTimerRef.current = null
      }
      if (taskAbortRef.current === controller) taskAbortRef.current = null
    }
  }

  function resetTaskGeneration() {
    taskSeqRef.current += 1
    taskAbortRef.current?.abort()
    taskAbortRef.current = null
    taskStartRef.current = false
    if (taskGenerationVisibilityTimerRef.current) {
      clearTimeout(taskGenerationVisibilityTimerRef.current)
      taskGenerationVisibilityTimerRef.current = null
    }
    setIsTaskGenerationVisible(false)
    setTaskGeneration(null)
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
      onNewConversation={handleNewConversation}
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

  const shownCriteria = historicalVersion?.criteria ?? workspaceState.criteria
  const shownGroups = groupCriteriaByFeature(shownCriteria, featureNodes)
  const nonFunctionalSectionId = requirementOptions.find((item) =>
    /non-functional requirements/i.test(item.label),
  )?.id
  const nonFunctionalText = getPrdSectionText(document, nonFunctionalSectionId)
  const acGenerationContent =
    acGeneration?.phase === 'generating' ? (
      isAcGenerationVisible ? (
        <GenerationState operation="acceptance-criteria" />
      ) : undefined
    ) : acGeneration ? (
      <div className="w-full max-w-[480px] py-8 text-center">
        <h1 className="text-[20px] font-medium text-foreground">
          Could not generate acceptance criteria
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-foreground-secondary" role="alert">
          {acGeneration.message ?? 'The current workspace was preserved.'}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setIsAcGenerationVisible(false)
              setAcGeneration(null)
            }}
          >
            Back to criteria
          </Button>
          <Button onClick={() => void handleGenerateFromPrd()}>Try again</Button>
        </div>
      </div>
    ) : undefined
  const taskGenerationContent =
    taskGeneration?.phase === 'generating' ? (
      isTaskGenerationVisible ? (
        <GenerationState operation="tasks" />
      ) : undefined
    ) : taskGeneration ? (
      <div className="w-full max-w-[480px] py-8 text-center">
        <h1 className="text-[20px] font-medium text-foreground">
          Could not generate implementation tasks
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-foreground-secondary">
          {taskGeneration.message ?? 'The existing planning artifacts were preserved.'}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="secondary" onClick={resetTaskGeneration}>
            Back to criteria
          </Button>
          <Button onClick={() => void startTaskGeneration()}>Try again</Button>
        </div>
      </div>
    ) : undefined
  const artifactGenerationContent = acGenerationContent ?? taskGenerationContent
  const artifactGenerationActive = artifactGenerationContent !== undefined

  return (
    <WorkspaceLayout
      projectName={project.name}
      activeArtifact="ac"
      hasAc={shownCriteria.length > 0}
      acNeedsReview={Boolean(project.downstreamArtifactStatus?.acNeedsReview) || drift.hasDrift}
      hasTasks={Boolean(
        project.taskWorkspaceState ?? project.taskGenerationResult ?? project.taskGraphPreview,
      )}
      tasksNeedsReview={Boolean(project.downstreamArtifactStatus?.tasksNeedsReview)}
      saveState={saveState}
      activePanel={artifactGenerationActive ? null : activePanel}
      tocOpen={artifactGenerationActive ? false : tocOpen}
      generationContent={artifactGenerationContent}
      primaryActionDisabled={
        !project.taskWorkspaceState &&
        !project.taskGenerationResult &&
        workspaceState.criteria.length === 0
      }
      primaryActionLabel={
        project.taskWorkspaceState || project.taskGenerationResult ? 'Open tasks' : 'Generate tasks'
      }
      secondaryPanelContent={secondaryPanelContent}
      tocContent={
        <PrdTableOfContents
          headings={tocHeadings}
          activeSectionId={activeSectionId}
          onSelectSection={selectDocumentSection}
        />
      }
      onTogglePanel={(panel) => setActivePanel((current) => (current === panel ? null : panel))}
      onClosePanel={() => setActivePanel(null)}
      onToggleToc={() => setTocOpen((current) => !current)}
      onCloseToc={() => setTocOpen(false)}
      onSelectArtifact={(artifact) => navigateToArtifact(artifact)}
      onNavigateFeatureCanvas={() =>
        void navigate({
          to: '/projects/$projectId/features',
          params: { projectId: project.id },
          search: { returnTo: 'ac' },
        })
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

        <div className="contents">
          {workspaceState.partialGeneration ? (
            <AcPartialGenerationState
              generated={workspaceState.partialGeneration.generatedModuleTitles}
              missing={workspaceState.partialGeneration.missingModuleTitles}
              onRetryMissing={() =>
                void sendInstruction(
                  `Draft acceptance criteria for these missing feature modules only: ${workspaceState.partialGeneration?.missingModuleTitles.join(', ')}. Keep the existing criteria unchanged and return the additions as a reviewable proposal.`,
                )
              }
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
                              setReviewedCriterionIds((current) =>
                                toggleInSet(current, criterion.id),
                              )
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
            <div className="shrink-0 border-b border-border bg-surface-muted px-5 py-2">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setHistoryVersionId(null)
                    setCompareVersionId(null)
                  }}
                  className="text-[12px] font-medium text-foreground-secondary hover:text-foreground"
                >
                  ← Back to current
                </button>
                <time
                  className="text-[11px] text-foreground-muted"
                  dateTime={historicalVersion.createdAt}
                >
                  {new Date(historicalVersion.createdAt).toLocaleString()}
                </time>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
                <span className="text-[12px] font-medium text-foreground">
                  {historicalVersion.title}
                </span>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setCompareVersionId(historicalVersion.id)}
                  >
                    Compare
                  </Button>
                  <Button size="sm" onClick={() => setRestoreVersionId(historicalVersion.id)}>
                    Restore
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-12">
            {!tocOpen && workspaceState.criteria.length > 0 ? (
              <div className="mx-auto flex w-full max-w-[760px] justify-end pt-3">
                <button
                  type="button"
                  aria-label="Open outline"
                  onClick={() => setTocOpen(true)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-border bg-surface-elevated px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover"
                >
                  <ListTree className="size-3.5 text-foreground-secondary" aria-hidden="true" />
                  <span>Outline</span>
                </button>
              </div>
            ) : null}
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
            ) : workspaceState.criteria.length === 0 && !historicalVersion ? (
              <AcEmptyArtifactState onGenerate={() => void handleGenerateFromPrd()} />
            ) : (
              <article className="mx-auto w-full max-w-[640px] text-foreground">
                <header className="border-b border-border pb-5 pt-8">
                  <h1 className="text-[30px] font-medium tracking-tight">
                    Acceptance Criteria — {project.name}
                  </h1>
                  <p className="mt-2 text-[13px] leading-relaxed text-foreground-secondary">
                    {getPrdSectionText(
                      document,
                      requirementOptions.find((item) => /^(scope|overview)$/i.test(item.label))?.id,
                    ) ||
                      project.description ||
                      'Criteria are mapped to confirmed project features and PRD requirements.'}
                  </p>
                </header>
                <section id="ac-scope" className="scroll-mt-5 border-b border-border py-5">
                  <h2 className="text-[18px] font-medium">Scope</h2>
                  <p className="mt-2 text-[13px] leading-relaxed text-foreground-secondary">
                    {getPrdSectionText(
                      document,
                      requirementOptions.find((item) => /^(scope|overview)$/i.test(item.label))?.id,
                    ) ||
                      project.description ||
                      'This document projects requirements linked to confirmed product features.'}
                  </p>
                </section>
                <section id="ac-glossary" className="scroll-mt-5 border-b border-border py-5">
                  <h2 className="text-[18px] font-medium">Glossary</h2>
                  <p className="mt-2 text-[13px] leading-relaxed text-foreground-secondary">
                    {getPrdSectionText(
                      document,
                      requirementOptions.find((item) => /^glossary$/i.test(item.label))?.id,
                    ) || 'No additional terms are defined in the confirmed PRD.'}
                  </p>
                </section>
                {shownGroups.map((group, groupIndex) => {
                  const sourceIds = [
                    ...new Set(
                      group.criteria.flatMap((criterion) => criterion.sourceRequirementIds),
                    ),
                  ]
                  return (
                    <section
                      key={group.id}
                      id={getAcGroupAnchor(group.id)}
                      className="scroll-mt-5 border-b border-border py-6"
                    >
                      <h2 className="text-[20px] font-medium">
                        {groupIndex + 1}. {group.title}
                      </h2>
                      {group.moduleTitle ? (
                        <p className="mt-1 text-[11px] text-foreground-muted">
                          {group.moduleTitle}
                        </p>
                      ) : null}
                      {group.description ? (
                        <p className="mt-2 text-[13px] leading-relaxed text-foreground-secondary">
                          {group.description}
                        </p>
                      ) : null}
                      {sourceIds.map((sourceId) => {
                        const preview = requirementPreview(document, sourceId)
                        return (
                          <p
                            key={sourceId}
                            className="mt-2 text-[12px] leading-relaxed text-foreground-secondary"
                          >
                            <span className="font-medium text-foreground">{preview.heading}:</span>{' '}
                            {preview.summary}{' '}
                            <button
                              type="button"
                              onClick={() => setSourceRequirementId(sourceId)}
                              className="text-accent hover:underline"
                            >
                              Source
                            </button>
                          </p>
                        )
                      })}
                      <div className="mt-4 divide-y divide-border-subtle">
                        {group.criteria.map((criterion, criterionIndex) => {
                          const displayId = `AC-${groupIndex + 1}.${criterionIndex + 1}`
                          const sourceState = sourceStateFor(criterion)
                          return (
                            <section
                              key={criterion.id}
                              id={getAcCriterionAnchor(criterion.id)}
                              data-criterion-id={criterion.id}
                              className="scroll-mt-5 py-4"
                            >
                              <h3 className="flex items-baseline gap-2 text-[15px] font-medium">
                                <span className="font-mono text-[12px] text-foreground-muted">
                                  {displayId}
                                </span>
                                <button
                                  type="button"
                                  disabled={Boolean(historicalVersion)}
                                  aria-label={`Ask AI to revise ${criterion.displayId || criterion.id}`}
                                  onClick={() => handleEditWithAi(criterion)}
                                  className="text-left hover:underline disabled:cursor-default disabled:hover:no-underline"
                                >
                                  {criterion.title}
                                </button>
                              </h3>
                              {sourceState === 'missing' || sourceState === 'changed' ? (
                                <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-200">
                                  {sourceState === 'missing'
                                    ? 'PRD source needs review.'
                                    : 'Source requirement changed.'}
                                </p>
                              ) : null}
                              <div className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-foreground-secondary">
                                <p>
                                  <strong className="font-medium text-foreground">Given</strong>{' '}
                                  {criterion.givenText}
                                </p>
                                <p>
                                  <strong className="font-medium text-foreground">When</strong>{' '}
                                  {criterion.whenText}
                                </p>
                                <p>
                                  <strong className="font-medium text-foreground">Then</strong>{' '}
                                  {criterion.thenText}
                                </p>
                                {criterion.additionalConditions.map((condition) => (
                                  <p key={condition.id}>
                                    <strong className="font-medium text-foreground">And</strong>{' '}
                                    {condition.text}
                                  </p>
                                ))}
                              </div>
                            </section>
                          )
                        })}
                      </div>
                    </section>
                  )
                })}
                <section id="ac-nfr" className="scroll-mt-5 border-b border-border py-6">
                  <h2 className="text-[20px] font-medium">Non-Functional Requirements</h2>
                  <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-foreground-secondary">
                    {nonFunctionalText ||
                      'No non-functional requirements are specified in the confirmed PRD.'}
                  </p>
                </section>
                <section id="ac-definition-of-done" className="scroll-mt-5 py-6">
                  <h2 className="text-[20px] font-medium">Definition of Done</h2>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-foreground-secondary">
                    <li>
                      Each in-scope criterion in this document passes its stated verification.
                    </li>
                    <li>
                      Feature and source requirement links remain valid for the accepted PRD
                      revision.
                    </li>
                    <li>
                      Implementation work is reviewed against the applicable project constraints.
                    </li>
                  </ul>
                </section>
              </article>
            )}
          </main>
        </div>

        {notice ? (
          <div className="pointer-events-auto absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-[9px] border border-border bg-surface-elevated px-3 py-2 text-[12px] text-foreground shadow-[var(--shadow-composer)]">
            <span>{notice}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)}>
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
        onContinue={() => {
          setTaskReviewOpen(false)
          if (document) void runTaskGeneration(document)
        }}
      />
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
