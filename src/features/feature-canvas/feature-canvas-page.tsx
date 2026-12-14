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
  useCompleteFeaturesGeneratePrdMutation,
  useProjectQuery,
  useSaveFeatureCanvasMutation,
} from '@/features/projects/hooks/use-projects'
import type { ProjectRecord } from '@/schemas/project'
import { normalizeTaskViewId } from '@/schemas/task'
import type { ProjectTechStackDraft } from '@/schemas/tech-stack'
import { computeDiscoveryRevision, computeStackRevision } from '@/schemas/tech-stack'
import { mockPrdGenerationService } from '@/services/mock/prd-generation'
import { mockProjectService } from '@/services/mock/projects'
import { mockTechStackService } from '@/services/mock/tech-stack'
import {
  PrdGenerationError,
  type PrdGenerationOutcome,
  type PrdGenerationService,
} from '@/services/prd-generation'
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
import {
  PrdGenerationStateView,
  type PrdGenerationUiPhase,
} from './components/prd-generation-state'
import { ScopeDialogs, type ScopeDialog } from './components/scope-dialogs'
import { ScopeExplorer, type ScopeFocusRequest } from './components/scope-explorer'
import type {
  FeatureHierarchyNode,
  FeaturePriority,
  ProjectFeatureCanvasState,
  ScopeExclusion,
} from './domain/hierarchy-schema'
import { computeHierarchyRevision } from './domain/hierarchy-schema'
import {
  commandAddExclusion,
  commandAddNode,
  commandDeleteBranches,
  commandExcludeBranch,
  commandIncludeManualExclusion,
  commandRemoveExclusion,
  commandReorderNode,
  commandRestoreExclusion,
  commandUpdateExclusion,
  commandUpdateNode,
  type CommandResult,
} from './domain/hierarchy-commands'
import {
  buildInitialCanvasStateFromHandoff,
  computeHierarchyCounts,
  getAncestorIds,
  getScopeExclusions,
  getVisibleHierarchyProjection,
} from './domain/hierarchy-selectors'
import {
  VALID_PARENT_KIND,
  getDescendantIds,
  validateHierarchy,
} from './domain/hierarchy-validation'
import { runAutoLayoutInWorker } from './layout/layout-worker'
import { useFeatureCanvasStore } from './store/feature-canvas-store'
export interface FeatureCanvasPageProps {
  projectId: string
  returnTo?: 'prd' | 'ac' | 'design' | 'tasks'
  returnTaskView?: 'phases' | 'canvas' | 'kanban' | 'list'
  /** Read-only reference mode: view interactions only, no planning mutations or persistence. */
  referenceMode?: boolean
  onReferenceBack?: () => void
  /**
   * Supplied by the planning boundary that wraps this editable canvas: it owns the
   * destination of a successful initial PRD commit, so the completion transition
   * produces one navigation outcome instead of competing redirects.
   */
  onInitialPrdCommitted?: () => void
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

export function FeatureCanvasPage({
  projectId,
  returnTo,
  returnTaskView,
  referenceMode = false,
  onReferenceBack,
  onInitialPrdCommitted,
  projectService = mockProjectService,
  techStackService = mockTechStackService,
  prdGenerationService = mockPrdGenerationService,
  prdDelayMs,
  simulatePrdOutcome,
  planTier,
}: FeatureCanvasPageProps) {
  const user = useMockSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const effectivePlanTier = planTier ?? 'free'
  const navigate = useNavigate()

  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const saveMutation = useSaveFeatureCanvasMutation(ownerId, projectService)
  const completePrdMutation = useCompleteFeaturesGeneratePrdMutation(ownerId, projectService)

  const storeProjectId = useFeatureCanvasStore((s) => s.projectId)
  const canvasState = useFeatureCanvasStore((s) => s.canvasState)
  const selectedNodeIds = useFeatureCanvasStore((s) => s.selectedNodeIds)
  const inspectorOpen = useFeatureCanvasStore((s) => s.inspectorOpen)
  const toolMode = useFeatureCanvasStore((s) => s.toolMode)
  const saveStatus = useFeatureCanvasStore((s) => s.saveStatus)
  const saveErrorMessage = useFeatureCanvasStore((s) => s.saveErrorMessage)
  const searchQuery = useFeatureCanvasStore((s) => s.searchQuery)

  const initializeProjectCanvas = useFeatureCanvasStore((s) => s.initializeProjectCanvas)
  const applyCanvasState = useFeatureCanvasStore((s) => s.applyCanvasState)
  const beginAutoLayout = useFeatureCanvasStore((s) => s.beginAutoLayout)
  const applyAutoLayoutResult = useFeatureCanvasStore((s) => s.applyAutoLayoutResult)
  const failAutoLayout = useFeatureCanvasStore((s) => s.failAutoLayout)
  const toggleCollapseNode = useFeatureCanvasStore((s) => s.toggleCollapseNode)
  const expandNodes = useFeatureCanvasStore((s) => s.expandNodes)
  const setSelection = useFeatureCanvasStore((s) => s.setSelection)
  const clearSelection = useFeatureCanvasStore((s) => s.clearSelection)
  const setInspectorOpen = useFeatureCanvasStore((s) => s.setInspectorOpen)
  const setToolMode = useFeatureCanvasStore((s) => s.setToolMode)
  const setViewport = useFeatureCanvasStore((s) => s.setViewport)
  const setSearchQuery = useFeatureCanvasStore((s) => s.setSearchQuery)
  const markSaving = useFeatureCanvasStore((s) => s.markSaving)
  const markSaved = useFeatureCanvasStore((s) => s.markSaved)
  const markSaveError = useFeatureCanvasStore((s) => s.markSaveError)

  const [scopeView, setScopeView] = useState<ScopeView>('explorer')
  const [scopeDialog, setScopeDialog] = useState<ScopeDialog | null>(null)
  const [explorerFocusRequest, setExplorerFocusRequest] = useState<ScopeFocusRequest | null>(null)
  const [isRegeneratingFeatures, setIsRegeneratingFeatures] = useState(false)
  const [isFeatureGenerationVisible, setIsFeatureGenerationVisible] = useState(false)
  const [focusNodeRequest, setFocusNodeRequest] = useState<{
    nodeId: string
    nonce: number
  } | null>(null)
  const [fitViewNonce, setFitViewNonce] = useState(0)
  const [inlineToast, setInlineToast] = useState<string | null>(null)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [isSavingAndExiting, setIsSavingAndExiting] = useState(false)
  const [prdPhase, setPrdPhase] = useState<PrdGenerationUiPhase | null>(null)
  const [isPrdLoadingVisible, setIsPrdLoadingVisible] = useState(false)
  const prdAbortRef = useRef<AbortController | null>(null)
  const prdVisibilityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prdGenerationInFlightRef = useRef(false)
  const initialLayoutProjectRef = useRef<string | null>(null)
  const lastAutoLayoutRevisionRef = useRef<string | null>(null)
  const lastCollapsedSignatureRef = useRef('')
  const featureGenerationAbortRef = useRef<AbortController | null>(null)
  const featureGenerationTokenRef = useRef(0)
  const featureGenerationInFlightRef = useRef(false)
  const featureGenerationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const project = projectQuery.data ?? null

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
      if (prdVisibilityTimerRef.current) {
        clearTimeout(prdVisibilityTimerRef.current)
      }
      if (featureGenerationTimerRef.current) {
        clearTimeout(featureGenerationTimerRef.current)
      }
      prdAbortRef.current?.abort()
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
    try {
      const result = await runAutoLayoutInWorker({
        operationId: opId,
        hierarchyRevision: expectedRevision,
        nodes: getVisibleHierarchyProjection(current.nodes, current.collapsedIds).visibleNodes,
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
      failAutoLayout(opId)
      setInlineToast("Auto layout couldn't complete. Try again.")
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

  const handleSelectSearchResult = useCallback(
    (nodeId: string) => {
      if (!canvasState) {
        return
      }
      if (scopeView === 'explorer') {
        setExplorerFocusRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }))
        setSelection([nodeId], { openInspector: true })
        return
      }
      const ancestors = getAncestorIds(canvasState.nodes, nodeId)
      expandNodes(ancestors)
      setSelection([nodeId], { openInspector: true })
      setFocusNodeRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }))
    },
    [canvasState, expandNodes, scopeView, setSelection],
  )

  const handleSelectExclusion = useCallback(
    (exclusionId: string) => {
      setScopeView('explorer')
      setExplorerFocusRequest((prev) => ({ exclusionId, nonce: (prev?.nonce ?? 0) + 1 }))
      clearSelection()
    },
    [clearSelection],
  )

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

  const focusExplorerNode = useCallback((nodeId: string) => {
    setScopeView('explorer')
    setExplorerFocusRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }))
  }, [])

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
      if (!error && payload.kind === 'module') {
        setScopeView('explorer')
      }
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

  const handleScopeExcludeNode = useCallback(
    (payload: { nodeId: string; reason: string }): string | undefined => {
      if (referenceMode || !canvasState) return 'This scope is read-only.'
      return applyScopeCommand(commandExcludeBranch(canvasState, payload.nodeId, payload.reason))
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

  const handleScopeAddExclusion = useCallback(
    (payload: { title: string; reason: string }): string | undefined => {
      if (referenceMode || !canvasState) return 'This scope is read-only.'
      return applyScopeCommand(commandAddExclusion(canvasState, payload))
    },
    [applyScopeCommand, canvasState, referenceMode],
  )

  const handleScopeEditExclusion = useCallback(
    (payload: { exclusionId: string; title: string; reason: string }): string | undefined => {
      if (referenceMode || !canvasState) return 'This scope is read-only.'
      return applyScopeCommand(commandUpdateExclusion(canvasState, payload))
    },
    [applyScopeCommand, canvasState, referenceMode],
  )

  const handleScopeRemoveExclusion = useCallback(
    (exclusionId: string) => {
      if (referenceMode || !canvasState) return
      const error = applyScopeCommand(commandRemoveExclusion(canvasState, exclusionId))
      if (error) setInlineToast(error)
    },
    [applyScopeCommand, canvasState, referenceMode],
  )

  const handleScopeRestoreSubmit = useCallback(
    (payload: { exclusionId: string; destinationParentId: string }): string | undefined => {
      if (referenceMode || !canvasState) return 'This scope is read-only.'
      const exclusion = getScopeExclusions(canvasState).find(
        (item) => item.id === payload.exclusionId,
      )
      const error = applyScopeCommand(
        commandRestoreExclusion(canvasState, payload.exclusionId, {
          destinationParentId: payload.destinationParentId,
        }),
      )
      if (!error && exclusion) {
        const branchIds = new Set(exclusion.branchNodes.map((n) => n.id))
        const root = exclusion.branchNodes.find((n) => !n.parentId || !branchIds.has(n.parentId))
        if (root) focusExplorerNode(root.id)
      }
      return error
    },
    [applyScopeCommand, canvasState, focusExplorerNode, referenceMode],
  )

  const handleScopeRestoreExclusion = useCallback(
    (exclusionId: string) => {
      if (referenceMode || !canvasState) return
      const exclusion = getScopeExclusions(canvasState).find((item) => item.id === exclusionId)
      if (!exclusion) return
      const branchIds = new Set(exclusion.branchNodes.map((n) => n.id))
      const root = exclusion.branchNodes.find((n) => !n.parentId || !branchIds.has(n.parentId))
      if (!root) {
        setScopeDialog({ kind: 'include-exclusion', exclusionId })
        return
      }
      const originalParent = canvasState.nodes.find((n) => n.id === root.parentId)
      const canRestoreInPlace =
        originalParent != null && originalParent.kind === VALID_PARENT_KIND[root.kind]
      if (!canRestoreInPlace) {
        setScopeDialog({ kind: 'restore-exclusion', exclusionId })
        return
      }
      const error = handleScopeRestoreSubmit({
        exclusionId,
        destinationParentId: root.parentId ?? '',
      })
      if (error) setInlineToast(error)
    },
    [canvasState, handleScopeRestoreSubmit, referenceMode],
  )

  const handleScopeIncludeExclusion = useCallback(
    (payload: {
      exclusionId: string
      parentId: string
      title: string
      description: string
      priority: FeaturePriority | null
    }): string | undefined => {
      if (referenceMode || !canvasState) return 'This scope is read-only.'
      const result = commandIncludeManualExclusion(canvasState, payload.exclusionId, {
        parentId: payload.parentId,
        title: payload.title,
        description: payload.description,
        priority: payload.priority,
      })
      const error = applyScopeCommand(result)
      if (!error && result.createdNodeId) {
        focusExplorerNode(result.createdNodeId)
      }
      return error
    },
    [applyScopeCommand, canvasState, focusExplorerNode, referenceMode],
  )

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
    if (!project || !canvasState || prdGenerationInFlightRef.current) {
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

    const controller = new AbortController()
    prdAbortRef.current = controller
    prdGenerationInFlightRef.current = true
    setIsPrdLoadingVisible(false)
    if (prdVisibilityTimerRef.current) {
      clearTimeout(prdVisibilityTimerRef.current)
    }
    prdVisibilityTimerRef.current = setTimeout(() => {
      prdVisibilityTimerRef.current = null
      setIsPrdLoadingVisible(true)
    }, GENERATION_STATE_VISIBILITY_DELAY_MS)
    setPrdPhase({ status: 'generating' })

    try {
      if (saveStatus === 'dirty') {
        await persistCanvasNow(canvasState)
      }
      if (controller.signal.aborted) {
        setPrdPhase(null)
        return
      }

      const handoff = await prdGenerationService.generateInitialPrd({
        project,
        canvasState,
        planTier: effectivePlanTier,
        signal: controller.signal,
        delayMs: prdDelayMs,
        simulateOutcome: simulatePrdOutcome,
      })

      if (controller.signal.aborted) {
        setPrdPhase(null)
        return
      }

      // This commit completes initial planning. Report the transition before it
      // lands, so the planning boundary navigates to the PRD workspace instead of
      // its completed-planning reference redirect.
      onInitialPrdCommitted?.()
      const savedProject = await completePrdMutation.mutateAsync({
        projectId: project.id,
        featureCanvasState: canvasState,
        initialPrdHandoff: handoff,
      })
      if (controller.signal.aborted) return
      markSaved(savedProject.updatedAt)
      if (!onInitialPrdCommitted) {
        // Without a planning boundary (isolated mounts) the canvas owns the transition.
        await navigate({
          to: '/projects/$projectId/prd',
          params: { projectId: project.id },
        })
      }
      if (!controller.signal.aborted) setPrdPhase(null)
    } catch (err) {
      if (err instanceof PrdGenerationError) {
        if (err.code === 'cancelled') {
          setPrdPhase(null)
          return
        }
        if (err.code === 'insufficient-usage') {
          setPrdPhase({
            status: 'insufficient-usage',
            message: err.message,
            canUpgrade: err.canUpgrade,
          })
          return
        }
        if (err.code === 'network-interrupted') {
          setPrdPhase({ status: 'network-interrupted', message: err.message })
          return
        }
        setPrdPhase({ status: 'failed', message: err.message })
        return
      }

      setPrdPhase({
        status: 'failed',
        message: err instanceof Error ? err.message : "Couldn't generate your Spec.",
      })
    } finally {
      prdGenerationInFlightRef.current = false
      prdAbortRef.current = null
      if (prdVisibilityTimerRef.current) {
        clearTimeout(prdVisibilityTimerRef.current)
        prdVisibilityTimerRef.current = null
      }
      setIsPrdLoadingVisible(false)
    }
  }, [
    canvasState,
    completePrdMutation,
    counts.moduleCount,
    effectivePlanTier,
    markSaved,
    navigate,
    onInitialPrdCommitted,
    persistCanvasNow,
    prdDelayMs,
    prdGenerationService,
    project,
    referenceMode,
    saveStatus,
    simulatePrdOutcome,
    validation.valid,
  ])

  const handleSaveAndExit = useCallback(async () => {
    if (canvasState) {
      setIsSavingAndExiting(true)
      await persistCanvasNow(canvasState)
      setIsSavingAndExiting(false)
    }
    await navigate({ to: '/app' })
  }, [canvasState, navigate, persistCanvasNow])

  const handleBackToWorkspace = useCallback(async () => {
    if (!referenceMode && canvasState && saveStatus === 'dirty') {
      await persistCanvasNow(canvasState)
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

  if (prdPhase && (prdPhase.status !== 'generating' || isPrdLoadingVisible)) {
    return (
      <PrdGenerationStateView
        projectName={displayProjectName}
        phase={prdPhase}
        onRetryGeneration={() => void executePrdGeneration()}
        onBackToCanvas={() => setPrdPhase(null)}
      />
    )
  }

  const activeNodes = canvasState?.nodes ?? []
  const collapsedIds = canvasState?.collapsedIds ?? []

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
      onAction: () => canvasState && void persistCanvasNow(canvasState),
    }
  } else if (saveStatus === 'error') {
    activeBanner = {
      kind: 'save-error',
      title: "Couldn't save changes",
      description: saveErrorMessage ?? 'Please retry saving to persist your updates.',
      actionLabel: 'Retry',
      onAction: () => canvasState && void persistCanvasNow(canvasState),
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

  const scopeExclusions = canvasState ? getScopeExclusions(canvasState) : []

  const inspectorPanel = showInspector ? (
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

  const scopeExplorer = (
    <ScopeExplorer
      nodes={activeNodes}
      exclusions={scopeExclusions}
      editable={!referenceMode}
      selectedNodeId={selectedNodeIds[0] ?? null}
      focusRequest={explorerFocusRequest}
      onSelectNode={(nodeId) => setSelection([nodeId], { openInspector: true })}
      onAddModule={() => setScopeDialog({ kind: 'add-node', nodeKind: 'module', parentId: null })}
      onAddFeature={(moduleId) =>
        setScopeDialog({ kind: 'add-node', nodeKind: 'feature', parentId: moduleId })
      }
      onAddSubfeature={(featureId) =>
        setScopeDialog({ kind: 'add-node', nodeKind: 'subfeature', parentId: featureId })
      }
      onEditNode={(nodeId) => setScopeDialog({ kind: 'edit-node', nodeId })}
      onChangePriority={handleScopeChangePriority}
      onMoveNode={handleScopeMoveNode}
      onExcludeNode={(nodeId) => setScopeDialog({ kind: 'exclude-node', nodeId })}
      onDeleteNode={(nodeId) => setScopeDialog({ kind: 'delete-node', nodeId })}
      onAddExclusion={() => setScopeDialog({ kind: 'add-exclusion' })}
      onEditExclusion={(exclusionId) => setScopeDialog({ kind: 'edit-exclusion', exclusionId })}
      onRemoveExclusion={handleScopeRemoveExclusion}
      onRestoreExclusion={handleScopeRestoreExclusion}
      onIncludeExclusion={(exclusionId) =>
        setScopeDialog({ kind: 'include-exclusion', exclusionId })
      }
    />
  )

  return (
    <>
      <CanvasShell
        projectName={displayProjectName}
        nodes={activeNodes}
        saveStatus={saveStatus}
        searchQuery={searchQuery}
        exclusions={scopeExclusions}
        scopeView={scopeView}
        banner={activeBanner}
        inspectorAside={inspectorPanel}
        onSearchQueryChange={setSearchQuery}
        onSelectSearchResult={handleSelectSearchResult}
        onSelectExclusion={handleSelectExclusion}
        onScopeViewChange={setScopeView}
        onSaveAndExit={handleSaveAndExit}
        onGeneratePrd={() => void executePrdGeneration()}
        onRetrySave={() => canvasState && void persistCanvasNow(canvasState)}
        onNavigateStage={
          referenceMode
            ? undefined
            : async (stage) => {
                if (canvasState && saveStatus === 'dirty') {
                  await persistCanvasNow(canvasState)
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
            className="pointer-events-auto absolute top-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[9px] border border-danger/40 bg-surface-elevated px-3 py-1.5 text-[12px] text-foreground shadow-[var(--shadow-composer)]"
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

        {scopeView === 'explorer' ? (
          scopeExplorer
        ) : counts.moduleCount === 0 && rootNode ? (
          <EmptyHierarchyState projectName={displayProjectName} />
        ) : (
          <FeatureFlow
            nodes={activeNodes}
            positions={canvasState?.positions ?? {}}
            collapsedIds={collapsedIds}
            selectedNodeIds={selectedNodeIds}
            searchQuery={searchQuery}
            toolMode={toolMode}
            focusNodeRequest={focusNodeRequest}
            fitViewNonce={fitViewNonce}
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
        exclusions={scopeExclusions}
        onClose={() => setScopeDialog(null)}
        onAddNode={handleScopeAddNode}
        onEditNode={handleScopeEditNode}
        onExcludeNode={handleScopeExcludeNode}
        onDeleteNode={handleScopeDeleteNode}
        onAddExclusion={handleScopeAddExclusion}
        onEditExclusion={handleScopeEditExclusion}
        onIncludeExclusion={handleScopeIncludeExclusion}
        onRestoreExclusion={handleScopeRestoreSubmit}
      />
    </>
  )
}
