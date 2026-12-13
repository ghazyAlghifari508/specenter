import { useNavigate } from '@tanstack/react-router'
import {
  ProjectAssistantBoundary,
  useProjectAssistant,
} from '@/features/project-assistant/project-assistant-provider'
import { ProjectAssistantWorkspacePanel } from '@/features/project-assistant/components/project-assistant-workspace-panel'
import type { ProjectAssistantServices } from '@/features/project-assistant/domain/request-dispatcher'
import { FileWarning } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { WorkspacePanelId } from '@/components/layout/main-workspace/workspace-rail'
import type { WorkspaceSaveState } from '@/components/layout/main-workspace/workspace-topbar'
import { WorkspaceLayout } from '@/components/layout/main-workspace/workspace-layout'
import { ArtifactHistoryActions } from '@/components/layout/main-workspace/artifact-history-actions'
import {
  ArtifactVersionDiff,
  type ArtifactVersionDiffSection,
} from '@/components/layout/main-workspace/artifact-version-diff'
import { RestoreArtifactVersionDialog } from '@/components/layout/main-workspace/restore-artifact-version-dialog'
import { VersionHistoryPanel } from '@/components/layout/main-workspace/version-history-panel'
import { useToast } from '@/components/ui/toast'
import {
  GENERATION_STATE_VISIBILITY_DELAY_MS,
  GenerationErrorView,
  GenerationState,
} from '@/components/brand'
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
  useSaveDesignGenerationResultMutation,
  useSaveTaskGenerationResultMutation,
} from '@/features/projects/hooks/use-projects'
import { resolveWorkspacePrimaryAction } from '@/components/layout/main-workspace/workspace-actions'
import {
  resolveArtifactAvailability,
  resolveDesignApplicability,
} from '@/features/projects/domain/artifact-availability'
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
  computeAcVersionDiff,
  getAcFieldLabel,
  invalidateStaleProposals,
  markProposalFailed,
} from './domain/diff'
import { detectWorkspaceDrift } from './domain/drift'
import { type AcAssistantService, type SelectedAcContext } from '@/services/ac-assistant'
import type { AcceptanceCriteriaGenerationService } from '@/services/acceptance-criteria-generation'
import { mockAcceptanceCriteriaGenerationService } from '@/services/mock/acceptance-criteria-generation'
import { mockAcAssistantService } from '@/services/mock/ac-assistant'
import { mockProjectService } from '@/services/mock/projects'
import { mockTaskGenerationService } from '@/services/mock/task-generation'
import { mockDesignGenerationService } from '@/services/mock/design-generation'
import type { ProjectService } from '@/services/projects'
import type { DesignGenerationService } from '@/services/design-generation'
import type { TaskGenerationService } from '@/services/task-generation'
import type {
  AcChangeField,
  AcProposal,
  AcVersion,
  AcWorkspaceState,
  AcceptanceCriterion,
} from '@/schemas/ac'
import {
  AcEmptyArtifactState,
  AcLoadFailureState,
  AcLoadingSkeleton,
  AcPartialGenerationState,
  AcSaveRecoveryBanner,
} from './components/ac-recovery-state'
import { SourceRequirementDialog, TaskGenerationReviewDialog } from './components/ac-dialogs'
import { useWorkspaceImplementationActions } from '@/features/project-handoff/hooks/use-workspace-implementation'
import { ProposalDiffReview } from './components/proposal-diff-review'
import { PrdOutlinePicker, PrdTableOfContents } from '@/features/prd/components/table-of-contents'
import { PrdDocumentFrame } from '@/features/prd/components/prd-document-frame'
import { DocumentHeaderBanner } from '@/features/prd/components/document-header-banner'
import { DocumentViewport } from '@/features/prd/components/document-viewport'
import { AcBannerIllustration } from './components/ac-banner-illustration'
import { AcDocumentBlocks } from './components/ac-rich-content'
import { useMockSessionStore } from '@/stores/mock-session'

export interface AcWorkspacePageProps {
  projectId: string
  targetCriterionId?: string
  projectService?: ProjectService
  assistantService?: AcAssistantService
  acGenerationService?: AcceptanceCriteriaGenerationService
  taskGenerationService?: TaskGenerationService
  designGenerationService?: DesignGenerationService
  assistantDelayMs?: number
  taskGenerationDelayMs?: number
  designGenerationDelayMs?: number
  /** Design-page intent: start the existing task-generation controller once. */
  generateTasksOnMount?: boolean
  planTier?: string
}

interface AcWorkspaceSessionProps {
  project: ProjectRecord
  targetCriterionId?: string
  generationResult: AcceptanceCriteriaGenerationResult | null
  projectService: ProjectService
  acGenerationService: AcceptanceCriteriaGenerationService
  taskGenerationService: TaskGenerationService
  designGenerationService: DesignGenerationService
  assistantDelayMs?: number
  taskGenerationDelayMs?: number
  designGenerationDelayMs?: number
  generateTasksOnMount?: boolean
  planTier?: string
}

interface TaskGenerationState {
  phase: 'generating' | 'error'
  operationId: string
  message?: string
  /**
   * Distinguishes a precondition guard or a persistence failure from a real
   * generation failure so the error view never claims unsaved state is saved.
   */
  failureKind?: 'generation' | 'save-failed' | 'precondition'
}

interface DesignGenerationState {
  phase: 'generating' | 'error'
  operationId: string
  message?: string
  failureKind?: 'generation' | 'save-failed' | 'precondition'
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

function formatCriterionField(
  criterion: AcceptanceCriterion,
  field: AcChangeField,
  requirements: readonly { id: string; label: string }[],
  features: readonly FeatureHierarchyNode[],
): string {
  if (field === 'featureId') {
    return criterion.featureId
      ? (features.find((feature) => feature.id === criterion.featureId)?.title ??
          `Unavailable feature (${criterion.featureId})`)
      : 'No linked feature'
  }
  if (field === 'sourceRequirementIds') {
    if (criterion.sourceRequirementIds.length === 0) return 'No linked requirements'
    return (
      criterion.sourceRequirementIds
        .map(
          (id) =>
            requirements.find((requirement) => requirement.id === id)?.label ??
            `Unavailable requirement (${id})`,
        )
        .join(', ') || 'Linked requirements'
    )
  }
  if (field === 'additionalConditions') {
    return (
      criterion.additionalConditions
        .map((condition) => `${condition.phase}: ${condition.text}`)
        .join('; ') || 'No additional conditions'
    )
  }
  const value = criterion[field]
  if (Array.isArray(value)) return value.join(', ')
  if (value === null || value === '') return 'None'
  if (field === 'scenarioType') return String(value).replaceAll('-', ' ')
  return String(value)
}

function toAcHistoryDiffSections(
  changes: ReturnType<typeof computeAcVersionDiff>,
  requirements: readonly { id: string; label: string }[],
  features: readonly FeatureHierarchyNode[],
): ArtifactVersionDiffSection[] {
  return changes.map((change) => {
    const criterion = change.after ?? change.before
    const heading = criterion
      ? `${criterion.displayId || 'Acceptance criterion'} — ${criterion.title}`
      : 'Acceptance criterion'
    if (change.kind === 'add' && change.after) {
      const current = change.after
      const lines = [
        `Module: ${current.moduleTitle}`,
        `Feature: ${formatCriterionField(current, 'featureId', requirements, features)}`,
        `Requirements: ${formatCriterionField(current, 'sourceRequirementIds', requirements, features)}`,
        `Given: ${current.givenText}`,
        `When: ${current.whenText}`,
        `Then: ${current.thenText}`,
        ...current.additionalConditions.map(
          (condition) => `And (${condition.phase}): ${condition.text}`,
        ),
      ]
      return {
        id: change.criterionId,
        heading,
        changes: [{ id: change.criterionId, kind: 'added', before: [], after: lines }],
      }
    }
    if (change.kind === 'remove' && change.before) {
      const previous = change.before
      const lines = [
        `Module: ${previous.moduleTitle}`,
        `Feature: ${formatCriterionField(previous, 'featureId', requirements, features)}`,
        `Requirements: ${formatCriterionField(previous, 'sourceRequirementIds', requirements, features)}`,
        `Given: ${previous.givenText}`,
        `When: ${previous.whenText}`,
        `Then: ${previous.thenText}`,
        ...previous.additionalConditions.map(
          (condition) => `And (${condition.phase}): ${condition.text}`,
        ),
      ]
      return {
        id: change.criterionId,
        heading,
        changes: [{ id: change.criterionId, kind: 'removed', before: lines, after: [] }],
      }
    }
    if (!change.before || !change.after) {
      return { id: change.criterionId, heading, changes: [] }
    }
    return {
      id: change.criterionId,
      heading,
      changes: change.fieldChanges.map((fieldChange) => ({
        id: `${change.criterionId}-${fieldChange.field}`,
        kind: 'modified',
        before: [
          `${getAcFieldLabel(fieldChange.field)}: ${formatCriterionField(change.before!, fieldChange.field, requirements, features)}`,
        ],
        after: [
          `${getAcFieldLabel(fieldChange.field)}: ${formatCriterionField(change.after!, fieldChange.field, requirements, features)}`,
        ],
      })),
    }
  })
}

function groupHistoricalCriteria(criteria: readonly AcceptanceCriterion[]) {
  const groups = new Map<string, AcceptanceCriterion[]>()
  for (const criterion of [...criteria].sort((left, right) => left.order - right.order)) {
    const title = criterion.moduleTitle || 'Acceptance Criteria'
    const entries = groups.get(title) ?? []
    entries.push(criterion)
    groups.set(title, entries)
  }
  return [...groups.entries()].map(([title, entries], index) => ({
    id: `history_${index}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    title,
    count: entries.length,
    moduleTitle: title,
    description: '',
    criteria: entries,
  }))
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
      summary: 'The source section no longer exists in this Spec.',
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
  acGenerationService,
  taskGenerationService,
  designGenerationService,
  assistantDelayMs,
  taskGenerationDelayMs,
  designGenerationDelayMs,
  generateTasksOnMount,
  planTier,
}: AcWorkspaceSessionProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const ownerId = project.ownerId
  const saveMutation = useSaveAcWorkspaceMutation(ownerId, projectService)
  const generateAcMutation = useCompletePrdAndGenerateAcMutation(ownerId, projectService)
  const saveTaskMutation = useSaveTaskGenerationResultMutation(ownerId, projectService)
  const saveDesignMutation = useSaveDesignGenerationResultMutation(ownerId, projectService)

  const featureNodes = useMemo<FeatureHierarchyNode[]>(
    () => project.featureCanvasState?.nodes ?? [],
    [project.featureCanvasState?.nodes],
  )
  const document = project.prdWorkspaceState?.document ?? null
  // Authoritative committed-artifact availability shared with the route guards and navbar.
  const artifactAvailability = resolveArtifactAvailability(project)
  const designNotApplicable = resolveDesignApplicability(project) === 'not-applicable'
  const implementationActions = useWorkspaceImplementationActions(project)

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
  useEffect(() => {
    const incoming = project.acWorkspaceState
    if (!incoming || saveState !== 'saved' || workspaceRef.current === incoming) return
    const next = normalizeAcWorkspace(incoming, project.id)
    workspaceRef.current = next
    setWorkspaceState(next)
  }, [project.acWorkspaceState, project.id, saveState])
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const saveSeqRef = useRef(0)
  const restoreInFlightRef = useRef(false)

  const assistant = useProjectAssistant()
  const { activateArtifact, consumePendingReview, pendingReview } = assistant
  useEffect(() => {
    void activateArtifact('ac')
  }, [activateArtifact])
  const [activePanel, setActivePanel] = useState<WorkspacePanelId>(null)
  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null)
  const [selectedContext, setSelectedContext] = useState<SelectedAcContext | null>(null)
  useEffect(() => {
    const proposalId = consumePendingReview('ac')
    if (proposalId) setReviewProposalId(proposalId)
  }, [consumePendingReview, pendingReview])
  const [sourceRequirementId, setSourceRequirementId] = useState<string | null>(null)
  // Visibility is tracked separately from the selection: the dialog stays mounted
  // through its exit transition, so the selected requirement must keep resolving
  // until the modal is gone. The last selection is simply retained for the next open.
  const [sourceDialogOpen, setSourceDialogOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [reviewNoticeOpen, setReviewNoticeOpen] = useState(false)
  const [reviewedCriterionIds, setReviewedCriterionIds] = useState<ReadonlySet<string>>(new Set())
  const [activeSectionId, setActiveSectionId] = useState<string | null>('ac-scope')
  const documentScrollRef = useRef<HTMLDivElement | null>(null)
  const [historyVersionId, setHistoryVersionId] = useState<string | null>(null)
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null)
  const [restoreVersionId, setRestoreVersionId] = useState<string | null>(null)
  const [isRestoringVersion, setIsRestoringVersion] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [applyFailureProposalId, setApplyFailureProposalId] = useState<string | null>(null)
  const [acGeneration, setAcGeneration] = useState<AcGenerationState | null>(null)
  const [taskGeneration, setTaskGeneration] = useState<TaskGenerationState | null>(null)
  const [designGeneration, setDesignGeneration] = useState<DesignGenerationState | null>(null)
  const [isAcGenerationVisible, setIsAcGenerationVisible] = useState(false)
  const [isTaskGenerationVisible, setIsTaskGenerationVisible] = useState(false)
  const [isDesignGenerationVisible, setIsDesignGenerationVisible] = useState(false)
  const [taskReviewOpen, setTaskReviewOpen] = useState(false)
  const taskAbortRef = useRef<AbortController | null>(null)
  const taskSeqRef = useRef(0)
  const taskStartRef = useRef(false)
  const designAbortRef = useRef<AbortController | null>(null)
  const designSeqRef = useRef(0)
  const designStartRef = useRef(false)
  const generateTasksIntentConsumedRef = useRef(false)
  const acAbortRef = useRef<AbortController | null>(null)
  const acGenerationVisibilityTimerRef = useRef<number | null>(null)
  const taskGenerationVisibilityTimerRef = useRef<number | null>(null)
  const designGenerationVisibilityTimerRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      taskSeqRef.current += 1
      designSeqRef.current += 1
      acAbortRef.current?.abort()
      taskAbortRef.current?.abort()
      // The unmount abort also kills a mount-intent task generation that is
      // still in flight (StrictMode remount, session remount). Un-consume
      // the intent so the remounted session can start it again instead of
      // stranding the user on AC with the intent silently spent.
      if (generateTasksIntentConsumedRef.current) {
        generateTasksIntentConsumedRef.current = false
      }
      designAbortRef.current?.abort()
      if (acGenerationVisibilityTimerRef.current) {
        clearTimeout(acGenerationVisibilityTimerRef.current)
      }
      if (taskGenerationVisibilityTimerRef.current) {
        clearTimeout(taskGenerationVisibilityTimerRef.current)
      }
      clearTimeout(designGenerationVisibilityTimerRef.current ?? undefined)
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
    if (saveState !== 'saving' || restoreInFlightRef.current) {
      return undefined
    }
    const timer = window.setTimeout(() => {
      if (!restoreInFlightRef.current) {
        void persistNow(workspaceRef.current)
      }
    }, 600)
    return () => window.clearTimeout(timer)
  }, [saveState, persistNow, workspaceState.revision])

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
    const selectedVersion = workspaceState.versions.find(
      (version) => version.id === historyVersionId,
    )
    const generatedDocument = selectedVersion ? null : (workspaceState.document ?? null)
    // Legacy artifacts have no generated document; their optional sections
    // render only when the linked PRD section actually carries text, so the
    // TOC must use the same condition instead of listing phantom sections.
    const legacyGlossaryText = getPrdSectionText(
      document,
      requirementOptions.find((item) => /^glossary$/i.test(item.label))?.id,
    )
    const legacyNonFunctionalText = getPrdSectionText(
      document,
      requirementOptions.find((item) => /non-functional requirements/i.test(item.label))?.id,
    )
    const headings: ExtractedTocHeading[] = []
    if (!selectedVersion) {
      if (!generatedDocument || generatedDocument.scope.length > 0) {
        headings.push({ sectionId: 'ac-scope', level: 2, text: 'Scope', index: headings.length })
      }
      if (generatedDocument?.glossary || (!generatedDocument && legacyGlossaryText)) {
        headings.push({
          sectionId: 'ac-glossary',
          level: 2,
          text: generatedDocument ? 'Glossary & Conventions' : 'Glossary',
          index: headings.length,
        })
      }
    }
    const outlineGroups = selectedVersion
      ? groupHistoricalCriteria(selectedVersion.criteria)
      : allGroups
    for (const [groupIndex, group] of outlineGroups.entries()) {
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
    if (!selectedVersion) {
      if (generatedDocument?.calculationReference) {
        headings.push({
          sectionId: 'ac-calculation-reference',
          level: 2,
          text: 'Calculation Reference',
          index: headings.length,
        })
      }
      if (generatedDocument?.confirmedDecisions) {
        headings.push({
          sectionId: 'ac-confirmed-decisions',
          level: 2,
          text: 'Confirmed Decisions',
          index: headings.length,
        })
      }
      if (
        generatedDocument ? generatedDocument.nonFunctional.length > 0 : legacyNonFunctionalText
      ) {
        headings.push({
          sectionId: 'ac-nfr',
          level: 2,
          text: 'Non-Functional Requirements',
          index: headings.length,
        })
      }
      if (generatedDocument && generatedDocument.definitionOfDone.length > 0) {
        headings.push({
          sectionId: 'ac-definition-of-done',
          level: 2,
          text: 'Definition of Done',
          index: headings.length,
        })
      }
    }
    return headings
  }, [
    allGroups,
    document,
    historyVersionId,
    requirementOptions,
    workspaceState.document,
    workspaceState.versions,
  ])

  function selectDocumentSection(sectionId: string) {
    setActiveSectionId(sectionId)
    const target = globalThis.document.getElementById(sectionId)
    if (!target) return
    const reduceMotion =
      globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }

  function updateActiveDocumentSection() {
    const container = documentScrollRef.current
    if (!container) return
    const targets = tocHeadings
      .map((heading) => globalThis.document.getElementById(heading.sectionId))
      .filter((target): target is HTMLElement => target instanceof HTMLElement)
    if (targets.length === 0) return

    const threshold = container.getBoundingClientRect().top + 48
    let activeId = targets[0]?.id ?? null
    for (const target of targets) {
      if (target.getBoundingClientRect().top <= threshold) activeId = target.id
      else break
    }
    setActiveSectionId(activeId)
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
    () =>
      compareVersion ? computeAcVersionDiff(compareVersion.criteria, workspaceState.criteria) : [],
    [compareVersion, workspaceState.criteria],
  )
  const compareSections = useMemo(
    () => toAcHistoryDiffSections(compareChanges, requirementOptions, featureNodes),
    [compareChanges, featureNodes, requirementOptions],
  )

  const artifactId = `ac_${project.id}`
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
    const context: SelectedAcContext = {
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
    }
    setSelectedContext(context)
    setActivePanel(null)
    assistant.setTarget('ac')
    assistant.setSelectedContext({ target: 'ac', context })
    assistant.setDraft(
      `Improve the Given/When/Then steps for ${criterion.displayId || criterion.id}.`,
    )
    assistant.setAssistantOpen(true)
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

  async function handleRestoreVersion(version: AcVersion | null) {
    if (!version || restoreInFlightRef.current) {
      return
    }
    restoreInFlightRef.current = true
    setIsRestoringVersion(true)
    setRestoreError(null)
    try {
      const restored = invalidateStaleProposals(
        normalizeAcWorkspace(restoreAcVersion(workspaceRef.current, version), project.id),
      )
      const saved = await persistNow(restored)
      if (saved) {
        workspaceRef.current = restored
        setWorkspaceState(restored)
        setRestoreVersionId(null)
        setHistoryVersionId(null)
        setCompareVersionId(null)
        setActiveSectionId('ac-scope')
        toast.add({ title: 'Version restored.', timeout: 5000 })
      } else {
        setRestoreError("Couldn't restore this version. Please try again.")
      }
    } catch {
      setRestoreError("Couldn't restore this version. Please try again.")
    } finally {
      restoreInFlightRef.current = false
      setIsRestoringVersion(false)
    }
  }

  async function handleGenerateFromPrd() {
    if (!document) {
      setAcGeneration({
        phase: 'error',
        operationId: '',
        message: 'A confirmed Spec is required before generating criteria.',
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
      setNotice('Acceptance criteria generated from the Spec.')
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
        failureKind: 'precondition',
        message: `Add acceptance criteria linked to these confirmed features before generating tasks: ${coverage.uncovered.map((feature) => feature.title).join(', ')}.`,
      })
      return
    }
    const blockingIssues = validationIssues.filter((issue) => issue.severity === 'error')
    if (blockingIssues.length > 0) {
      setTaskGeneration({
        phase: 'error',
        operationId: '',
        failureKind: 'precondition',
        message: `Acceptance criteria need repair before task generation: ${blockingIssues.map((issue) => issue.message).join(' ')}`,
      })
      return
    }
    if (!document) {
      setTaskGeneration({
        phase: 'error',
        operationId: '',
        failureKind: 'precondition',
        message: 'A confirmed Spec is required before generating tasks.',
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
      sourceDesignVersionId: project.designGenerationResult?.versionId ?? '',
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
          failureKind: 'save-failed',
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
            failureKind: 'precondition',
            message:
              'The Spec or acceptance criteria changed during generation. The existing task artifact, if any, was preserved.',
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

  async function startDesignGeneration() {
    if (designStartRef.current || designGeneration?.phase === 'generating') return
    if (project.designGenerationResult) {
      await navigate({
        to: '/projects/$projectId/design',
        params: { projectId: project.id },
        search: {},
      })
      return
    }
    if (!document) {
      setDesignGeneration({
        phase: 'error',
        operationId: '',
        failureKind: 'precondition',
        message: 'A confirmed Spec is required before generating design.',
      })
      return
    }
    if (workspaceRef.current.criteria.length === 0) {
      setDesignGeneration({
        phase: 'error',
        operationId: '',
        failureKind: 'precondition',
        message: 'Generate acceptance criteria before generating design.',
      })
      return
    }
    await runDesignGeneration(document)
  }

  async function runDesignGeneration(activeDocument: PrdDocument) {
    if (designStartRef.current) return
    if (project.designGenerationResult) {
      await navigate({
        to: '/projects/$projectId/design',
        params: { projectId: project.id },
        search: {},
      })
      return
    }
    designStartRef.current = true
    const operationId = `designgen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const requestId = designSeqRef.current + 1
    designSeqRef.current = requestId
    const snapshot = workspaceRef.current
    const controller = new AbortController()
    designAbortRef.current = controller
    setDesignGeneration({ phase: 'generating', operationId })
    setIsDesignGenerationVisible(false)
    clearTimeout(designGenerationVisibilityTimerRef.current ?? undefined)
    designGenerationVisibilityTimerRef.current = window.setTimeout(() => {
      designGenerationVisibilityTimerRef.current = null
      if (
        !controller.signal.aborted &&
        requestId === designSeqRef.current &&
        designAbortRef.current === controller
      ) {
        setIsDesignGenerationVisible(true)
      }
    }, GENERATION_STATE_VISIBILITY_DELAY_MS)
    try {
      const isPersisted = await persistNow(snapshot)
      if (requestId !== designSeqRef.current || controller.signal.aborted) return
      if (!isPersisted) {
        designStartRef.current = false
        setDesignGeneration({
          phase: 'error',
          operationId,
          failureKind: 'save-failed',
          message:
            'Acceptance criteria could not be saved before design generation. Retry the save, then try again.',
        })
        return
      }

      const result = await designGenerationService.generateDesign({
        operationId,
        project,
        document: activeDocument,
        acWorkspace: snapshot,
        signal: controller.signal,
        delayMs: designGenerationDelayMs,
      })
      if (
        requestId !== designSeqRef.current ||
        controller.signal.aborted ||
        result.projectId !== project.id ||
        result.sourceReferences.specificationVersionId !== activeDocument.documentRevision ||
        result.sourceReferences.acceptanceCriteriaVersionId !== snapshot.revision
      ) {
        if (!controller.signal.aborted && requestId === designSeqRef.current) {
          setDesignGeneration({
            phase: 'error',
            operationId,
            failureKind: 'precondition',
            message:
              'The Spec or acceptance criteria changed during generation. The existing design artifact, if any, was preserved.',
          })
          designStartRef.current = false
        }
        return
      }
      const latestProject = await projectService.getProject({ ownerId, projectId: project.id })
      if (requestId !== designSeqRef.current || controller.signal.aborted) return
      if (latestProject?.designGenerationResult) {
        designStartRef.current = false
        await navigate({
          to: '/projects/$projectId/design',
          params: { projectId: project.id },
          search: {},
        })
        if (requestId === designSeqRef.current && !controller.signal.aborted) {
          setDesignGeneration(null)
          setIsDesignGenerationVisible(false)
        }
        return
      }
      await saveDesignMutation.mutateAsync({ projectId: project.id, result })
      if (requestId !== designSeqRef.current || controller.signal.aborted) return
      designStartRef.current = false
      await navigate({
        to: '/projects/$projectId/design',
        params: { projectId: project.id },
        search: {},
      })
      if (requestId === designSeqRef.current && !controller.signal.aborted) {
        setDesignGeneration(null)
        setIsDesignGenerationVisible(false)
      }
    } catch (error) {
      if (requestId !== designSeqRef.current || controller.signal.aborted) {
        return
      }
      setDesignGeneration({
        phase: 'error',
        operationId,
        message: error instanceof Error ? error.message : undefined,
      })
      designStartRef.current = false
    } finally {
      if (designGenerationVisibilityTimerRef.current) {
        clearTimeout(designGenerationVisibilityTimerRef.current)
        designGenerationVisibilityTimerRef.current = null
      }
      if (designAbortRef.current === controller) designAbortRef.current = null
    }
  }

  function resetDesignGeneration() {
    designSeqRef.current += 1
    designAbortRef.current?.abort()
    designAbortRef.current = null
    designStartRef.current = false
    if (designGenerationVisibilityTimerRef.current) {
      clearTimeout(designGenerationVisibilityTimerRef.current)
      designGenerationVisibilityTimerRef.current = null
    }
    setIsDesignGenerationVisible(false)
    setDesignGeneration(null)
  }

  // Design-page "Generate tasks" intent: consumed once, and only once the
  // Design gate has been satisfied (Design committed, or legitimately not
  // applicable). The existing task controller owns validation and errors.
  useEffect(() => {
    if (!generateTasksOnMount || generateTasksIntentConsumedRef.current) return
    if (artifactAvailability.design || artifactAvailability.tasks || designNotApplicable) {
      generateTasksIntentConsumedRef.current = true
      // Clear any generation state an aborted previous attempt left behind
      // (for example after a StrictMode remount) so the start guards pass.
      resetTaskGeneration()
      void startTaskGeneration()
    }
  }, [
    generateTasksOnMount,
    artifactAvailability.design,
    artifactAvailability.tasks,
    designNotApplicable,
  ])

  function navigateToArtifact(artifact: 'prd' | 'ac' | 'design' | 'tasks', sectionId?: string) {
    void navigate({
      to:
        artifact === 'prd'
          ? '/projects/$projectId/prd'
          : artifact === 'ac'
            ? '/projects/$projectId/ac'
            : artifact === 'design'
              ? '/projects/$projectId/design'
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

  const assistantPanel = (
    <ProjectAssistantWorkspacePanel
      artifactTarget="ac"
      selectedContext={selectedContext ? { target: 'ac', context: selectedContext } : null}
      contextLabel={
        selectedContext ? `${selectedContext.moduleTitle} · ${selectedContext.title}` : null
      }
      contextualActions={[
        {
          label: 'Clearer',
          action: 'clarity',
          prompt: 'Improve clarity of this acceptance criterion.',
        },
        {
          label: 'Concise',
          action: 'concise',
          prompt: 'Make this acceptance criterion more concise.',
        },
        {
          label: 'Expand',
          action: 'expand',
          prompt: 'Expand this criterion with validation and edge cases.',
        },
        {
          label: 'Rewrite',
          action: 'rewrite',
          prompt: 'Rewrite this acceptance criterion cleanly.',
        },
      ]}
      onClearContext={() => {
        setSelectedContext(null)
        assistant.clearSelectedContext()
      }}
      onTargetChange={(target) => {
        if (target !== 'ac') setSelectedContext(null)
      }}
      onReviewProposal={(proposalId) => {
        const incoming = assistant.project?.acWorkspaceState
        if (incoming && saveState === 'saved') {
          const next = normalizeAcWorkspace(incoming, project.id)
          workspaceRef.current = next
          setWorkspaceState(next)
        }
        setReviewProposalId(proposalId)
      }}
      onNavigateArtifact={navigateToArtifact}
    />
  )
  const historyPanel = (
    <VersionHistoryPanel
      versions={workspaceState.versions.filter(
        (version) => version.revision !== workspaceState.revision,
      )}
      selectedVersionId={historyVersionId}
      artifact="ac"
      onSelectVersion={(versionId) => {
        setReviewProposalId(null)
        setHistoryVersionId(versionId)
        setCompareVersionId(null)
        const version = workspaceState.versions.find((item) => item.id === versionId)
        const firstGroup = version ? groupHistoricalCriteria(version.criteria)[0] : null
        setActiveSectionId(firstGroup ? getAcGroupAnchor(firstGroup.id) : null)
      }}
      onSelectCurrent={() => {
        setHistoryVersionId(null)
        setCompareVersionId(null)
        setActiveSectionId('ac-scope')
      }}
      onClose={() => {
        setActivePanel(null)
        setHistoryVersionId(null)
        setCompareVersionId(null)
      }}
    />
  )
  const visiblePanel: WorkspacePanelId = assistant.assistantOpen ? 'ai' : activePanel
  const secondaryPanelContent =
    visiblePanel === 'ai' ? (
      assistantPanel
    ) : visiblePanel === 'history' ? (
      historyPanel
    ) : visiblePanel === 'context' ? (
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

  const shownGroups = historicalVersion
    ? groupHistoricalCriteria(historicalVersion.criteria)
    : allGroups
  const generatedDocument = historicalVersion ? null : (workspaceState.document ?? null)
  const legacyScopeText =
    getPrdSectionText(
      document,
      requirementOptions.find((item) => /^(scope|overview)$/i.test(item.label))?.id,
    ) ||
    project.description ||
    'This document projects requirements linked to confirmed product features.'
  const legacyGlossaryText = getPrdSectionText(
    document,
    requirementOptions.find((item) => /^glossary$/i.test(item.label))?.id,
  )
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
      <GenerationErrorView
        title="Couldn't generate acceptance criteria"
        description="Your Spec is saved. Try again or return to your document."
        backLabel="Back to criteria"
        onBack={() => {
          setIsAcGenerationVisible(false)
          setAcGeneration(null)
        }}
        onRetry={() => void handleGenerateFromPrd()}
      />
    ) : undefined
  const taskGenerationContent =
    taskGeneration?.phase === 'generating' ? (
      isTaskGenerationVisible ? (
        <GenerationState operation="tasks" />
      ) : undefined
    ) : taskGeneration ? (
      <GenerationErrorView
        title="Couldn't generate tasks"
        description={
          taskGeneration.failureKind === 'save-failed'
            ? 'Your acceptance criteria could not be saved. Retry the save, then try again.'
            : taskGeneration.failureKind === 'precondition'
              ? (taskGeneration.message ??
                'Review your acceptance criteria before generating tasks.')
              : 'Your acceptance criteria are saved. You can try again.'
        }
        backLabel="Back to AC"
        onBack={resetTaskGeneration}
        onRetry={() => void startTaskGeneration()}
      />
    ) : undefined
  const designGenerationContent =
    designGeneration?.phase === 'generating' ? (
      isDesignGenerationVisible ? (
        <GenerationState operation="design" />
      ) : undefined
    ) : designGeneration ? (
      <GenerationErrorView
        title="Couldn't generate design"
        description={
          designGeneration.failureKind === 'save-failed'
            ? 'Your acceptance criteria could not be saved. Retry the save, then try again.'
            : designGeneration.failureKind === 'precondition'
              ? (designGeneration.message ??
                'Review your acceptance criteria before generating design.')
              : 'Your Spec and acceptance criteria are saved. You can try again.'
        }
        backLabel="Back to AC"
        onBack={resetDesignGeneration}
        onRetry={() => void startDesignGeneration()}
      />
    ) : undefined
  const artifactGenerationContent =
    acGenerationContent ?? taskGenerationContent ?? designGenerationContent
  const artifactGenerationActive = artifactGenerationContent !== undefined

  return (
    <WorkspaceLayout
      projectName={project.name}
      activeArtifact="ac"
      hasAc={artifactAvailability.ac}
      acNeedsReview={Boolean(project.downstreamArtifactStatus?.acNeedsReview) || drift.hasDrift}
      hasDesign={artifactAvailability.design}
      designNotApplicable={designNotApplicable}
      hasTasks={artifactAvailability.tasks}
      tasksNeedsReview={Boolean(project.downstreamArtifactStatus?.tasksNeedsReview)}
      saveState={saveState}
      activePanel={artifactGenerationActive ? null : visiblePanel}
      generationContent={artifactGenerationContent}
      implementationAvailable={implementationActions.implementationAvailable}
      implementationEntitled={implementationActions.implementationEntitled}
      implementationAccessLoading={implementationActions.implementationAccessLoading}
      implementationTriggerRef={implementationActions.implementationTriggerRef}
      exportPending={implementationActions.exportPending}
      primaryActionDisabled={
        Boolean(historicalVersion || compareVersion) ||
        (!artifactAvailability.tasks && workspaceState.criteria.length === 0)
      }
      secondaryPanelContent={secondaryPanelContent}
      onTogglePanel={(panel) => {
        if (panel === 'ai') {
          setActivePanel(null)
          assistant.setAssistantOpen(!assistant.assistantOpen)
        } else {
          assistant.setAssistantOpen(false)
          setActivePanel((current) => (current === panel ? null : panel))
          if (panel !== 'history' || activePanel === 'history') {
            setHistoryVersionId(null)
            setCompareVersionId(null)
          }
        }
      }}
      onClosePanel={() => {
        setActivePanel(null)
        assistant.setAssistantOpen(false)
        setHistoryVersionId(null)
        setCompareVersionId(null)
      }}
      onSelectArtifact={(artifact) => {
        // Locked tabs are genuinely disabled; protect against stale callbacks only.
        if (!artifactAvailability[artifact]) return
        navigateToArtifact(artifact)
      }}
      onNavigateFeatureCanvas={() =>
        void navigate({
          to: '/projects/$projectId/workspace/features',
          params: { projectId: project.id },
          search: { from: 'ac' },
        })
      }
      onNavigateTechStack={() =>
        void navigate({
          to: '/projects/$projectId/workspace/tech-stack',
          params: { projectId: project.id },
          search: { from: 'ac' },
        })
      }
      onNavigateDiscovery={() =>
        void navigate({
          to: '/projects/$projectId/workspace/discovery',
          params: { projectId: project.id },
          search: { from: 'ac' },
        })
      }
      onBackToProjects={() => void navigate({ to: '/app' })}
      onOpenExport={implementationActions.exportProjectZip}
      onImplementWithAI={implementationActions.openImplementationPrompt}
      onPrimaryAction={() => {
        const kind = resolveWorkspacePrimaryAction({
          activeArtifact: 'ac',
          hasAc: artifactAvailability.ac,
          hasDesign: artifactAvailability.design,
          designNotApplicable,
          hasTasks: artifactAvailability.tasks,
        })
        if (kind === 'generate-design') {
          void startDesignGeneration()
          return
        }
        if (kind === 'open-design') {
          navigateToArtifact('design')
          return
        }
        void startTaskGeneration()
      }}
      onRetrySave={() => void persistNow(workspaceRef.current)}
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {compareVersion ? (
          <ArtifactVersionDiff
            historicalLabel={compareVersion.title}
            sections={compareSections}
            onClose={() => setCompareVersionId(null)}
          />
        ) : (
          <>
            {saveState === 'error' && !historicalVersion ? (
              <AcSaveRecoveryBanner
                message="Couldn't save your changes. Please try again."
                operationLabel="Retry save"
                onRetry={() => void persistNow(workspaceRef.current)}
              />
            ) : null}
            {applyFailureProposal && !historicalVersion ? (
              <AcSaveRecoveryBanner
                message="Couldn't apply the proposed changes. Your artifact is unchanged."
                operationLabel="Retry apply"
                onRetry={() => handleApplyProposal(applyFailureProposal.id)}
              />
            ) : null}

            <div className="contents">
              {workspaceState.partialGeneration && !historicalVersion ? (
                <AcPartialGenerationState
                  generated={workspaceState.partialGeneration.generatedModuleTitles}
                  missing={workspaceState.partialGeneration.missingModuleTitles}
                  onRetryMissing={() =>
                    void assistant.submit(
                      `Draft acceptance criteria for these missing feature modules only: ${workspaceState.partialGeneration?.missingModuleTitles.join(', ')}. Keep the existing criteria unchanged and return the additions as a reviewable proposal.`,
                      { target: 'ac' },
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
                            <li
                              key={criterion.id}
                              className="flex items-center justify-between gap-2"
                            >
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
                                {reviewedCriterionIds.has(criterion.id)
                                  ? 'Reviewed'
                                  : 'Mark reviewed'}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-foreground-secondary">
                          No criterion is linked to the changed requirements. Review the Spec
                          section mappings.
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
                        Acknowledge review for this Spec revision
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {historicalVersion ? (
                <ArtifactHistoryActions
                  versionTitle={historicalVersion.title}
                  isRestoring={isRestoringVersion}
                  onCompare={() => setCompareVersionId(historicalVersion.id)}
                  onRestore={() => {
                    setRestoreError(null)
                    setRestoreVersionId(historicalVersion.id)
                  }}
                />
              ) : null}

              {reviewProposal ? (
                <main
                  ref={documentScrollRef}
                  className="document-scroll-region min-h-0 flex-1 overflow-y-auto px-5 pb-12"
                >
                  <ProposalDiffReview
                    proposal={reviewProposal}
                    onApply={() => handleApplyProposal(reviewProposal.id)}
                    onDiscard={handleDiscardProposal}
                    onClose={() => setReviewProposalId(null)}
                  />
                </main>
              ) : workspaceState.criteria.length === 0 && !historicalVersion ? (
                <main className="document-scroll-region min-h-0 flex-1 overflow-y-auto px-5 pb-12">
                  <AcEmptyArtifactState onGenerate={() => void handleGenerateFromPrd()} />
                </main>
              ) : (
                <DocumentViewport
                  scrollRef={documentScrollRef}
                  onScroll={updateActiveDocumentSection}
                  scrollTestId="ac-editor-scroll-region"
                  banner={
                    <DocumentHeaderBanner
                      testId="ac-header-banner"
                      projectName={project.name}
                      subtitle="Acceptance Criteria"
                      artwork={<AcBannerIllustration className="h-full w-full" />}
                      className="mb-10"
                    />
                  }
                  outlinePicker={
                    <PrdOutlinePicker
                      headings={tocHeadings}
                      activeSectionId={activeSectionId}
                      onSelectSection={selectDocumentSection}
                    />
                  }
                  tocContent={
                    <PrdTableOfContents
                      headings={tocHeadings}
                      activeSectionId={activeSectionId}
                      onSelectSection={selectDocumentSection}
                    />
                  }
                >
                  <PrdDocumentFrame>
                    <article className="prd-document-body">
                      {!historicalVersion ? (
                        <>
                          <section id="ac-scope" className="scroll-mt-5">
                            <h2>Scope</h2>
                            {generatedDocument && generatedDocument.scope.length > 0 ? (
                              <AcDocumentBlocks blocks={generatedDocument.scope} className="mt-2" />
                            ) : (
                              <p>{legacyScopeText}</p>
                            )}
                          </section>
                          {generatedDocument ? (
                            generatedDocument.glossary ? (
                              <section id="ac-glossary" className="scroll-mt-5">
                                <h2>Glossary &amp; Conventions</h2>
                                <AcDocumentBlocks
                                  blocks={[generatedDocument.glossary]}
                                  className="mt-2"
                                />
                              </section>
                            ) : null
                          ) : legacyGlossaryText ? (
                            <section id="ac-glossary" className="scroll-mt-5">
                              <h2>Glossary</h2>
                              <p className="whitespace-pre-line">{legacyGlossaryText}</p>
                            </section>
                          ) : null}
                        </>
                      ) : null}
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
                            className="scroll-mt-5"
                          >
                            <h2>
                              {groupIndex + 1}. {group.title}
                            </h2>
                            {group.moduleTitle ? (
                              <p className="text-[14px] leading-[22px] text-foreground-muted">
                                {group.moduleTitle}
                              </p>
                            ) : null}
                            {group.description ? <p>{group.description}</p> : null}
                            {historicalVersion ? (
                              sourceIds.length > 0 ? (
                                <p className="text-[14px] leading-[22px] text-foreground-secondary">
                                  Linked requirements:{' '}
                                  {sourceIds
                                    .map(
                                      (sourceId) =>
                                        requirementOptions.find((item) => item.id === sourceId)
                                          ?.label ?? `Unavailable requirement (${sourceId})`,
                                    )
                                    .join(', ') || 'Requirement links unavailable'}
                                </p>
                              ) : null
                            ) : (
                              sourceIds.map((sourceId) => {
                                const preview = requirementPreview(document, sourceId)
                                return (
                                  <p
                                    key={sourceId}
                                    className="text-[14px] leading-[22px] text-foreground-secondary"
                                  >
                                    <span className="font-medium text-foreground">
                                      {preview.heading}:
                                    </span>{' '}
                                    {preview.summary}{' '}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSourceRequirementId(sourceId)
                                        setSourceDialogOpen(true)
                                      }}
                                      className="text-accent hover:underline"
                                    >
                                      Source
                                    </button>
                                  </p>
                                )
                              })
                            )}
                            <div>
                              {group.criteria.map((criterion, criterionIndex) => {
                                const displayId = historicalVersion
                                  ? criterion.displayId ||
                                    `AC-${groupIndex + 1}.${criterionIndex + 1}`
                                  : `AC-${groupIndex + 1}.${criterionIndex + 1}`
                                const sourceState = sourceStateFor(criterion)
                                return (
                                  <section
                                    key={criterion.id}
                                    id={getAcCriterionAnchor(criterion.id)}
                                    data-criterion-id={criterion.id}
                                    className="scroll-mt-5"
                                  >
                                    <h3 className="flex items-baseline gap-2">
                                      <span className="font-mono text-[13px] text-foreground-muted">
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
                                    {!historicalVersion &&
                                    (sourceState === 'missing' || sourceState === 'changed') ? (
                                      <p className="text-[13px] leading-[21px] text-amber-700 dark:text-amber-200">
                                        {sourceState === 'missing'
                                          ? 'Spec source needs review.'
                                          : 'Source requirement changed.'}
                                      </p>
                                    ) : null}
                                    {criterion.criterionKind === 'rule' && criterion.statement ? (
                                      <p className="mt-2">{criterion.statement}</p>
                                    ) : (
                                      <div className="mt-2">
                                        <p>
                                          <strong className="font-medium text-foreground">
                                            Given
                                          </strong>{' '}
                                          {criterion.givenText}
                                        </p>
                                        <p>
                                          <strong className="font-medium text-foreground">
                                            When
                                          </strong>{' '}
                                          {criterion.whenText}
                                        </p>
                                        <p>
                                          <strong className="font-medium text-foreground">
                                            Then
                                          </strong>{' '}
                                          {criterion.thenText}
                                        </p>
                                        {criterion.additionalConditions.map((condition) => (
                                          <p key={condition.id}>
                                            <strong className="font-medium text-foreground">
                                              And
                                            </strong>{' '}
                                            {condition.text}
                                          </p>
                                        ))}
                                      </div>
                                    )}
                                    {criterion.details && criterion.details.length > 0 ? (
                                      <AcDocumentBlocks
                                        blocks={criterion.details}
                                        className="mt-3"
                                      />
                                    ) : null}
                                  </section>
                                )
                              })}
                            </div>
                          </section>
                        )
                      })}
                      {!historicalVersion ? (
                        <>
                          {generatedDocument?.calculationReference ? (
                            <section id="ac-calculation-reference" className="scroll-mt-5">
                              <h2>Calculation Reference</h2>
                              <AcDocumentBlocks
                                blocks={[generatedDocument.calculationReference]}
                                className="mt-2"
                              />
                            </section>
                          ) : null}
                          {generatedDocument?.confirmedDecisions ? (
                            <section id="ac-confirmed-decisions" className="scroll-mt-5">
                              <h2>Confirmed Decisions</h2>
                              <AcDocumentBlocks
                                blocks={[generatedDocument.confirmedDecisions]}
                                className="mt-2"
                              />
                            </section>
                          ) : null}
                          {generatedDocument ? (
                            generatedDocument.nonFunctional.length > 0 ? (
                              <section id="ac-nfr" className="scroll-mt-5">
                                <h2>Non-Functional Requirements</h2>
                                <AcDocumentBlocks
                                  blocks={generatedDocument.nonFunctional}
                                  className="mt-2"
                                />
                              </section>
                            ) : null
                          ) : nonFunctionalText ? (
                            <section id="ac-nfr" className="scroll-mt-5">
                              <h2>Non-Functional Requirements</h2>
                              <p className="whitespace-pre-line">{nonFunctionalText}</p>
                            </section>
                          ) : null}
                          {generatedDocument ? (
                            generatedDocument.definitionOfDone.length > 0 ? (
                              <section id="ac-definition-of-done" className="scroll-mt-5">
                                <h2>Definition of Done</h2>
                                <AcDocumentBlocks
                                  blocks={generatedDocument.definitionOfDone}
                                  className="mt-2"
                                />
                              </section>
                            ) : null
                          ) : null}
                        </>
                      ) : null}
                    </article>
                  </PrdDocumentFrame>
                </DocumentViewport>
              )}
            </div>

            {notice ? (
              <div className="pointer-events-auto absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-[9px] border border-border bg-surface-elevated px-3 py-2 text-[12px] text-foreground shadow-[var(--shadow-composer)]">
                <span>{notice}</span>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => setNotice(null)}
                >
                  Close
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>

      <SourceRequirementDialog
        open={sourceDialogOpen}
        requirementId={sourceRequirementId}
        heading={sourceHeading}
        summary={sourcePreview?.summary ?? ''}
        state={sourcePreview?.state ?? 'missing'}
        onOpenChange={setSourceDialogOpen}
        onOpenInPrd={() => {
          setSourceDialogOpen(false)
          navigateToArtifact(
            'prd',
            sourcePreview?.state === 'missing' ? undefined : (sourceRequirementId ?? undefined),
          )
        }}
      />
      {implementationActions.dialogs}
      <RestoreArtifactVersionDialog
        open={Boolean(restoreVersion)}
        artifactName="Acceptance Criteria"
        versionTitle={restoreVersion?.title ?? ''}
        isRestoring={isRestoringVersion}
        errorMessage={restoreError}
        onOpenChange={(open) => {
          if (!open && !isRestoringVersion) {
            setRestoreVersionId(null)
            setRestoreError(null)
          }
        }}
        onConfirm={() => void handleRestoreVersion(restoreVersion ?? null)}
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

export function AcWorkspacePage(props: AcWorkspacePageProps) {
  const service = props.assistantService ?? mockAcAssistantService
  const services: Partial<ProjectAssistantServices> = {
    ac: {
      sendInstruction: (request) =>
        service.sendInstruction({
          ...request,
          planTier: props.planTier,
          delayMs: props.assistantDelayMs,
        }),
    },
  }
  return (
    <ProjectAssistantBoundary
      projectId={props.projectId}
      projectService={props.projectService}
      services={services}
    >
      <AcWorkspacePageContent {...props} />
    </ProjectAssistantBoundary>
  )
}

function AcWorkspacePageContent({
  projectId,
  targetCriterionId,
  projectService = mockProjectService,
  acGenerationService = mockAcceptanceCriteriaGenerationService,
  taskGenerationService = mockTaskGenerationService,
  designGenerationService = mockDesignGenerationService,
  assistantDelayMs,
  taskGenerationDelayMs,
  designGenerationDelayMs,
  generateTasksOnMount,
  planTier,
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
      acGenerationService={acGenerationService}
      taskGenerationService={taskGenerationService}
      designGenerationService={designGenerationService}
      assistantDelayMs={assistantDelayMs}
      taskGenerationDelayMs={taskGenerationDelayMs}
      designGenerationDelayMs={designGenerationDelayMs}
      generateTasksOnMount={generateTasksOnMount}
      planTier={planTier}
    />
  )
}
