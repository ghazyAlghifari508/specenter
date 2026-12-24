import { Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GenerationStateScreen } from '@/components/brand'
import { Button, getButtonClassName } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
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
import type { WireframeGenerationService } from '@/services/wireframe-generation-client'
import { useSessionStore } from '@/stores/session'
import {
  CanvasShell,
  type CanvasShellRecoveryBanner,
  type ScopeView,
} from './components/canvas-shell'
import { FeatureFlow } from './components/feature-flow'
import { CanvasInlineError } from './components/canvas-inline-error'
import { EmptyHierarchyState, FeatureLoadFailureState } from './components/hierarchy-recovery'
import { useScopeGeneration } from './hooks/use-scope-generation'
import { MultiSelectInspector } from './components/inspectors/multi-select-inspector'
import { NodeInspector } from './components/inspectors/node-inspector'
import { WireframePageInspector } from '@/features/wireframe/components/wireframe-page-inspector'
import { resolveSkeletonDevice } from '@/features/wireframe/components/wireframe-skeleton'
import { WireframeWorkspaceView } from '@/features/wireframe/components/wireframe-workspace-view'
import { useWireframeWorkspace } from '@/features/wireframe/hooks/use-wireframe-workspace'
import type { FeatureHierarchyNode, ProjectFeatureCanvasState } from './domain/hierarchy-schema'
import { FEATURE_CANVAS_LAYOUT_VERSION } from './domain/hierarchy-schema'
import {
  buildInitialCanvasStateFromHandoff,
  computeDeterministicHierarchyPositions,
  computeHierarchyCounts,
  getVisibleHierarchyProjection,
} from './domain/hierarchy-selectors'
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
  wireframeGenerationService?: WireframeGenerationService
  /** Restores the selected Scope tab from the route search. */
  initialScopeView?: ScopeView
  onScopeViewPersist?: (view: ScopeView) => void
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
  wireframeGenerationService,
  initialScopeView = 'map',
  onScopeViewPersist,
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

  const [scopeView, setScopeView] = useState<ScopeView>(initialScopeView)
  useEffect(() => {
    setScopeView(initialScopeView)
  }, [initialScopeView])
  const [fitViewNonce, setFitViewNonce] = useState(0)
  const [inlineToast, setInlineToast] = useState<string | null>(null)
  const [pendingWireframeSpecStart, setPendingWireframeSpecStart] = useState<{
    project: ProjectRecord
    canvasState: ProjectFeatureCanvasState
  } | null>(null)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [isSavingAndExiting, setIsSavingAndExiting] = useState(false)
  const initialLayoutProjectRef = useRef<string | null>(null)
  const lastAutoLayoutRevisionRef = useRef<string | null>(null)
  const lastCollapsedSignatureRef = useRef('')

  const project = projectQuery.data ?? null
  const effectiveCanvas = canvasState ?? project?.featureCanvasState ?? null
  const featuresReady = effectiveCanvas
    ? effectiveCanvas.nodes.some(
        (node) => node.kind === 'module' || node.kind === 'feature' || node.kind === 'subfeature',
      )
    : Boolean(project?.featureGenerationHandoff)
  const scopeGeneration = useScopeGeneration({
    project,
    ownerId,
    projectService,
    enabled: !referenceMode && projectService === serverProjectService,
    hasAcceptedArtifact: featuresReady,
  })
  const featuresFailed = scopeGeneration.presentation === 'error' && !featuresReady
  const wireframe = useWireframeWorkspace({
    project,
    canvasState,
    ownerId,
    projectService,
    referenceMode,
    generationEnabled: projectService !== serverProjectService || scopeView === 'wireframe',
    featureDependency: featuresReady ? 'ready' : featuresFailed ? 'failed' : 'pending',
    ...(wireframeGenerationService ? { wireframeGenerationService } : {}),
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
    if (!canvasState) {
      return
    }
    const layoutVersion = canvasState.layoutVersion ?? 1
    const needsLayout =
      !canvasState.hasInitialLayout || layoutVersion < FEATURE_CANVAS_LAYOUT_VERSION
    const layoutKey = `${canvasState.projectId}:${layoutVersion}`
    if (needsLayout && initialLayoutProjectRef.current !== layoutKey) {
      initialLayoutProjectRef.current = layoutKey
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

  // Computed validation & counts
  const counts = useMemo(
    () =>
      canvasState
        ? computeHierarchyCounts(canvasState.nodes)
        : { moduleCount: 0, featureCount: 0, subfeatureCount: 0 },
    [canvasState],
  )

  // Fit once when the skeleton is replaced by the accepted hierarchy; the
  // canvas instance itself is not remounted and later viewport edits persist.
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

  const beginSpecGeneration = useCallback(
    async (
      projectRecord: ProjectRecord,
      canonicalCanvas: ProjectFeatureCanvasState,
      confirmWithoutWireframe: boolean,
    ) => {
      const result = generation.startSpecGeneration({
        project: projectRecord,
        canvasState: canonicalCanvas,
        ...(confirmWithoutWireframe ? { confirmWithoutWireframe: true } : {}),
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
    if (wireframe.state) {
      const saved = await wireframe.persistNow()
      if (!saved) {
        setInlineToast("Couldn't save Wireframe changes before generating the Spec.")
        return
      }
    }
    if (
      projectService === serverProjectService &&
      wireframe.state &&
      wireframe.state.sourceRevision !== canvasState.hierarchyRevision
    ) {
      setInlineToast(
        'The saved Wireframe refers to an earlier Features Map. Review Wireframe before generating the Spec.',
      )
      return
    }

    const refreshed = await projectQuery.refetch()
    const latestProject = refreshed.data ?? project
    // Use the freshly persisted canonical canvas, never a stale local snapshot.
    const canonicalCanvas = latestProject.featureCanvasState ?? canvasState
    const decision = latestProject.wireframeDecision
    const decisionCurrent =
      decision?.status === 'skipped' &&
      decision.hierarchyRevision === canonicalCanvas.hierarchyRevision
    if (!latestProject.wireframeState && !decisionCurrent) {
      // Wireframe is optional, but the choice must be explicit and canonical.
      setPendingWireframeSpecStart({ project: latestProject, canvasState: canonicalCanvas })
      return
    }
    await beginSpecGeneration(latestProject, canonicalCanvas, false)
  }, [
    beginSpecGeneration,
    canvasState,
    counts.moduleCount,
    persistCanvasNow,
    project,
    projectQuery,
    projectService,
    referenceMode,
    saveStatus,
    validation.valid,
    wireframe,
  ])

  const handleSaveAndExit = useCallback(async () => {
    setIsSavingAndExiting(true)
    if (canvasState) {
      await persistCanvasNow(canvasState)
    }
    if (wireframe.state) {
      await wireframe.persistNow()
    }
    setIsSavingAndExiting(false)
    await navigate({ to: '/app' })
  }, [canvasState, navigate, persistCanvasNow, wireframe])

  const handleBackToWorkspace = useCallback(async () => {
    if (!referenceMode && canvasState && saveStatus === 'dirty') {
      await persistCanvasNow(canvasState)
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

  const activeNodes = canvasState?.nodes ?? []
  const collapsedIds = canvasState?.collapsedIds ?? []
  const activeSaveStatus = scopeView === 'wireframe' ? wireframe.saveStatus : saveStatus
  const activeSaveErrorMessage =
    scopeView === 'wireframe' ? wireframe.saveErrorMessage : saveErrorMessage

  const retryActiveSave = () => {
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

  // Prioritize active recovery banner. Only validate an accepted canvas: while
  // generation is pending or has failed there is no hierarchy to repair yet,
  // and the skeleton/error presentation owns that state.
  let activeBanner: CanvasShellRecoveryBanner | null = null
  if (canvasState && (!validation.valid || counts.moduleCount === 0)) {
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

  const selectedWireframePage = wireframe.selectedPageId
    ? (wireframe.state?.pages.find((page) => page.pageId === wireframe.selectedPageId) ?? null)
    : null
  const wireframeInspectorPanel = selectedWireframePage ? (
    <aside
      aria-label="Page inspector"
      className="fixed inset-x-0 bottom-0 z-40 max-h-[534px] rounded-t-[16px] border-t border-border bg-surface shadow-[var(--shadow-composer)] md:static md:z-auto md:h-full md:max-h-none md:w-[300px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l"
    >
      <WireframePageInspector
        key={selectedWireframePage.pageId}
        page={selectedWireframePage}
        nodes={activeNodes}
        selectedSectionId={wireframe.selectedSectionId}
        onClose={() => wireframe.selectPage(null)}
        onClearSection={wireframe.clearSectionSelection}
      />
    </aside>
  ) : null

  const activeInspector = scopeView === 'wireframe' ? wireframeInspectorPanel : mapInspectorPanel

  return (
    <>
      <CanvasShell
        projectName={displayProjectName}
        saveStatus={activeSaveStatus}
        scopeView={scopeView}
        banner={activeBanner}
        inspectorAside={activeInspector}
        isScopePending={!featuresReady}
        onScopeViewChange={(nextView) => {
          const apply = () => {
            setScopeView(nextView)
            if (nextView !== scopeView) onScopeViewPersist?.(nextView)
          }
          if (
            nextView !== 'wireframe' ||
            projectService !== serverProjectService ||
            referenceMode ||
            !canvasState ||
            saveStatus === 'saved'
          ) {
            apply()
            return
          }
          void persistCanvasNow(canvasState).then((saved) => {
            if (saved) apply()
          })
        }}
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

        {scopeView === 'wireframe' &&
        projectService === serverProjectService &&
        wireframe.state &&
        canvasState &&
        wireframe.state.sourceRevision !== canvasState.hierarchyRevision ? (
          <p
            role="status"
            className="absolute top-3 left-3 z-10 rounded-md bg-surface p-2 text-sm text-foreground-secondary"
          >
            This Wireframe refers to an earlier Features Map.
          </p>
        ) : null}
        {scopeView === 'wireframe' ? (
          <WireframeWorkspaceView
            workspace={wireframe}
            device={resolveSkeletonDevice({
              platform: wireframe.snapshot?.platform ?? null,
              savedDevice:
                wireframe.state?.pages.find((page) => page.pageId === wireframe.selectedPageId)
                  ?.device ??
                wireframe.state?.pages[0]?.device ??
                null,
            })}
            featuresReady={featuresReady}
            featuresFailed={featuresFailed}
            onRetryFeatures={scopeGeneration.retry}
            onOpenMap={() => setScopeView('map')}
            onError={(message) => setInlineToast(message)}
            readOnly={referenceMode}
          />
        ) : featuresReady && counts.moduleCount > 0 ? (
          <FeatureFlow
            nodes={activeNodes}
            positions={canvasState?.positions ?? {}}
            collapsedIds={collapsedIds}
            selectedNodeIds={selectedNodeIds}
            fitViewNonce={fitViewNonce}
            viewport={canvasState?.viewport ?? null}
            onSelectNodes={(nodeIds, openInspector) => setSelection(nodeIds, { openInspector })}
            onToggleCollapse={toggleCollapseNode}
            onViewportChange={setViewport}
          />
        ) : featuresReady && rootNode ? (
          <EmptyHierarchyState projectName={displayProjectName} />
        ) : (
          <div className="relative h-full w-full">
            <FeatureFlow
              nodes={[]}
              positions={{}}
              collapsedIds={[]}
              selectedNodeIds={[]}
              fitViewNonce={fitViewNonce}
              viewport={null}
              skeleton={scopeGeneration.presentation !== 'error'}
              onSelectNodes={() => undefined}
              onToggleCollapse={() => undefined}
              onViewportChange={() => undefined}
            />
            {scopeGeneration.presentation === 'error' ? (
              <div className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
                <CanvasInlineError
                  message={scopeGeneration.error?.message ?? "Couldn't generate features."}
                  actionLabel={
                    scopeGeneration.error?.category === 'prerequisite'
                      ? 'Review Tech Stack'
                      : 'Retry'
                  }
                  onAction={
                    scopeGeneration.error?.category === 'prerequisite'
                      ? () =>
                          void navigate({
                            to: '/projects/$projectId/tech-stack',
                            params: { projectId: project.id },
                          })
                      : scopeGeneration.retry
                  }
                />
              </div>
            ) : null}
          </div>
        )}
      </CanvasShell>
      <AlertDialog
        open={pendingWireframeSpecStart !== null}
        onOpenChange={(open) => {
          if (!open) setPendingWireframeSpecStart(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Generate Spec without a Wireframe?</AlertDialogTitle>
            <AlertDialogDescription>
              No Wireframe has been created for this scope. Generate the Spec from the Features Map
              only, or go back and create a Wireframe first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPendingWireframeSpecStart(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                const pending = pendingWireframeSpecStart
                if (!pending) return
                setPendingWireframeSpecStart(null)
                void beginSpecGeneration(pending.project, pending.canvasState, true)
              }}
            >
              Generate Spec without Wireframe
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
