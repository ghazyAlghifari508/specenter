import { Link, useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getButtonClassName } from '@/components/ui/button'
import { MissingDraftRecoveryCard } from '@/features/discovery/components/discovery-recovery-state'
import {
  useCompleteFeaturesGeneratePrdMutation,
  useProjectQuery,
  useSaveFeatureCanvasMutation,
} from '@/features/projects/hooks/use-projects'
import type { ProjectRecord } from '@/schemas/project'
import { computeDiscoveryRevision, computeStackRevision } from '@/schemas/tech-stack'
import { mockPrdGenerationService } from '@/services/mock/prd-generation'
import { mockProjectService } from '@/services/mock/projects'
import {
  PrdGenerationError,
  type PrdGenerationOutcome,
  type PrdGenerationService,
} from '@/services/prd-generation'
import type { ProjectService } from '@/services/projects'
import { useMockSessionStore } from '@/stores/mock-session'
import { CanvasShell, type CanvasShellRecoveryBanner } from './components/canvas-shell'
import { FeatureFlow } from './components/feature-flow'
import { FeatureRevisionDialog } from './components/feature-revision-dialog'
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
} from './domain/hierarchy-selectors'
import { validateHierarchy } from './domain/hierarchy-validation'
import { runAutoLayoutInWorker } from './layout/layout-worker'
import { useFeatureCanvasStore } from './store/feature-canvas-store'

export interface FeatureCanvasPageProps {
  projectId: string
  projectService?: ProjectService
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

export function FeatureCanvasPage({
  projectId,
  projectService = mockProjectService,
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
  const [featureRevisionOpen, setFeatureRevisionOpen] = useState(false)
  const [featureRevisionTargetId, setFeatureRevisionTargetId] = useState<string | null>(null)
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
  const prdAbortRef = useRef<AbortController | null>(null)
  const initialLayoutProjectRef = useRef<string | null>(null)
  const lastAutoLayoutRevisionRef = useRef<string | null>(null)
  const lastCollapsedSignatureRef = useRef('')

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
        nodes: current.nodes,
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
    [isOnline, markSaveError, markSaved, markSaving, project, saveMutation],
  )

  useEffect(() => {
    if (!project || !canvasState || saveStatus !== 'dirty') {
      return undefined
    }
    const timer = window.setTimeout(() => {
      void persistCanvasNow(canvasState)
    }, 550)
    return () => window.clearTimeout(timer)
  }, [canvasState, persistCanvasNow, project, saveStatus])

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
    if (!project || !canvasState || !project.confirmedDiscovery || !project.techStackDraft) {
      return
    }
    const nextDiscoveryRev = computeDiscoveryRevision(project.confirmedDiscovery)
    const nextStackRev = computeStackRevision(project.techStackDraft)
    const merged = mergeUpdatedRequirements(canvasState, project, nextDiscoveryRev, nextStackRev)
    applyCanvasState(merged)
    void runAutoLayout()
  }, [applyCanvasState, canvasState, project, runAutoLayout])

  const executePrdGeneration = useCallback(async () => {
    if (!project || !canvasState) {
      return
    }
    if (!validation.valid) {
      setInlineToast('The generated hierarchy needs AI repair before the PRD can be generated.')
      return
    }
    if (counts.moduleCount === 0) {
      setInlineToast(
        'No generated modules are available yet. Ask AI to create the feature hierarchy.',
      )
      return
    }

    if (saveStatus === 'dirty') {
      await persistCanvasNow(canvasState)
    }

    const controller = new AbortController()
    prdAbortRef.current = controller
    setPrdPhase({ status: 'generating' })

    try {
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

      const savedProject = await completePrdMutation.mutateAsync({
        projectId: project.id,
        featureCanvasState: canvasState,
        initialPrdHandoff: handoff,
      })
      markSaved(savedProject.updatedAt)
      setPrdPhase(null)
      await navigate({
        to: '/projects/$projectId/prd',
        params: { projectId: project.id },
      })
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
        message: err instanceof Error ? err.message : "Couldn't generate your PRD.",
      })
    } finally {
      prdAbortRef.current = null
    }
  }, [
    canvasState,
    completePrdMutation,
    counts.moduleCount,
    effectivePlanTier,
    markSaved,
    navigate,
    persistCanvasNow,
    prdDelayMs,
    prdGenerationService,
    project,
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

  // Loading & Error / Guard States
  if (projectQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground-secondary">
        <div className="flex items-center gap-2 text-[14px]">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading feature canvas...</span>
        </div>
      </div>
    )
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

  if (!canvasState && !project.featureGenerationHandoff) {
    return (
      <FeatureLoadFailureState
        projectId={project.id}
        projectName={project.name}
        message="This project has not completed feature generation from Tech Stack yet."
        onRetry={() => void projectQuery.refetch()}
      />
    )
  }

  if (prdPhase) {
    return (
      <PrdGenerationStateView
        projectName={displayProjectName}
        phase={prdPhase}
        onCancelGeneration={() => {
          setPrdPhase({ status: 'cancelling' })
          prdAbortRef.current?.abort()
        }}
        onRetryGeneration={() => void executePrdGeneration()}
        onBackToCanvas={() => setPrdPhase(null)}
      />
    )
  }

  const activeNodes = canvasState?.nodes ?? []
  const collapsedIds = canvasState?.collapsedIds ?? []

  // Prioritize active recovery banner
  let activeBanner: CanvasShellRecoveryBanner | null = null
  if (!validation.valid) {
    activeBanner = {
      kind: 'invalid-parent',
      title: 'Some features need a valid parent',
      description: `${validation.invalidParentNodeIds.length} generated ${validation.invalidParentNodeIds.length === 1 ? 'item needs' : 'items need'} an AI repair before generating your PRD.`,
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

  const singleSelectedNode = selectedNodes.length === 1 ? selectedNodes[0]! : null
  const showInspector = inspectorOpen && selectedNodes.length > 0

  function openFeatureRevision(nodeId: string | null = selectedNodeIds[0] ?? null) {
    setFeatureRevisionTargetId(nodeId)
    setFeatureRevisionOpen(true)
  }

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
          onReviseWithAI={(nodeId) => openFeatureRevision(nodeId)}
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
        moduleCount={counts.moduleCount}
        featureCount={counts.featureCount}
        nodes={activeNodes}
        saveStatus={saveStatus}
        saveErrorMessage={saveErrorMessage}
        searchQuery={searchQuery}
        mobileView={mobileView}
        banner={activeBanner}
        inspectorAside={inspectorPanel}
        onSearchQueryChange={setSearchQuery}
        onSelectSearchResult={handleSelectSearchResult}
        onOpenAiRevision={() => openFeatureRevision()}
        onToggleMobileView={setMobileView}
        onSaveAndExit={handleSaveAndExit}
        onGeneratePrd={() => void executePrdGeneration()}
        onRetrySave={() => canvasState && void persistCanvasNow(canvasState)}
        onNavigateStage={async (stage) => {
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
        }}
        isSavingAndExiting={isSavingAndExiting}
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
      <FeatureRevisionDialog
        open={featureRevisionOpen}
        canvasState={canvasState}
        nodes={activeNodes}
        targetNodeId={featureRevisionTargetId}
        onOpenChange={setFeatureRevisionOpen}
        onApply={(nextState, addedNodeId) => {
          applyCanvasState(nextState)
          setSelection([addedNodeId], { openInspector: true })
          setFeatureRevisionOpen(false)
        }}
      />
    </>
  )
}
