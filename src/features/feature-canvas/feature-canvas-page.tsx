import { Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GenerationStateScreen } from '@/components/brand'
import { getButtonClassName } from '@/components/ui/button'
import type { ProjectRecord } from '@/schemas/project'
import { MissingDraftRecoveryCard } from '@/features/discovery/components/discovery-recovery-state'
import {
  useProjectQuery,
  useSaveFeatureCanvasMutation,
} from '@/features/projects/hooks/use-projects'
import { normalizeTaskViewId } from '@/schemas/task'
import { computeDiscoveryRevision, computeStackRevision } from '@/schemas/tech-stack'
import { serverProjectService } from '@/services/project-client'
import type { PrdGenerationOutcome, PrdGenerationService } from '@/services/prd-generation'
import {
  GenerationWorkflowBoundary,
  useGenerationWorkflow,
} from '@/features/generation/generation-workflow'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'
import { CanvasShell, type CanvasShellRecoveryBanner } from './components/canvas-shell'
import { FeatureFlow } from './components/feature-flow'
import { CanvasInlineError } from './components/canvas-inline-error'
import { EmptyHierarchyState, FeatureLoadFailureState } from './components/hierarchy-recovery'
import { hasAcceptedFeatureHierarchy, useScopeGeneration } from './hooks/use-scope-generation'
import { MultiSelectInspector } from './components/inspectors/multi-select-inspector'
import { NodeInspector } from './components/inspectors/node-inspector'
import {
  FEATURE_CANVAS_LAYOUT_VERSION,
  measureCapabilityNodeDimensions,
  type FeatureHierarchyNode,
  type ProjectFeatureCanvasState,
  type ViewportState,
} from './domain/hierarchy-schema'
import {
  buildInitialCanvasStateFromHandoff,
  computeDeterministicHierarchyPositions,
  computeHierarchyCounts,
  getVisibleHierarchyProjection,
} from './domain/hierarchy-selectors'
import { computeHierarchyLayoutPositions, type NodeDimensionsMap } from './layout/elk-layout'
import { validateHierarchy } from './domain/hierarchy-validation'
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
  prdGenerationService?: PrdGenerationService
  prdDelayMs?: number
  simulatePrdOutcome?: PrdGenerationOutcome
  planTier?: 'free' | 'pro' | 'max' | string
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
  projectService = serverProjectService,
}: FeatureCanvasPageProps) {
  const user = useSessionStore((state) => state.user)
  const ownerId = user?.id ?? 'user_demo'
  const navigate = useNavigate()
  const generation = useGenerationWorkflow(projectId)

  const projectQuery = useProjectQuery(ownerId, projectId, projectService)
  const saveMutation = useSaveFeatureCanvasMutation(ownerId, projectService)

  const storeProjectId = useFeatureCanvasStore((s) => s.projectId)
  const canvasState = useFeatureCanvasStore((s) => s.canvasState)
  const selectedNodeIds = useFeatureCanvasStore((s) => s.selectedNodeIds)
  const inspectorOpen = useFeatureCanvasStore((s) => s.inspectorOpen)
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
  const setViewport = useFeatureCanvasStore((s) => s.setViewport)
  const markSaving = useFeatureCanvasStore((s) => s.markSaving)
  const markSaved = useFeatureCanvasStore((s) => s.markSaved)
  const markSaveError = useFeatureCanvasStore((s) => s.markSaveError)

  const [fitViewNonce, setFitViewNonce] = useState(0)
  const [inlineToast, setInlineToast] = useState<string | null>(null)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [isSavingAndExiting, setIsSavingAndExiting] = useState(false)
  const [provisionalCollapsedIds, setProvisionalCollapsedIds] = useState<string[]>([])
  const [provisionalSelectedIds, setProvisionalSelectedIds] = useState<string[]>([])
  const [provisionalInspectorOpen, setProvisionalInspectorOpen] = useState(false)
  const provisionalSelectedIdsRef = useRef<string[]>([])
  const provisionalInspectorOpenRef = useRef(false)
  const provisionalViewportRef = useRef<ViewportState | null>(null)
  useEffect(() => {
    provisionalSelectedIdsRef.current = provisionalSelectedIds
    provisionalInspectorOpenRef.current = provisionalInspectorOpen
  }, [provisionalInspectorOpen, provisionalSelectedIds])
  const initialLayoutProjectRef = useRef<string | null>(null)
  const lastAutoLayoutRevisionRef = useRef<string | null>(null)
  const lastCollapsedSignatureRef = useRef('')

  const project = projectQuery.data ?? null
  const effectiveCanvas = canvasState ?? project?.featureCanvasState ?? null
  const isServerMode = !referenceMode && projectService === serverProjectService
  const featuresReady = effectiveCanvas
    ? effectiveCanvas.nodes.some(
        (node) => node.kind === 'module' || node.kind === 'feature' || node.kind === 'subfeature',
      )
    : Boolean(project?.featureGenerationHandoff)
  const hasAcceptedForServer = project
    ? hasAcceptedFeatureHierarchy(project) || project.planningStage === 'workspace'
    : false
  const handleProvisionalViewportChange = useCallback((nextViewport: ViewportState) => {
    provisionalViewportRef.current = nextViewport
  }, [])

  const handleScopeAccepted = useCallback(
    (updated: ProjectRecord) => {
      if (updated.featureCanvasState) {
        const preservedViewport = provisionalViewportRef.current
        const nextCanvas: ProjectFeatureCanvasState =
          preservedViewport && !updated.featureCanvasState.viewport
            ? { ...updated.featureCanvasState, viewport: preservedViewport }
            : updated.featureCanvasState
        initializeProjectCanvas(updated.id, nextCanvas)
        if (preservedViewport && !updated.featureCanvasState.viewport) {
          useFeatureCanvasStore.setState({ saveStatus: 'dirty' })
        }
        const nextNodeIds = new Set(nextCanvas.nodes.map((node) => node.id))
        const preservedSelection = provisionalSelectedIdsRef.current.filter((id) =>
          nextNodeIds.has(id),
        )
        if (preservedSelection.length > 0) {
          setSelection(preservedSelection, { openInspector: provisionalInspectorOpenRef.current })
        }
      }
      provisionalViewportRef.current = null
      setProvisionalCollapsedIds([])
      setProvisionalSelectedIds([])
      setProvisionalInspectorOpen(false)
    },
    [initializeProjectCanvas, setSelection],
  )
  const scopeGeneration = useScopeGeneration({
    project,
    ownerId,
    projectService,
    enabled: isServerMode,
    hasAcceptedArtifact: isServerMode ? hasAcceptedForServer : featuresReady,
    onAccepted: handleScopeAccepted,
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
    }
  }, [])

  // Run initial ELK auto layout once when seeded first time (hasInitialLayout === false)
  const runAutoLayout = useCallback(
    async (options?: { fitAfterLayout?: boolean }) => {
      const fitAfterLayout = options?.fitAfterLayout ?? false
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
        if (applied && fitAfterLayout) {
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
          if (applied && fitAfterLayout) {
            setFitViewNonce((n) => n + 1)
          }
        } catch {
          failAutoLayout(opId)
        }
      }
    },
    [applyAutoLayoutResult, beginAutoLayout, failAutoLayout],
  )

  useEffect(() => {
    if (!canvasState) {
      return
    }
    const layoutVersion = canvasState.layoutVersion ?? 1
    const needsLayout =
      !canvasState.hasInitialLayout || layoutVersion < FEATURE_CANVAS_LAYOUT_VERSION
    const layoutKey = `${canvasState.projectId}:${layoutVersion}`
    if (needsLayout && initialLayoutProjectRef.current !== layoutKey) {
      initialLayoutProjectRef.current = layoutKey
      void runAutoLayout({ fitAfterLayout: !canvasState.viewport })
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
    void runAutoLayout({ fitAfterLayout: false })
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
    void runAutoLayout({ fitAfterLayout: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasState?.hasInitialLayout, canvasState?.collapsedIds?.join(','), runAutoLayout])

  const pendingFeatureSave = useRef<Promise<boolean> | null>(null)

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
      if (pendingFeatureSave.current) {
        const previousSaved = await pendingFeatureSave.current
        if (!previousSaved) return false
        if (useFeatureCanvasStore.getState().saveStatus === 'saved') return true
        if (useFeatureCanvasStore.getState().projectId !== project.id) return false
      }
      const store = useFeatureCanvasStore.getState()
      const requestState = store.canvasState ?? stateToPersist
      markSaving()
      const task = (async () => {
        try {
          const saved = await saveMutation.mutateAsync({
            projectId: project.id,
            featureCanvasState: requestState,
            expectedWriteRevision: requestState.writeRevision ?? 0,
          })
          const current = useFeatureCanvasStore.getState()
          if (current.projectId === project.id && current.canvasState) {
            const latestState = current.canvasState
            useFeatureCanvasStore.setState({
              canvasState: {
                ...latestState,
                writeRevision: saved.featureCanvasState?.writeRevision,
              },
            })
            if (latestState === requestState) {
              markSaved(saved.updatedAt)
            } else {
              // A viewport or layout change arrived while this save was in
              // flight. Persist it on the next debounce instead of leaving the
              // indicator stuck on "Saving..." forever.
              useFeatureCanvasStore.setState({ saveStatus: 'dirty', saveErrorMessage: null })
            }
          }
          return true
        } catch (err) {
          markSaveError(err instanceof Error ? err.message : "Couldn't save")
          return false
        } finally {
          pendingFeatureSave.current = null
        }
      })()
      pendingFeatureSave.current = task
      return task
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

  // Computed validation & counts for canonical state
  const counts = useMemo(
    () =>
      canvasState
        ? computeHierarchyCounts(canvasState.nodes)
        : { moduleCount: 0, featureCount: 0, subfeatureCount: 0 },
    [canvasState],
  )

  const showCanonicalGraph = featuresReady && counts.moduleCount > 0
  const provisionalRootId =
    scopeGeneration.provisional?.rootId ??
    canvasState?.nodes.find((node) => node.kind === 'project')?.id ??
    project?.featureCanvasState?.nodes.find((node) => node.kind === 'project')?.id ??
    (scopeGeneration.operationId
      ? `${scopeGeneration.operationId}:root`
      : `root_${project?.id ?? projectId}`)

  const provisionalNodes: FeatureHierarchyNode[] = useMemo(() => {
    if (showCanonicalGraph || !project) {
      return []
    }
    if (scopeGeneration.provisional && scopeGeneration.provisional.nodes.length > 0) {
      return scopeGeneration.provisional.nodes.map((node) =>
        node.kind === 'project'
          ? { ...node, title: project.name, description: project.description }
          : node,
      )
    }
    return [
      {
        id: provisionalRootId,
        kind: 'project',
        parentId: null,
        title: project.name,
        description: project.description,
        priority: null,
        order: 0,
      },
    ]
  }, [showCanonicalGraph, project, scopeGeneration.provisional, provisionalRootId])

  const provisionalPositions = useMemo(() => {
    if (showCanonicalGraph || provisionalNodes.length === 0) {
      return {}
    }
    const visibleNodes = getVisibleHierarchyProjection(
      provisionalNodes,
      provisionalCollapsedIds,
    ).visibleNodes
    const pendingDimensions: NodeDimensionsMap = {}
    if (scopeGeneration.isGenerating) {
      const subfeatureParents = new Set(
        provisionalNodes
          .filter((node) => node.kind === 'subfeature' && node.parentId)
          .map((node) => node.parentId),
      )
      for (const node of visibleNodes) {
        if (node.kind === 'feature' && !subfeatureParents.has(node.id)) {
          pendingDimensions[node.id] = measureCapabilityNodeDimensions(1, false)
        }
      }
    }
    return computeHierarchyLayoutPositions(visibleNodes, pendingDimensions)
  }, [showCanonicalGraph, provisionalNodes, provisionalCollapsedIds, scopeGeneration.isGenerating])

  const provisionalCounts = useMemo(
    () => computeHierarchyCounts(provisionalNodes),
    [provisionalNodes],
  )

  const handleToggleProvisionalCollapse = useCallback((nodeId: string) => {
    setProvisionalCollapsedIds((prev) =>
      prev.includes(nodeId) ? prev.filter((id) => id !== nodeId) : [...prev, nodeId],
    )
  }, [])

  const handleSelectProvisionalNodes = useCallback((nodeIds: string[], openInspector?: boolean) => {
    const unique = Array.from(new Set(nodeIds))
    setProvisionalSelectedIds(unique)
    setProvisionalInspectorOpen((prev) =>
      openInspector !== undefined ? openInspector : unique.length > 0 ? prev : false,
    )
  }, [])

  const displayedNodes = useMemo(
    () => (showCanonicalGraph ? (canvasState?.nodes ?? []) : provisionalNodes),
    [canvasState?.nodes, provisionalNodes, showCanonicalGraph],
  )
  const displayedPositions = showCanonicalGraph
    ? (canvasState?.positions ?? {})
    : provisionalPositions
  const displayedCollapsedIds = showCanonicalGraph
    ? (canvasState?.collapsedIds ?? [])
    : provisionalCollapsedIds
  const displayedSelectedIds = showCanonicalGraph ? selectedNodeIds : provisionalSelectedIds
  const displayedInspectorOpen = showCanonicalGraph ? inspectorOpen : provisionalInspectorOpen

  // Fit once when a canonical accepted hierarchy replaces an empty/pending
  // canvas; FeatureFlow ignores this if the user already panned or zoomed.
  const previousFeaturesReadyRef = useRef(featuresReady)
  useEffect(() => {
    if (featuresReady && !previousFeaturesReadyRef.current) {
      setFitViewNonce((nonce) => nonce + 1)
    }
    previousFeaturesReadyRef.current = featuresReady
  }, [featuresReady])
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
    const byId = new Map(displayedNodes.map((n) => [n.id, n]))
    return displayedSelectedIds
      .map((id) => byId.get(id))
      .filter((item): item is FeatureHierarchyNode => Boolean(item))
  }, [displayedNodes, displayedSelectedIds])

  const rootNode = useMemo(
    () => displayedNodes.find((n) => n.kind === 'project') ?? null,
    [displayedNodes],
  )

  const displayProjectName = rootNode?.title ?? project?.name ?? 'Untitled project'

  const progressCountSummary = useMemo(() => {
    const { moduleCount, featureCount, subfeatureCount, unresolvedRefCount } =
      scopeGeneration.counts
    const parts: string[] = []
    if (moduleCount > 0) parts.push(`${moduleCount} ${moduleCount === 1 ? 'area' : 'areas'}`)
    if (featureCount > 0)
      parts.push(`${featureCount} ${featureCount === 1 ? 'capability' : 'capabilities'}`)
    if (subfeatureCount > 0)
      parts.push(`${subfeatureCount} ${subfeatureCount === 1 ? 'behavior' : 'behaviors'}`)
    if (unresolvedRefCount > 0) parts.push(`${unresolvedRefCount} awaiting parent`)
    return parts.join(' · ')
  }, [scopeGeneration.counts])

  const beginSpecGeneration = useCallback(
    async (projectRecord: ProjectRecord, canonicalCanvas: ProjectFeatureCanvasState) => {
      const result = generation.startSpecGeneration({
        project: projectRecord,
        canvasState: canonicalCanvas,
      })
      if (!result.ok) {
        setInlineToast(result.error ?? "Couldn't start Spec generation.")
        return
      }
      await navigate({
        to: '/projects/$projectId/prd',
        params: { projectId: projectRecord.id },
      })
    },
    [generation, navigate],
  )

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
      setInlineToast('This scope is incomplete. Return to Tech Stack to regenerate it.')
      return
    }

    // Flush every pending Scope save before reading the canonical project. A
    // save that is still in flight must be awaited, not skipped, or its write
    // revision bump would race the Spec operation registration.
    if (saveStatus !== 'saved') {
      const saved = await persistCanvasNow(canvasState)
      if (!saved) {
        setInlineToast("Couldn't save your scope before generating the Spec.")
        return
      }
    }

    const refreshed = await projectQuery.refetch()
    const latestProject = refreshed.data ?? project
    // Use the freshly persisted canonical canvas, never a stale local snapshot.
    const canonicalCanvas = latestProject.featureCanvasState ?? canvasState
    await beginSpecGeneration(latestProject, canonicalCanvas)
  }, [
    beginSpecGeneration,
    canvasState,
    counts.moduleCount,
    persistCanvasNow,
    project,
    projectQuery,
    referenceMode,
    saveStatus,
    validation.valid,
  ])

  const handleSaveAndExit = useCallback(async () => {
    setIsSavingAndExiting(true)
    if (canvasState) {
      await persistCanvasNow(canvasState)
    }
    setIsSavingAndExiting(false)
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

  if (
    !canvasState &&
    !project.featureGenerationHandoff &&
    !project.featureCanvasState &&
    !project.techStackDraft
  ) {
    return (
      <FeatureLoadFailureState
        projectId={project.id}
        projectName={project.name}
        message="This project has not completed feature generation from Tech Stack yet."
        onRetry={() => void projectQuery.refetch()}
      />
    )
  }

  const activeNodes = displayedNodes
  const collapsedIds = displayedCollapsedIds
  const activeSaveStatus = saveStatus
  const activeSaveErrorMessage = saveErrorMessage

  const retryActiveSave = () => {
    if (canvasState) {
      void persistCanvasNow(canvasState)
    }
  }

  const hasInvalidCanonicalHierarchy = Boolean(
    canvasState &&
    (!validation.valid ||
      (counts.moduleCount === 0 && canvasState.nodes.some((node) => node.kind !== 'project'))),
  )

  // Prioritize active recovery banner. Only validate an accepted canvas: while
  // generation is pending or has failed there is no canonical hierarchy yet,
  // and the inline progressive status/recovery surface owns that state.
  let activeBanner: CanvasShellRecoveryBanner | null = null
  if (
    (showCanonicalGraph || hasInvalidCanonicalHierarchy) &&
    canvasState &&
    (!validation.valid || counts.moduleCount === 0)
  ) {
    activeBanner = {
      kind: 'invalid-parent',
      title: validation.valid
        ? 'Scope hierarchy is incomplete'
        : 'Some capabilities need a valid parent',
      description: validation.valid
        ? 'Return to Tech Stack to regenerate a complete hierarchy before creating a Spec.'
        : 'Return to Tech Stack to regenerate the hierarchy from confirmed requirements.',
      actionLabel: 'Review Tech Stack',
      onAction: () =>
        void navigate({
          to: '/projects/$projectId/tech-stack',
          params: { projectId: project.id },
        }),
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
      description:
        'Discovery or Tech Stack changed since this scope was generated. Review Tech Stack to regenerate it.',
      actionLabel: 'Review Tech Stack',
      onAction: () =>
        void navigate({
          to: '/projects/$projectId/tech-stack',
          params: { projectId: project.id },
        }),
    }
  } else if (canvasState?.partialGeneration) {
    activeBanner = {
      kind: 'partial-generation',
      title: 'Partial scope generation',
      description: `${canvasState.partialGeneration.generatedCount} of ${canvasState.partialGeneration.expectedCount} areas were generated. Review Tech Stack to regenerate the scope.`,
      actionLabel: 'Review Tech Stack',
      onAction: () =>
        void navigate({
          to: '/projects/$projectId/tech-stack',
          params: { projectId: project.id },
        }),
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
  const showInspector = displayedInspectorOpen && selectedNodes.length > 0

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
          onClose={() =>
            showCanonicalGraph ? setInspectorOpen(false) : setProvisionalInspectorOpen(false)
          }
          onSelectNode={(targetId) =>
            showCanonicalGraph
              ? setSelection([targetId], { openInspector: true })
              : handleSelectProvisionalNodes([targetId], true)
          }
          onToggleCollapse={
            showCanonicalGraph ? toggleCollapseNode : handleToggleProvisionalCollapse
          }
        />
      ) : (
        <MultiSelectInspector
          selectedNodes={selectedNodes}
          onDone={() =>
            showCanonicalGraph ? clearSelection() : handleSelectProvisionalNodes([], false)
          }
          onBulkCollapseToggle={(collapse) => {
            const targetSet = new Set(selectedNodes.map((n) => n.id))
            if (!showCanonicalGraph) {
              setProvisionalCollapsedIds((prev) =>
                collapse
                  ? Array.from(new Set([...prev, ...targetSet]))
                  : prev.filter((id) => !targetSet.has(id)),
              )
              return
            }
            if (!canvasState) return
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

  const scopeErrorActionLabel =
    scopeGeneration.error?.category === 'prerequisite'
      ? 'Review Tech Stack'
      : scopeGeneration.error?.category === 'save'
        ? 'Retry save'
        : scopeGeneration.hasPartialDraft
          ? 'Retry generation'
          : 'Retry'

  const handleScopeErrorAction =
    scopeGeneration.error?.category === 'prerequisite'
      ? () =>
          void navigate({
            to: '/projects/$projectId/tech-stack',
            params: { projectId: project.id },
          })
      : scopeGeneration.retry

  const isReplacingCanonicalScope = showCanonicalGraph && isServerMode && !hasAcceptedForServer
  const showActiveProgressOverlay =
    isServerMode && scopeGeneration.isActive && (!showCanonicalGraph || isReplacingCanonicalScope)
  const showScopeErrorOverlay =
    isServerMode &&
    scopeGeneration.status === 'failed' &&
    (!showCanonicalGraph || isReplacingCanonicalScope)
  const showEmptyCanonicalState =
    !showCanonicalGraph &&
    !hasInvalidCanonicalHierarchy &&
    featuresReady &&
    Boolean(rootNode) &&
    !scopeGeneration.isActive &&
    scopeGeneration.status !== 'failed'

  const provisionalRootSubtitle = showCanonicalGraph
    ? undefined
    : scopeGeneration.isActive
      ? scopeGeneration.isShowingPreviousDraft
        ? `Previous draft · ${provisionalCounts.moduleCount} ${provisionalCounts.moduleCount === 1 ? 'area' : 'areas'} · ${provisionalCounts.featureCount} ${provisionalCounts.featureCount === 1 ? 'capability' : 'capabilities'}`
        : provisionalCounts.moduleCount > 0
          ? `${provisionalCounts.moduleCount} ${provisionalCounts.moduleCount === 1 ? 'area' : 'areas'} · ${provisionalCounts.featureCount} ${provisionalCounts.featureCount === 1 ? 'capability' : 'capabilities'}`
          : showActiveProgressOverlay
            ? 'Waiting for areas'
            : scopeGeneration.statusLabel
      : scopeGeneration.hasPartialDraft
        ? `Partial draft · ${provisionalCounts.moduleCount} ${provisionalCounts.moduleCount === 1 ? 'area' : 'areas'} · ${provisionalCounts.featureCount} ${provisionalCounts.featureCount === 1 ? 'capability' : 'capabilities'}`
        : scopeGeneration.status === 'failed'
          ? 'Not generated yet'
          : undefined

  const unresolvedSuffix =
    scopeGeneration.counts.unresolvedRefCount > 0
      ? ` (${scopeGeneration.counts.unresolvedRefCount} ${
          scopeGeneration.counts.unresolvedRefCount === 1 ? 'item' : 'items'
        } awaiting parent.)`
      : ''

  const scopeErrorMessage = isReplacingCanonicalScope
    ? scopeGeneration.error?.category === 'prerequisite'
      ? 'Requirements changed while updating scope. Your previous confirmed scope has been preserved.'
      : scopeGeneration.error?.category === 'save'
        ? "Couldn't save your updated scope. Your previous confirmed scope has been preserved."
        : scopeGeneration.error?.category === 'reconnect'
          ? "Couldn't reconnect to scope update. Your previous confirmed scope has been preserved."
          : scopeGeneration.phase === 'cancelled'
            ? 'Scope update cancelled. Your previous confirmed scope has been preserved.'
            : 'Scope update interrupted. Your previous confirmed scope has been preserved.'
    : `${scopeGeneration.error?.message ?? "Couldn't generate features."}${unresolvedSuffix}`

  const overlayProgressCounts = scopeGeneration.isShowingPreviousDraft
    ? 'Previous draft preserved'
    : progressCountSummary

  const isScopeAwaitingAreas =
    !showCanonicalGraph &&
    provisionalCounts.moduleCount === 0 &&
    scopeGeneration.status !== 'failed' &&
    (isServerMode ? scopeGeneration.isGenerating : !featuresReady)

  return (
    <>
      <CanvasShell
        projectName={displayProjectName}
        saveStatus={activeSaveStatus}
        banner={activeBanner}
        inspectorAside={mapInspectorPanel}
        isScopePending={!showCanonicalGraph || scopeGeneration.isActive}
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

        {showEmptyCanonicalState ? (
          <EmptyHierarchyState projectName={displayProjectName} />
        ) : (
          <div className="relative h-full w-full">
            <FeatureFlow
              nodes={displayedNodes}
              positions={displayedPositions}
              collapsedIds={displayedCollapsedIds}
              selectedNodeIds={displayedSelectedIds}
              fitViewNonce={fitViewNonce}
              viewport={showCanonicalGraph ? (canvasState?.viewport ?? null) : null}
              isGenerating={
                !showCanonicalGraph &&
                scopeGeneration.isGenerating &&
                !scopeGeneration.isShowingPreviousDraft
              }
              pendingArea={isScopeAwaitingAreas}
              rootSubtitle={provisionalRootSubtitle}
              onSelectNodes={
                showCanonicalGraph
                  ? (nodeIds, openInspector) => setSelection(nodeIds, { openInspector })
                  : handleSelectProvisionalNodes
              }
              onToggleCollapse={
                showCanonicalGraph ? toggleCollapseNode : handleToggleProvisionalCollapse
              }
              onViewportChange={showCanonicalGraph ? setViewport : handleProvisionalViewportChange}
            />

            {showActiveProgressOverlay ? (
              <div className="pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2">
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="scope-generation-status"
                  className="flex items-center gap-2 rounded-[10px] border border-border bg-surface/95 px-3 py-1.5 text-[12px] text-foreground shadow-[var(--shadow-composer)] backdrop-blur-sm"
                >
                  <span className="font-medium">{scopeGeneration.statusLabel}</span>
                  {overlayProgressCounts ? (
                    <span className="text-foreground-secondary">{overlayProgressCounts}</span>
                  ) : null}
                </div>
              </div>
            ) : null}

            {showScopeErrorOverlay ? (
              <div
                className={
                  scopeGeneration.hasPartialDraft || isReplacingCanonicalScope
                    ? 'pointer-events-none absolute top-4 left-1/2 z-20 flex max-w-[calc(100%-32px)] -translate-x-1/2 justify-center'
                    : 'pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2'
                }
              >
                <CanvasInlineError
                  message={scopeErrorMessage}
                  actionLabel={scopeErrorActionLabel}
                  onAction={handleScopeErrorAction}
                  showActionIcon={scopeGeneration.error?.category !== 'prerequisite'}
                />
              </div>
            ) : null}
          </div>
        )}
      </CanvasShell>
    </>
  )
}
