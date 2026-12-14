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
import { CanvasShell, type CanvasShellRecoveryBanner } from './components/canvas-shell'
import { FeatureFlow } from './components/feature-flow'
import { HierarchyOutline } from './components/hierarchy-outline'
import { EmptyHierarchyState, FeatureLoadFailureState } from './components/hierarchy-recovery'
import { MultiSelectInspector } from './components/inspectors/multi-select-inspector'
import { NodeInspector } from './components/inspectors/node-inspector'
import {
  PrdGenerationStateView,
  type PrdGenerationUiPhase,
} from './components/prd-generation-state'
import type { FeatureHierarchyNode, ProjectFeatureCanvasState } from './domain/hierarchy-schema'
import { computeHierarchyRevision } from './domain/hierarchy-schema'
import {
  buildInitialCanvasStateFromHandoff,
  computeHierarchyCounts,
  getAncestorIds,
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

  for (const node of candidate.nodes) {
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
    hierarchyRevision: computeHierarchyRevision(nextNodes),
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

  const [mobileView, setMobileView] = useState<'canvas' | 'outline'>('canvas')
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
      const ancestors = getAncestorIds(canvasState.nodes, nodeId)
      expandNodes(ancestors)
      setSelection([nodeId], { openInspector: true })
      setMobileView('canvas')
      setFocusNodeRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }))
    },
    [canvasState, expandNodes, setSelection],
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

      const regenerated = buildInitialCanvasStateFromHandoff({
        ...project,
        featureGenerationHandoff: handoff,
      })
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
    return <GenerationStateScreen label="Loading your features" />
  }

  if (projectQuery.isError) {
    return (
      <FeatureLoadFailureState
        projectId={projectId}
        message={projectQuery.error.message || 'Unable to load feature hierarchy.'}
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
          Restore this project from your Archived projects library before editing features.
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
        ? 'Feature hierarchy is incomplete'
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
      description: 'Discovery or Tech Stack changed since these features were generated.',
      actionLabel: 'Update features',
      onAction: handleUpdateFeaturesFromRequirements,
    }
  } else if (canvasState?.partialGeneration) {
    activeBanner = {
      kind: 'partial-generation',
      title: 'Partial feature generation',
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

  return (
    <>
      <CanvasShell
        projectName={displayProjectName}
        nodes={activeNodes}
        saveStatus={saveStatus}
        searchQuery={searchQuery}
        mobileView={mobileView}
        banner={activeBanner}
        inspectorAside={inspectorPanel}
        onSearchQueryChange={setSearchQuery}
        onSelectSearchResult={handleSelectSearchResult}
        onToggleMobileView={setMobileView}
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

        {counts.moduleCount === 0 && rootNode ? (
          <EmptyHierarchyState projectName={displayProjectName} />
        ) : mobileView === 'outline' ? (
          <HierarchyOutline
            nodes={activeNodes}
            collapsedIds={collapsedIds}
            selectedNodeIds={selectedNodeIds}
            onSelectNode={(nodeId) => setSelection([nodeId], { openInspector: true })}
            onToggleCollapse={toggleCollapseNode}
          />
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
    </>
  )
}
