import { Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  GENERATION_STATE_VISIBILITY_DELAY_MS,
  GenerationState,
  GenerationStateScreen,
} from '@/components/brand'
import { ProjectHeader } from '@/components/layout/pre-workspace/project-header'
import { getButtonClassName } from '@/components/ui/button'
import { MissingDraftRecoveryCard } from '@/features/discovery/components/discovery-recovery-state'
import {
  useProjectQuery,
  useSaveFeatureCanvasMutation,
} from '@/features/projects/hooks/use-projects'
import type { ProjectRecord } from '@/schemas/project'
import { normalizeTaskViewId } from '@/schemas/task'
import type { ProjectTechStackDraft } from '@/schemas/tech-stack'
import { computeDiscoveryRevision, computeStackRevision } from '@/schemas/tech-stack'
import { mockProjectService } from '@/services/mock/projects'
import { mockTechStackService } from '@/services/mock/tech-stack'
import type { PrdGenerationOutcome, PrdGenerationService } from '@/services/prd-generation'
import {
  GenerationWorkflowBoundary,
  useGenerationWorkflow,
} from '@/features/generation/generation-workflow'
import type { ProjectService } from '@/services/projects'
import { TechStackOperationError, type TechStackService } from '@/services/tech-stack'
import { useMockSessionStore } from '@/stores/mock-session'
import {
  CanvasShell,
  type CanvasShellRecoveryBanner,
  type ScopeView,
} from './components/canvas-shell'
import { FeatureFlow } from './components/feature-flow'
import { EmptyHierarchyState, FeatureLoadFailureState } from './components/hierarchy-recovery'
import { MultiSelectInspector } from './components/inspectors/multi-select-inspector'
import { NodeInspector } from './components/inspectors/node-inspector'
import { ScopeDialogs, type ScopeDialog } from './components/scope-dialogs'
import { SitemapInspector } from '@/features/sitemap/components/sitemap-inspector'
import { SitemapPageSettingsDialog } from '@/features/sitemap/components/sitemap-settings-dialog'
import { SitemapWorkspaceView } from '@/features/sitemap/components/sitemap-workspace-view'
import { useSitemapWorkspace } from '@/features/sitemap/hooks/use-sitemap-workspace'
import { getSitemapPageById } from '@/features/sitemap/domain/sitemap-selectors'
import { WireframePageInspector } from '@/features/wireframe/components/wireframe-page-inspector'
import { WireframeWorkspaceView } from '@/features/wireframe/components/wireframe-workspace-view'
import { useWireframeWorkspace } from '@/features/wireframe/hooks/use-wireframe-workspace'
import type {
  FeatureHierarchyNode,
  FeaturePriority,
  ProjectFeatureCanvasState,
  ScopeExclusion,
} from './domain/hierarchy-schema'
import { computeHierarchyRevision } from './domain/hierarchy-schema'
import {
  commandAddNode,
  commandDeleteBranches,
  commandReorderNode,
  commandUpdateNode,
  type CommandResult,
} from './domain/hierarchy-commands'
import {
  buildInitialCanvasStateFromHandoff,
  computeDeterministicHierarchyPositions,
  computeHierarchyCounts,
  getScopeExclusions,
  getVisibleHierarchyProjection,
} from './domain/hierarchy-selectors'
import { getDescendantIds, validateHierarchy } from './domain/hierarchy-validation'
import { runAutoLayoutInWorker } from './layout/layout-worker'
import { useFeatureCanvasStore } from './store/feature-canvas-store'
export interface FeatureCanvasPageProps {
  projectId: string
  returnTo?: 'prd' | 'ac' | 'design' | 'tasks'
  returnTaskView?: 'phases' | 'canvas' | 'kanban' | 'list'
  /** Read-only reference mode: view interactions only, no planning mutations or persistence. */
  referenceMode?: boolean
  onReferenceBack?: () => void
  projectService?: ProjectService
  techStackService?: TechStackService
  prdGenerationService?: PrdGenerationService
  prdDelayMs?: number
  simulatePrdOutcome?: PrdGenerationOutcome
  planTier?: 'free' | 'pro' | 'max' | string
}

/**
 * Drops freshly generated candidate nodes that reintroduce an excluded
 * capability (R39.3 §20): matches by branch identity, branch kind+title, or a
 * manually recorded exclusion title, including the matched node's subtree.
 */
function filterExcludedCandidateNodes(
  nodes: readonly FeatureHierarchyNode[],
  exclusions: readonly ScopeExclusion[],
): FeatureHierarchyNode[] {
  if (exclusions.length === 0) {
    return [...nodes]
  }
  const branchIds = new Set(exclusions.flatMap((item) => item.branchNodes.map((n) => n.id)))
  const branchKeys = new Set(
    exclusions.flatMap((item) =>
      item.branchNodes.map((n) => `${n.kind}:${n.title.trim().toLowerCase()}`),
    ),
  )
  const manualTitles = new Set(
    exclusions
      .filter((item) => item.branchNodes.length === 0)
      .map((item) => item.title.trim().toLowerCase()),
  )
  const directRemoved = new Set(
    nodes
      .filter(
        (node) =>
          node.kind !== 'project' &&
          (branchIds.has(node.id) ||
            branchKeys.has(`${node.kind}:${node.title.trim().toLowerCase()}`) ||
            manualTitles.has(node.title.trim().toLowerCase())),
      )
      .map((node) => node.id),
  )
  if (directRemoved.size === 0) {
    return [...nodes]
  }
  const removed = new Set<string>()
  for (const id of directRemoved) {
    removed.add(id)
    for (const descendantId of getDescendantIds(nodes, id)) {
      removed.add(descendantId)
    }
  }
  return nodes.filter((node) => !removed.has(node.id))
}
function mergeUpdatedRequirements(
  current: ProjectFeatureCanvasState,
  project: ProjectRecord,
  nextDiscoveryRevision: string,
  nextStackRevision: string,
): ProjectFeatureCanvasState {
  const candidate = buildInitialCanvasStateFromHandoff(project)
  if (!candidate) {
    return {
      ...current,
      discoveryRevision: nextDiscoveryRevision,
      stackRevision: nextStackRevision,
      updatedAt: new Date().toISOString(),
    }
  }

  const existingIds = new Set(current.nodes.map((n) => n.id))
  const existingTitles = new Set(current.nodes.map((n) => `${n.kind}:${n.title.toLowerCase()}`))
  const nextNodes = [...current.nodes]
  const nextPositions = { ...current.positions }

  const candidateNodes = filterExcludedCandidateNodes(candidate.nodes, getScopeExclusions(current))
  for (const node of candidateNodes) {
    if (node.kind === 'project') {
      continue
    }
    const key = `${node.kind}:${node.title.toLowerCase()}`
    if (existingIds.has(node.id) || existingTitles.has(key)) {
      continue
    }
    const parentExists = !node.parentId || nextNodes.some((n) => n.id === node.parentId)
    if (!parentExists) {
      continue
    }
    nextNodes.push(node)
    if (candidate.positions[node.id]) {
      nextPositions[node.id] = candidate.positions[node.id]!
    }
  }

  return {
    ...current,
    nodes: nextNodes,
    positions: nextPositions,
    discoveryRevision: nextDiscoveryRevision,
    stackRevision: nextStackRevision,
    hierarchyRevision: computeHierarchyRevision(nextNodes, getScopeExclusions(current)),
    partialGeneration: null,
    updatedAt: new Date().toISOString(),
  }
}

function getTechStackDraftForRegeneration(project: ProjectRecord): ProjectTechStackDraft | null {
  if (project.techStackDraft) {
    return project.techStackDraft
  }

  const handoff = project.featureGenerationHandoff
  if (!handoff) {
    return null
  }

  return {
    projectId: project.id,
    discoveryRevision: handoff.discoveryRevision,
    stackRevision: handoff.stackRevision,
    categories: handoff.categories,
    baseline: null,
    selections: handoff.selections,
    customTechnologies: handoff.customTechnologies,
    compatibility: {
      stackRevision: handoff.stackRevision,
      status: 'unverified',
      issues: [],
    },
    updatedAt: handoff.generatedAt,
  }
}

export function FeatureCanvasPage(props: FeatureCanvasPageProps) {
  return (
    <GenerationWorkflowBoundary
      projectId={props.projectId}
      overrides={{
        projectService: props.projectService,
        prdGenerationService: props.prdGenerationService,
        prdDelayMs: props.prdDelayMs,
        simulatePrdOutcome: props.simulatePrdOutcome,
        planTier: props.planTier,
      }}
    >
      <FeatureCanvasPageContent key={props.projectId} {...props} />
    </GenerationWorkflowBoundary>
  )
}

function FeatureCanvasPageContent({
  projectId,
  returnTo,
  returnTaskView,
  referenceMode = false,
  onReferenceBack,
  projectService = mockProjectService,
  techStackService = mockTechStackService,
}: FeatureCanvasPageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const navigate = useNavigate()
  const generation = useGenerationWorkflow(projectId)

  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const saveMutation = useSaveFeatureCanvasMutation(ownerId, projectService)

  const storeProjectId = useFeatureCanvasStore((s) => s.projectId)
  const canvasState = useFeatureCanvasStore((s) => s.canvasState)
  const selectedNodeIds = useFeatureCanvasStore((s) => s.selectedNodeIds)
  const inspectorOpen = useFeatureCanvasStore((s) => s.inspectorOpen)
  const toolMode = useFeatureCanvasStore((s) => s.toolMode)
  const saveStatus = useFeatureCanvasStore((s) => s.saveStatus)
  const saveErrorMessage = useFeatureCanvasStore((s) => s.saveErrorMessage)

  const initializeProjectCanvas = useFeatureCanvasStore((s) => s.initializeProjectCanvas)
  const applyCanvasState = useFeatureCanvasStore((s) => s.applyCanvasState)
  const beginAutoLayout = useFeatureCanvasStore((s) => s.beginAutoLayout)
  const applyAutoLayoutResult = useFeatureCanvasStore((s) => s.applyAutoLayoutResult)
  const failAutoLayout = useFeatureCanvasStore((s) => s.failAutoLayout)
  const toggleCollapseNode = useFeatureCanvasStore((s) => s.toggleCollapseNode)
  const setSelection = useFeatureCanvasStore((s) => s.setSelection)
  const clearSelection = useFeatureCanvasStore((s) => s.clearSelection)
  const setInspectorOpen = useFeatureCanvasStore((s) => s.setInspectorOpen)
  const setToolMode = useFeatureCanvasStore((s) => s.setToolMode)
  const setViewport = useFeatureCanvasStore((s) => s.setViewport)
  const markSaving = useFeatureCanvasStore((s) => s.markSaving)
  const markSaved = useFeatureCanvasStore((s) => s.markSaved)
  const markSaveError = useFeatureCanvasStore((s) => s.markSaveError)

  const [scopeView, setScopeView] = useState<ScopeView>('map')
  const [scopeDialog, setScopeDialog] = useState<ScopeDialog | null>(null)
  const [isRegeneratingFeatures, setIsRegeneratingFeatures] = useState(false)
  const [isFeatureGenerationVisible, setIsFeatureGenerationVisible] = useState(false)
  const [fitViewNonce, setFitViewNonce] = useState(0)
  const [inlineToast, setInlineToast] = useState<string | null>(null)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [isSavingAndExiting, setIsSavingAndExiting] = useState(false)
  const initialLayoutProjectRef = useRef<string | null>(null)
  const lastAutoLayoutRevisionRef = useRef<string | null>(null)
  const lastCollapsedSignatureRef = useRef('')
  const featureGenerationAbortRef = useRef<AbortController | null>(null)
  const featureGenerationTokenRef = useRef(0)
  const featureGenerationInFlightRef = useRef(false)
  const featureGenerationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const project = projectQuery.data ?? null
  const sitemap = useSitemapWorkspace({
    project,
    canvasState,
    ownerId,
    projectService,
    referenceMode,
  })
  const sitemapState = sitemap.state
  const sitemapSaveStatus = sitemap.saveStatus
  const persistSitemapNow = sitemap.persistNow
  const ensureSitemapPersisted = useCallback(async () => {
    if (!sitemapState || sitemapSaveStatus === 'saved') return true
    return persistSitemapNow()
  }, [sitemapState, sitemapSaveStatus, persistSitemapNow])
  const wireframe = useWireframeWorkspace({
    project,
    sitemapState: sitemap.state,
    ownerId,
    projectService,
    referenceMode,
    ensureSitemapPersisted,
    readSitemapState: sitemap.getState,
    sitemapActions: {
      renameSection: sitemap.renameSection,
      reorderSection: sitemap.reorderSection,
      addSection: sitemap.addSection,
      deleteSection: sitemap.deleteSection,
    },
  })

  // Hydrate Feature Canvas store once per project load cleanly (persisting existing edits!)
  useEffect(() => {
    if (!project) {
      return
    }
    if (storeProjectId === project.id && canvasState) {
      return
    }
    if (project.featureCanvasState) {
      initializeProjectCanvas(project.id, project.featureCanvasState)
      return
    }
    if (project.featureGenerationHandoff) {
      const seeded = buildInitialCanvasStateFromHandoff(project)
      if (seeded) {
        initializeProjectCanvas(project.id, seeded)
      }
    }
  }, [canvasState, initializeProjectCanvas, project, storeProjectId])

  // Track browser connectivity
  useEffect(() => {
    function handleOnline() {
      setIsOnline(true)
    }
    function handleOffline() {
      setIsOnline(false)
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      if (featureGenerationTimerRef.current) {
        clearTimeout(featureGenerationTimerRef.current)
      }
      featureGenerationAbortRef.current?.abort()
    }
  }, [])

  // Run initial ELK auto layout once when seeded first time (hasInitialLayout === false)
  const runAutoLayout = useCallback(async () => {
    const current = useFeatureCanvasStore.getState().canvasState
    if (!current || current.nodes.length === 0) {
      return
    }
    const opId = beginAutoLayout()
    const expectedRevision = current.hierarchyRevision
    const visibleNodes = getVisibleHierarchyProjection(
      current.nodes,
      current.collapsedIds,
    ).visibleNodes
    try {
      const result = await runAutoLayoutInWorker({
        operationId: opId,
        hierarchyRevision: expectedRevision,
        nodes: visibleNodes,
      })
      const applied = applyAutoLayoutResult(
        result.operationId,
        result.hierarchyRevision,
        result.positions,
      )
      if (applied) {
        setFitViewNonce((n) => n + 1)
      }
    } catch {
      // A worker failure must not block planning. The deterministic layout is
      // synchronous and produces the same hierarchy arrangement, so recover on
      // the main thread instead of surfacing a transient layout error.
      try {
        const applied = applyAutoLayoutResult(
          opId,
          expectedRevision,
          computeDeterministicHierarchyPositions(visibleNodes),
        )
        if (applied) {
          setFitViewNonce((n) => n + 1)
        }
      } catch {
        failAutoLayout(opId)
      }
    }
  }, [applyAutoLayoutResult, beginAutoLayout, failAutoLayout])

  useEffect(() => {
    if (
      canvasState &&
      !canvasState.hasInitialLayout &&
      initialLayoutProjectRef.current !== canvasState.projectId
    ) {
      initialLayoutProjectRef.current = canvasState.projectId
      void runAutoLayout()
    }
  }, [canvasState, runAutoLayout])
  // Re-run deterministic layout after structural changes (hierarchy revision bump).
  useEffect(() => {
    if (!canvasState || canvasState.nodes.length === 0) {
      return
    }
    if (!canvasState.hasInitialLayout) {
      lastAutoLayoutRevisionRef.current = canvasState.hierarchyRevision
      return
    }
    const rev = canvasState.hierarchyRevision
    if (lastAutoLayoutRevisionRef.current === rev) {
      return
    }
    lastAutoLayoutRevisionRef.current = rev
    void runAutoLayout()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    canvasState?.hierarchyRevision,
    canvasState?.hasInitialLayout,
    canvasState?.nodes.length,
    runAutoLayout,
  ])
  // Re-run deterministic layout on branch expand/collapse so visible spacing stays correct.
  useEffect(() => {
    if (!canvasState || canvasState.nodes.length === 0) {
      return
    }
    const sig = canvasState.collapsedIds.join(',')
    if (!canvasState.hasInitialLayout) {
      lastCollapsedSignatureRef.current = sig
      return
    }
    if (lastCollapsedSignatureRef.current === sig) {
      return
    }
    lastCollapsedSignatureRef.current = sig
    void runAutoLayout()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasState?.hasInitialLayout, canvasState?.collapsedIds?.join(','), runAutoLayout])

  // Debounced autosave
  const persistCanvasNow = useCallback(
    async (stateToPersist: ProjectFeatureCanvasState): Promise<boolean> => {
      if (!project) {
        return false
      }
      // Reference mode never persists confirmed planning data.
      if (referenceMode) {
        return true
      }
      if (!isOnline) {
        markSaveError('Offline — changes buffered locally.')
        return false
      }
      markSaving()
      try {
        const saved = await saveMutation.mutateAsync({
          projectId: project.id,
          featureCanvasState: stateToPersist,
        })
        markSaved(saved.updatedAt)
        return true
      } catch (err) {
        markSaveError(err instanceof Error ? err.message : "Couldn't save")
        return false
      }
    },
    [isOnline, markSaveError, markSaved, markSaving, project, referenceMode, saveMutation],
  )

  useEffect(() => {
    if (referenceMode) {
      return undefined
    }
    if (!project || !canvasState || saveStatus !== 'dirty') {
      return undefined
    }
    const timer = window.setTimeout(() => {
      void persistCanvasNow(canvasState)
    }, 550)
    return () => window.clearTimeout(timer)
  }, [canvasState, persistCanvasNow, project, referenceMode, saveStatus])

  // Computed validation & counts
  const counts = useMemo(
    () =>
      canvasState
        ? computeHierarchyCounts(canvasState.nodes)
        : { moduleCount: 0, featureCount: 0, subfeatureCount: 0 },
    [canvasState],
  )
  const validation = useMemo(
    () =>
      canvasState
        ? validateHierarchy(canvasState.nodes)
        : { valid: true, rootId: null, issues: [], invalidParentNodeIds: [] },
    [canvasState],
  )

  const requirementsChanged = useMemo(() => {
    if (!project || !canvasState || !project.confirmedDiscovery || !project.techStackDraft) {
      return false
    }
    const latestDiscoveryRev = computeDiscoveryRevision(project.confirmedDiscovery)
    const latestStackRev = computeStackRevision(project.techStackDraft)
    return (
      canvasState.discoveryRevision !== latestDiscoveryRev ||
      canvasState.stackRevision !== latestStackRev
    )
  }, [canvasState, project])

  const selectedNodes = useMemo(() => {
    if (!canvasState) {
      return []
    }
    const byId = new Map(canvasState.nodes.map((n) => [n.id, n]))
    return selectedNodeIds
      .map((id) => byId.get(id))
      .filter((item): item is FeatureHierarchyNode => Boolean(item))
  }, [canvasState, selectedNodeIds])

  const rootNode = useMemo(
    () => canvasState?.nodes.find((n) => n.kind === 'project') ?? null,
    [canvasState],
  )

  const displayProjectName = rootNode?.title ?? project?.name ?? 'Untitled project'

  const applyScopeCommand = useCallback(
    (result: CommandResult & { createdNodeId?: string }): string | undefined => {
      if (!result.ok || !result.nextState) {
        return result.error ?? 'Could not complete this change.'
      }
      applyCanvasState(result.nextState)
      return undefined
    },
    [applyCanvasState],
  )

  const handleScopeAddNode = useCallback(
    (payload: {
      kind: 'module' | 'feature' | 'subfeature'
      parentId: string | null
      title: string
      description: string
      priority: FeaturePriority | null
    }): string | undefined => {
      if (referenceMode || !canvasState) return 'This scope is read-only.'
      const parentId =
        payload.kind === 'module'
          ? (canvasState.nodes.find((n) => n.kind === 'project')?.id ?? payload.parentId ?? '')
          : (payload.parentId ?? '')
      const error = applyScopeCommand(
        commandAddNode(canvasState, {
          kind: payload.kind,
          parentId,
          title: payload.title,
          description: payload.description,
          priority: payload.priority,
        }),
      )
      return error
    },
    [applyScopeCommand, canvasState, referenceMode],
  )

  const handleScopeEditNode = useCallback(
    (payload: {
      nodeId: string
      title: string
      description: string
      priority: FeaturePriority | null
      parentId: string | null
    }): string | undefined => {
      if (referenceMode || !canvasState) return 'This scope is read-only.'
      return applyScopeCommand(
        commandUpdateNode(canvasState, {
          nodeId: payload.nodeId,
          title: payload.title,
          description: payload.description,
          priority: payload.priority,
          parentId: payload.parentId,
        }),
      )
    },
    [applyScopeCommand, canvasState, referenceMode],
  )

  const handleScopeChangePriority = useCallback(
    (nodeId: string, priority: FeaturePriority | null) => {
      if (referenceMode || !canvasState) return
      const node = canvasState.nodes.find((n) => n.id === nodeId)
      if (!node) return
      const error = applyScopeCommand(
        commandUpdateNode(canvasState, {
          nodeId,
          title: node.title,
          description: node.description,
          priority,
          parentId: node.parentId,
        }),
      )
      if (error) setInlineToast(error)
    },
    [applyScopeCommand, canvasState, referenceMode],
  )

  const handleScopeMoveNode = useCallback(
    (nodeId: string, direction: 'up' | 'down') => {
      if (referenceMode || !canvasState) return
      const error = applyScopeCommand(commandReorderNode(canvasState, nodeId, direction))
      if (error) setInlineToast(error)
    },
    [applyScopeCommand, canvasState, referenceMode],
  )

  const handleScopeDeleteNode = useCallback(
    (nodeId: string): string | undefined => {
      if (referenceMode || !canvasState) return 'This scope is read-only.'
      return applyScopeCommand(commandDeleteBranches(canvasState, [nodeId]))
    },
    [applyScopeCommand, canvasState, referenceMode],
  )

  const openAddChildDialog = useCallback((node: FeatureHierarchyNode) => {
    if (node.kind === 'subfeature') {
      return
    }
    const nodeKind: 'module' | 'feature' | 'subfeature' =
      node.kind === 'project' ? 'module' : node.kind === 'module' ? 'feature' : 'subfeature'
    setScopeDialog({ kind: 'add-node', nodeKind, parentId: node.id })
  }, [])

  const handleUpdateFeaturesFromRequirements = useCallback(() => {
    if (referenceMode) {
      return
    }
    if (!project || !canvasState || !project.confirmedDiscovery || !project.techStackDraft) {
      return
    }
    const nextDiscoveryRev = computeDiscoveryRevision(project.confirmedDiscovery)
    const nextStackRev = computeStackRevision(project.techStackDraft)
    const merged = mergeUpdatedRequirements(canvasState, project, nextDiscoveryRev, nextStackRev)
    applyCanvasState(merged)
    void runAutoLayout()
  }, [applyCanvasState, canvasState, project, referenceMode, runAutoLayout])

  const handleRegenerateHierarchy = useCallback(async () => {
    if (referenceMode) {
      return
    }
    if (featureGenerationInFlightRef.current) {
      return
    }
    const confirmedDiscovery =
      project?.confirmedDiscovery ?? project?.featureGenerationHandoff?.confirmedDiscovery
    const techStackDraft = project ? getTechStackDraftForRegeneration(project) : null
    if (!project || !confirmedDiscovery || !techStackDraft) {
      setInlineToast('Complete Discovery and Tech Stack before regenerating the hierarchy.')
      return
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setInlineToast('Reconnect to regenerate the feature hierarchy.')
      return
    }

    const current = useFeatureCanvasStore.getState().canvasState
    if (!current) {
      setInlineToast('The feature hierarchy is still loading. Try again in a moment.')
      return
    }
    const currentCounts = computeHierarchyCounts(current.nodes)
    if (validateHierarchy(current.nodes).valid && currentCounts.moduleCount > 0) {
      setInlineToast('This hierarchy is valid, so it was left unchanged.')
      return
    }

    const controller = new AbortController()
    featureGenerationAbortRef.current = controller
    featureGenerationInFlightRef.current = true
    const token = ++featureGenerationTokenRef.current
    const expectedRevision = current.hierarchyRevision
    setInlineToast(null)
    setIsRegeneratingFeatures(true)
    setIsFeatureGenerationVisible(false)
    if (featureGenerationTimerRef.current) {
      clearTimeout(featureGenerationTimerRef.current)
    }
    featureGenerationTimerRef.current = setTimeout(() => {
      featureGenerationTimerRef.current = null
      setIsFeatureGenerationVisible(true)
    }, GENERATION_STATE_VISIBILITY_DELAY_MS)

    try {
      const handoff = await techStackService.generateFeatures({
        projectId: project.id,
        projectName: project.name,
        confirmedDiscovery,
        draft: techStackDraft,
        operationId: `recovery_${project.id}_${Date.now()}`,
        signal: controller.signal,
      })

      if (controller.signal.aborted || featureGenerationTokenRef.current !== token) {
        return
      }

      const latest = useFeatureCanvasStore.getState().canvasState
      if (!latest || latest.hierarchyRevision !== expectedRevision) {
        setInlineToast('The hierarchy changed during regeneration. Your latest changes were kept.')
        return
      }

      const regeneratedBase = buildInitialCanvasStateFromHandoff({
        ...project,
        featureGenerationHandoff: handoff,
      })
      const preservedExclusions = getScopeExclusions(latest)
      const regenerated = regeneratedBase
        ? {
            ...regeneratedBase,
            nodes: filterExcludedCandidateNodes(regeneratedBase.nodes, preservedExclusions),
            scopeExclusions: preservedExclusions,
          }
        : null
      if (regenerated) {
        regenerated.hierarchyRevision = computeHierarchyRevision(
          regenerated.nodes,
          preservedExclusions,
        )
      }
      if (
        !regenerated ||
        !validateHierarchy(regenerated.nodes).valid ||
        computeHierarchyCounts(regenerated.nodes).moduleCount === 0
      ) {
        throw new Error('The feature generator returned an incomplete hierarchy.')
      }

      applyCanvasState(regenerated)
      const didSave = await persistCanvasNow(regenerated)
      if (!didSave) {
        setInlineToast('The new hierarchy is ready, but it could not be saved yet.')
      }
    } catch (error) {
      if (controller.signal.aborted || featureGenerationTokenRef.current !== token) {
        return
      }
      setInlineToast(
        error instanceof TechStackOperationError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Could not regenerate the feature hierarchy. Try again.',
      )
    } finally {
      if (featureGenerationTokenRef.current === token) {
        featureGenerationInFlightRef.current = false
        featureGenerationAbortRef.current = null
        if (featureGenerationTimerRef.current) {
          clearTimeout(featureGenerationTimerRef.current)
          featureGenerationTimerRef.current = null
        }
        setIsRegeneratingFeatures(false)
        setIsFeatureGenerationVisible(false)
      }
    }
  }, [applyCanvasState, persistCanvasNow, project, referenceMode, techStackService])

  const executePrdGeneration = useCallback(async () => {
    if (referenceMode) {
      return
    }
    if (!project || !canvasState || generation.isActive('prd')) {
      return
    }
    if (!validation.valid) {
      setInlineToast('Fix the invalid hierarchy before generating the Spec.')
      return
    }
    if (counts.moduleCount === 0) {
      setInlineToast('Regenerate the feature hierarchy before generating the Spec.')
      return
    }

    if (saveStatus === 'dirty' || saveStatus === 'error') {
      const saved = await persistCanvasNow(canvasState)
      if (!saved) {
        setInlineToast("Couldn't save your scope before generating the Spec.")
        return
      }
    }
    if (sitemap.state && sitemap.saveStatus !== 'saved') {
      const saved = await sitemap.persistNow()
      if (!saved) {
        setInlineToast("Couldn't save Sitemap changes before generating the Spec.")
        return
      }
    }
    if (wireframe.state && wireframe.saveStatus !== 'saved') {
      const saved = await wireframe.persistNow()
      if (!saved) {
        setInlineToast("Couldn't save Wireframe changes before generating the Spec.")
        return
      }
    }

    const result = generation.startSpecGeneration({
      project,
      canvasState,
    })
    if (!result.ok) {
      setInlineToast(result.error ?? "Couldn't start Spec generation.")
      return
    }

    await navigate({
      to: '/projects/$projectId/prd',
      params: { projectId: project.id },
    })
  }, [
    canvasState,
    counts.moduleCount,
    generation,
    navigate,
    persistCanvasNow,
    project,
    referenceMode,
    saveStatus,
    sitemap,
    validation.valid,
    wireframe,
  ])

  const handleSaveAndExit = useCallback(async () => {
    setIsSavingAndExiting(true)
    if (canvasState) {
      await persistCanvasNow(canvasState)
    }
    if (sitemap.state) {
      await sitemap.persistNow()
    }
    if (wireframe.state) {
      await wireframe.persistNow()
    }
    setIsSavingAndExiting(false)
    await navigate({ to: '/app' })
  }, [canvasState, navigate, persistCanvasNow, sitemap, wireframe])

  const handleBackToWorkspace = useCallback(async () => {
    if (!referenceMode && canvasState && saveStatus === 'dirty') {
      await persistCanvasNow(canvasState)
    }
    if (!referenceMode && sitemap.state && sitemap.saveStatus === 'dirty') {
      await sitemap.persistNow()
    }
    if (!referenceMode && wireframe.state && wireframe.saveStatus !== 'saved') {
      await wireframe.persistNow()
    }
    if (!returnTo) {
      await navigate({ to: '/app' })
      return
    }
    if (returnTo === 'tasks') {
      await navigate({
        to: '/projects/$projectId/tasks',
        params: { projectId },
        search: { view: returnTaskView ? normalizeTaskViewId(returnTaskView) : undefined },
      })
      return
    }
    await navigate({
      to:
        returnTo === 'ac'
          ? '/projects/$projectId/ac'
          : returnTo === 'design'
            ? '/projects/$projectId/design'
            : '/projects/$projectId/prd',
      params: { projectId },
    })
  }, [
    canvasState,
    navigate,
    persistCanvasNow,
    projectId,
    referenceMode,
    returnTaskView,
    returnTo,
    saveStatus,
    sitemap,
    wireframe,
  ])

  // Loading & Error / Guard States
  if (projectQuery.isLoading) {
    return <GenerationStateScreen label="Loading your scope" />
  }

  if (projectQuery.isError) {
    return (
      <FeatureLoadFailureState
        projectId={projectId}
        message={projectQuery.error.message || 'Unable to load scope hierarchy.'}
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
          Restore this project from your Archived projects library before editing the scope.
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

  if (!canvasState && !project.featureGenerationHandoff && !project.featureCanvasState) {
    return (
      <FeatureLoadFailureState
        projectId={project.id}
        projectName={project.name}
        message="This project has not completed feature generation from Tech Stack yet."
        onRetry={() => void projectQuery.refetch()}
      />
    )
  }

  if (isRegeneratingFeatures && isFeatureGenerationVisible) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <ProjectHeader
          projectLabel={displayProjectName}
          mode="features"
          activeStage="features"
          completedStages={['idea', 'discovery', 'tech-stack']}
          persistenceStatus={saveStatus}
          persistenceNearProject
          workspaceNavigation={
            returnTo
              ? { label: 'Back to workspace', onBack: () => void handleBackToWorkspace() }
              : undefined
          }
          hideStageIndicator={Boolean(returnTo)}
          onRetrySave={() => canvasState && void persistCanvasNow(canvasState)}
          onSaveAndExit={() => void handleSaveAndExit()}
          isSavingExit={isSavingAndExiting || isRegeneratingFeatures}
          stageClassName="hidden lg:flex"
        />
        <main className="flex flex-1 items-center justify-center">
          <GenerationState operation="features" />
        </main>
      </div>
    )
  }

  const activeNodes = canvasState?.nodes ?? []
  const collapsedIds = canvasState?.collapsedIds ?? []
  const activeSaveStatus =
    scopeView === 'sitemap'
      ? sitemap.saveStatus
      : scopeView === 'wireframe'
        ? wireframe.saveStatus
        : saveStatus
  const activeSaveErrorMessage =
    scopeView === 'sitemap'
      ? sitemap.saveErrorMessage
      : scopeView === 'wireframe'
        ? wireframe.saveErrorMessage
        : saveErrorMessage

  const retryActiveSave = () => {
    if (scopeView === 'sitemap') {
      void sitemap.persistNow().then((ok) => {
        if (!ok) {
          setInlineToast(sitemap.saveErrorMessage ?? "Couldn't save sitemap.")
        }
      })
      return
    }
    if (scopeView === 'wireframe') {
      void wireframe.persistNow().then((ok) => {
        if (!ok) {
          setInlineToast(wireframe.saveErrorMessage ?? "Couldn't save wireframe.")
        }
      })
      return
    }
    if (canvasState) {
      void persistCanvasNow(canvasState)
    }
  }

  // Prioritize active recovery banner
  let activeBanner: CanvasShellRecoveryBanner | null = null
  if (!validation.valid || counts.moduleCount === 0) {
    activeBanner = {
      kind: 'invalid-parent',
      title: validation.valid
        ? 'Scope hierarchy is incomplete'
        : 'Some features need a valid parent',
      description: validation.valid
        ? 'Generate a complete hierarchy from the project requirements before creating a Spec.'
        : 'Regenerate the hierarchy from confirmed requirements before creating a Spec.',
      actionLabel: 'Regenerate hierarchy',
      onAction: () => void handleRegenerateHierarchy(),
      actionBusy: isRegeneratingFeatures,
    }
  } else if (!isOnline) {
    activeBanner = {
      kind: 'offline',
      title: 'Network connection interrupted',
      description: 'Changes stay buffered locally until connection returns.',
      actionLabel: 'Retry sync',
      onAction: retryActiveSave,
    }
  } else if (activeSaveStatus === 'error') {
    activeBanner = {
      kind: 'save-error',
      title: "Couldn't save changes",
      description: activeSaveErrorMessage ?? 'Please retry saving to persist your updates.',
      actionLabel: 'Retry',
      onAction: retryActiveSave,
    }
  } else if (requirementsChanged) {
    activeBanner = {
      kind: 'requirements-changed',
      title: 'Requirements changed',
      description: 'Discovery or Tech Stack changed since this scope was generated.',
      actionLabel: 'Update scope',
      onAction: handleUpdateFeaturesFromRequirements,
    }
  } else if (canvasState?.partialGeneration) {
    activeBanner = {
      kind: 'partial-generation',
      title: 'Partial scope generation',
      description: `${canvasState.partialGeneration.generatedCount} of ${canvasState.partialGeneration.expectedCount} modules were generated.`,
      actionLabel: 'Retry',
      onAction: handleUpdateFeaturesFromRequirements,
    }
  }

  if (referenceMode && activeBanner) {
    activeBanner = {
      ...activeBanner,
      actionLabel: undefined,
      onAction: undefined,
      actionBusy: false,
    }
  }

  const singleSelectedNode = selectedNodes.length === 1 ? selectedNodes[0]! : null
  const showInspector = inspectorOpen && selectedNodes.length > 0

  const mapInspectorPanel = showInspector ? (
    <aside
      aria-label="Node inspector"
      className="fixed inset-x-0 bottom-0 z-40 max-h-[534px] rounded-t-[16px] border-t border-border bg-surface shadow-[var(--shadow-composer)] md:static md:z-auto md:h-full md:max-h-none md:w-[320px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l"
    >
      {singleSelectedNode ? (
        <NodeInspector
          key={`${singleSelectedNode.id}:${singleSelectedNode.title}:${singleSelectedNode.description}:${singleSelectedNode.parentId ?? ''}:${singleSelectedNode.priority ?? ''}`}
          node={singleSelectedNode}
          allNodes={activeNodes}
          collapsed={collapsedIds.includes(singleSelectedNode.id)}
          editable={!referenceMode}
          onChangePriority={handleScopeChangePriority}
          onEditNode={(node) => setScopeDialog({ kind: 'edit-node', nodeId: node.id })}
          onAddChild={openAddChildDialog}
          onMoveNode={handleScopeMoveNode}
          onDeleteNode={(node) => setScopeDialog({ kind: 'delete-node', nodeId: node.id })}
          onClose={() => setInspectorOpen(false)}
          onSelectNode={(targetId) => setSelection([targetId], { openInspector: true })}
          onToggleCollapse={toggleCollapseNode}
        />
      ) : (
        <MultiSelectInspector
          selectedNodes={selectedNodes}
          onDone={() => clearSelection()}
          onBulkCollapseToggle={(collapse) => {
            if (!canvasState) return
            const targetSet = new Set(selectedNodes.map((n) => n.id))
            const nextCollapsed = collapse
              ? Array.from(new Set([...canvasState.collapsedIds, ...targetSet]))
              : canvasState.collapsedIds.filter((id) => !targetSet.has(id))
            applyCanvasState(
              { ...canvasState, collapsedIds: nextCollapsed },
              { recordHistory: false },
            )
          }}
        />
      )}
    </aside>
  ) : null

  const selectedSitemapPage = getSitemapPageById(sitemap.state, sitemap.selectedPageId)
  const sitemapInspectorPanel = selectedSitemapPage ? (
    <aside
      aria-label="Page inspector"
      className="fixed inset-x-0 bottom-0 z-40 max-h-[534px] rounded-t-[16px] border-t border-border bg-surface shadow-[var(--shadow-composer)] md:static md:z-auto md:h-full md:max-h-none md:w-[300px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l"
    >
      <SitemapInspector
        key={selectedSitemapPage.id}
        page={selectedSitemapPage}
        nodes={activeNodes}
        editable={!referenceMode}
        onChangeMeta={(patch) => sitemap.updatePageMeta(selectedSitemapPage.id, patch)}
        onOpenSettings={() => sitemap.setSettingsPageId(selectedSitemapPage.id)}
        onClose={() => sitemap.setSelectedPageId(null)}
      />
    </aside>
  ) : null

  const selectedWireframePage = getSitemapPageById(sitemap.state, wireframe.selectedPageId)
  const selectedWireframeArtifactPage = wireframe.selectedPageId
    ? (wireframe.state?.pages.find((page) => page.pageId === wireframe.selectedPageId) ?? null)
    : null
  const wireframeInspectorPanel =
    selectedWireframePage && selectedWireframeArtifactPage ? (
      <aside
        aria-label="Page inspector"
        className="fixed inset-x-0 bottom-0 z-40 max-h-[534px] rounded-t-[16px] border-t border-border bg-surface shadow-[var(--shadow-composer)] md:static md:z-auto md:h-full md:max-h-none md:w-[300px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l"
      >
        <WireframePageInspector
          key={selectedWireframePage.id}
          page={selectedWireframePage}
          wireframePage={selectedWireframeArtifactPage}
          nodes={activeNodes}
          editable={!referenceMode}
          selectedSectionId={wireframe.selectedSectionId}
          onChangeMeta={(patch) => sitemap.updatePageMeta(selectedWireframePage.id, patch)}
          onOpenSettings={() => sitemap.setSettingsPageId(selectedWireframePage.id)}
          onClose={() => wireframe.selectPage(null)}
          onRenameSection={(sectionId, title) =>
            wireframe.renameSection(selectedWireframePage.id, sectionId, title)
          }
          onReorderSection={(sectionId, direction) =>
            wireframe.reorderSection(selectedWireframePage.id, sectionId, direction)
          }
          onChangeSectionLayout={(sectionId, layout) =>
            wireframe.updateSectionLayout(selectedWireframePage.id, sectionId, layout)
          }
          onChangeSectionContent={(sectionId, content) =>
            wireframe.updateSectionContent(selectedWireframePage.id, sectionId, content)
          }
          onResetSection={(sectionId) =>
            wireframe.resetSectionToDefault(selectedWireframePage.id, sectionId)
          }
          onClearSection={wireframe.clearSectionSelection}
        />
      </aside>
    ) : null

  const activeInspector =
    scopeView === 'sitemap'
      ? sitemapInspectorPanel
      : scopeView === 'wireframe'
        ? wireframeInspectorPanel
        : mapInspectorPanel

  const settingsPage = getSitemapPageById(sitemap.state, sitemap.settingsPageId)

  return (
    <>
      <CanvasShell
        projectName={displayProjectName}
        saveStatus={activeSaveStatus}
        scopeView={scopeView}
        banner={activeBanner}
        inspectorAside={activeInspector}
        onScopeViewChange={setScopeView}
        onSaveAndExit={handleSaveAndExit}
        onGeneratePrd={() => void executePrdGeneration()}
        isGeneratingPrd={generation.isActive('prd')}
        onRetrySave={retryActiveSave}
        onNavigateStage={
          referenceMode
            ? undefined
            : async (stage) => {
                if (canvasState && saveStatus === 'dirty') {
                  await persistCanvasNow(canvasState)
                }
                if (sitemap.state && sitemap.saveStatus === 'dirty') {
                  await sitemap.persistNow()
                }
                if (wireframe.state && wireframe.saveStatus !== 'saved') {
                  await wireframe.persistNow()
                }
                await navigate({
                  to:
                    stage === 'discovery'
                      ? '/projects/$projectId/discovery'
                      : '/projects/$projectId/tech-stack',
                  params: { projectId: project.id },
                })
              }
        }
        isSavingAndExiting={isSavingAndExiting}
        referenceMode={referenceMode}
        workspaceNavigation={
          returnTo || referenceMode
            ? {
                label: 'Back to workspace',
                onBack: () =>
                  referenceMode && onReferenceBack
                    ? onReferenceBack()
                    : void handleBackToWorkspace(),
              }
            : undefined
        }
      >
        {/* Transient toast inside canvas */}
        {inlineToast ? (
          <div
            role="status"
            className="pointer-events-auto absolute top-14 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[9px] border border-danger/40 bg-surface-elevated px-3 py-1.5 text-[12px] text-foreground shadow-[var(--shadow-composer)]"
          >
            <span>{inlineToast}</span>
            <button
              type="button"
              onClick={() => setInlineToast(null)}
              className="text-foreground-muted hover:text-foreground"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {scopeView === 'sitemap' ? (
          <SitemapWorkspaceView
            workspace={sitemap}
            editable={!referenceMode}
            onOpenMap={() => setScopeView('map')}
            onError={(message) => setInlineToast(message)}
          />
        ) : scopeView === 'wireframe' ? (
          <WireframeWorkspaceView
            workspace={wireframe}
            sitemapState={sitemap.state}
            sitemapInsufficientReason={sitemap.insufficientReason}
            editable={!referenceMode}
            onOpenMap={() => setScopeView('map')}
            onOpenSitemap={() => setScopeView('sitemap')}
            onError={(message) => setInlineToast(message)}
          />
        ) : counts.moduleCount === 0 && rootNode ? (
          <EmptyHierarchyState projectName={displayProjectName} />
        ) : (
          <FeatureFlow
            nodes={activeNodes}
            positions={canvasState?.positions ?? {}}
            collapsedIds={collapsedIds}
            selectedNodeIds={selectedNodeIds}
            toolMode={toolMode}
            fitViewNonce={fitViewNonce}
            viewport={canvasState?.viewport ?? null}
            onSelectNodes={(nodeIds, openInspector) => setSelection(nodeIds, { openInspector })}
            onToggleCollapse={toggleCollapseNode}
            onChangeToolMode={setToolMode}
            onViewportChange={setViewport}
            onEscapeShortcut={() => {
              if (selectedNodeIds.length > 0) {
                clearSelection()
              }
            }}
          />
        )}
      </CanvasShell>
      <ScopeDialogs
        dialog={referenceMode ? null : scopeDialog}
        nodes={activeNodes}
        onClose={() => setScopeDialog(null)}
        onAddNode={handleScopeAddNode}
        onEditNode={handleScopeEditNode}
        onDeleteNode={handleScopeDeleteNode}
      />
      {!referenceMode && settingsPage ? (
        <SitemapPageSettingsDialog
          key={settingsPage.id}
          page={settingsPage}
          pages={sitemap.state?.pages ?? []}
          onClose={() => sitemap.setSettingsPageId(null)}
          onReparent={(pageId, targetParentId) => sitemap.reparentPage(pageId, targetParentId)}
          onReorder={(pageId, direction) => sitemap.reorderPage(pageId, direction)}
          onDelete={(pageId) => sitemap.deletePage(pageId)}
        />
      ) : null}
    </>
  )
}
