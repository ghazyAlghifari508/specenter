import { Link, useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, getButtonClassName } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { SelectOption } from '@/components/ui/select'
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
import { DeleteBranchDialog } from './components/dialogs/delete-branch-dialog'
import { MoveNodeDialog } from './components/dialogs/move-node-dialog'
import { NodeContextMenu } from './components/dialogs/node-context-menu'
import { NodeFormDialog, type NodeFormDialogMode } from './components/dialogs/node-form-dialog'
import { FeatureFlow } from './components/feature-flow'
import { HierarchyOutline } from './components/hierarchy-outline'
import {
  EmptyHierarchyState,
  FeatureLoadFailureState,
  InvalidParentRepairDialog,
} from './components/hierarchy-recovery'
import { MultiSelectInspector } from './components/inspectors/multi-select-inspector'
import { NodeInspector } from './components/inspectors/node-inspector'
import {
  PrdGenerationStateView,
  type PrdGenerationUiPhase,
} from './components/prd-generation-state'
import {
  commandAddNode,
  commandDeleteBranches,
  commandDuplicateBranch,
  commandMoveNodes,
  commandRepairInvalidParents,
  commandUpdateNode,
} from './domain/hierarchy-commands'
import type {
  FeatureHierarchyNode,
  FeatureNodeKind,
  FeaturePriority,
  ProjectFeatureCanvasState,
} from './domain/hierarchy-schema'
import { computeHierarchyRevision } from './domain/hierarchy-schema'
import {
  buildInitialCanvasStateFromHandoff,
  computeHierarchyCounts,
  getAncestorIds,
} from './domain/hierarchy-selectors'
import {
  collectSubtreeWithRoot,
  validateHierarchy,
  validateMoveNode,
} from './domain/hierarchy-validation'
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
  const history = useFeatureCanvasStore((s) => s.history)
  const selectedNodeIds = useFeatureCanvasStore((s) => s.selectedNodeIds)
  const inspectorOpen = useFeatureCanvasStore((s) => s.inspectorOpen)
  const inspectorDirty = useFeatureCanvasStore((s) => s.inspectorDirty)
  const toolMode = useFeatureCanvasStore((s) => s.toolMode)
  const saveStatus = useFeatureCanvasStore((s) => s.saveStatus)
  const saveErrorMessage = useFeatureCanvasStore((s) => s.saveErrorMessage)
  const searchQuery = useFeatureCanvasStore((s) => s.searchQuery)
  const layoutStatus = useFeatureCanvasStore((s) => s.layoutStatus)
  const dropTargetHighlight = useFeatureCanvasStore((s) => s.dropTargetHighlight)

  const initializeProjectCanvas = useFeatureCanvasStore((s) => s.initializeProjectCanvas)
  const applyCanvasState = useFeatureCanvasStore((s) => s.applyCanvasState)
  const commitDragPositions = useFeatureCanvasStore((s) => s.commitDragPositions)
  const beginAutoLayout = useFeatureCanvasStore((s) => s.beginAutoLayout)
  const applyAutoLayoutResult = useFeatureCanvasStore((s) => s.applyAutoLayoutResult)
  const failAutoLayout = useFeatureCanvasStore((s) => s.failAutoLayout)
  const undo = useFeatureCanvasStore((s) => s.undo)
  const redo = useFeatureCanvasStore((s) => s.redo)
  const toggleCollapseNode = useFeatureCanvasStore((s) => s.toggleCollapseNode)
  const expandNodes = useFeatureCanvasStore((s) => s.expandNodes)
  const setSelection = useFeatureCanvasStore((s) => s.setSelection)
  const clearSelection = useFeatureCanvasStore((s) => s.clearSelection)
  const setInspectorOpen = useFeatureCanvasStore((s) => s.setInspectorOpen)
  const setInspectorDirty = useFeatureCanvasStore((s) => s.setInspectorDirty)
  const setToolMode = useFeatureCanvasStore((s) => s.setToolMode)
  const setViewport = useFeatureCanvasStore((s) => s.setViewport)
  const setSearchQuery = useFeatureCanvasStore((s) => s.setSearchQuery)
  const setDropTargetHighlight = useFeatureCanvasStore((s) => s.setDropTargetHighlight)
  const markSaving = useFeatureCanvasStore((s) => s.markSaving)
  const markSaved = useFeatureCanvasStore((s) => s.markSaved)
  const markSaveError = useFeatureCanvasStore((s) => s.markSaveError)

  const [mobileView, setMobileView] = useState<'canvas' | 'outline'>('canvas')
  const [formDialogMode, setFormDialogMode] = useState<NodeFormDialogMode | null>(null)
  const [moveDialogTargetIds, setMoveDialogTargetIds] = useState<string[] | null>(null)
  const [deleteDialogTargetIds, setDeleteDialogTargetIds] = useState<string[] | null>(null)
  const [repairDialogOpen, setRepairDialogOpen] = useState(false)
  const [contextMenu, setContextMenu] = useState<{
    nodeId: string
    anchor: { x: number; y: number }
  } | null>(null)
  const [focusNodeRequest, setFocusNodeRequest] = useState<{
    nodeId: string
    nonce: number
  } | null>(null)
  const [fitViewNonce, setFitViewNonce] = useState(0)
  const [inlineToast, setInlineToast] = useState<string | null>(null)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [unsavedPromptAction, setUnsavedPromptAction] = useState<(() => void) | null>(null)
  const [isSavingAndExiting, setIsSavingAndExiting] = useState(false)
  const [prdPhase, setPrdPhase] = useState<PrdGenerationUiPhase | null>(null)
  const prdAbortRef = useRef<AbortController | null>(null)
  const initialLayoutProjectRef = useRef<string | null>(null)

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

  // Guarded navigation / selection when inspector buffer has unsaved edits
  const guardInspectorDirty = useCallback(
    (action: () => void) => {
      if (inspectorDirty) {
        setUnsavedPromptAction(() => action)
        return
      }
      action()
    },
    [inspectorDirty],
  )

  // Command executors
  const handleAddNodeSubmit = useCallback(
    (payload: {
      kind: Exclude<FeatureNodeKind, 'project'>
      parentId: string
      title: string
      description: string
      priority: FeaturePriority | null
    }): string | null => {
      if (!canvasState) {
        return 'Canvas is not ready.'
      }
      const res = commandAddNode(canvasState, payload)
      if (!res.ok || !res.nextState) {
        return res.error ?? 'Could not add item.'
      }
      applyCanvasState(res.nextState)
      return null
    },
    [applyCanvasState, canvasState],
  )

  const handleRenameSubmit = useCallback(
    (nodeId: string, newTitle: string): string | null => {
      if (!canvasState) {
        return 'Canvas is not ready.'
      }
      const target = canvasState.nodes.find((n) => n.id === nodeId)
      if (!target) {
        return 'Selected node no longer exists.'
      }
      const res = commandUpdateNode(canvasState, {
        nodeId,
        title: newTitle,
        description: target.description,
        parentId: target.parentId,
        priority: target.priority,
      })
      if (!res.ok || !res.nextState) {
        return res.error ?? 'Could not rename item.'
      }
      applyCanvasState(res.nextState)
      return null
    },
    [applyCanvasState, canvasState],
  )

  const handleSaveInspectorNode = useCallback(
    (payload: {
      nodeId: string
      title: string
      description: string
      parentId?: string | null
      priority?: FeaturePriority | null
    }): string | null => {
      if (!canvasState) {
        return 'Canvas is not ready.'
      }
      const res = commandUpdateNode(canvasState, payload)
      if (!res.ok || !res.nextState) {
        return res.error ?? 'Could not update details.'
      }
      applyCanvasState(res.nextState)
      setInspectorDirty(false)
      return null
    },
    [applyCanvasState, canvasState, setInspectorDirty],
  )

  const handleTriggerAddChild = useCallback(
    (parent: FeatureHierarchyNode) => {
      if (!canvasState) {
        return
      }
      if (parent.kind === 'project') {
        setFormDialogMode({ type: 'add', kind: 'module', defaultParentId: parent.id })
      } else if (parent.kind === 'module') {
        setFormDialogMode({ type: 'add', kind: 'feature', defaultParentId: parent.id })
      } else if (parent.kind === 'feature') {
        setFormDialogMode({ type: 'add', kind: 'subfeature', defaultParentId: parent.id })
      }
    },
    [canvasState],
  )

  const handleTriggerAddByKind = useCallback(
    (kind: Exclude<FeatureNodeKind, 'project'>) => {
      if (!canvasState) {
        return
      }
      if (kind === 'module' && rootNode) {
        setFormDialogMode({ type: 'add', kind: 'module', defaultParentId: rootNode.id })
        return
      }
      if (kind === 'feature') {
        const preferredMod =
          selectedNodes.find((n) => n.kind === 'module') ??
          canvasState.nodes.find((n) => n.kind === 'module')
        if (preferredMod) {
          setFormDialogMode({ type: 'add', kind: 'feature', defaultParentId: preferredMod.id })
        }
        return
      }
      const preferredFeat =
        selectedNodes.find((n) => n.kind === 'feature') ??
        canvasState.nodes.find((n) => n.kind === 'feature')
      if (preferredFeat) {
        setFormDialogMode({
          type: 'add',
          kind: 'subfeature',
          defaultParentId: preferredFeat.id,
        })
      }
    },
    [canvasState, rootNode, selectedNodes],
  )

  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      if (!canvasState) {
        return
      }
      const res = commandDuplicateBranch(canvasState, nodeId)
      if (!res.ok || !res.nextState) {
        setInlineToast(res.error ?? 'Could not duplicate item.')
        return
      }
      applyCanvasState(res.nextState)
      if (res.duplicatedRootId) {
        setSelection([res.duplicatedRootId], { openInspector: true })
      }
    },
    [applyCanvasState, canvasState, setSelection],
  )

  const handleDropReparentNode = useCallback(
    (nodeId: string, targetParentId: string) => {
      if (!canvasState) {
        return
      }
      const res = commandMoveNodes(canvasState, {
        nodeIds: [nodeId],
        targetParentId,
      })
      if (!res.ok || !res.nextState) {
        setInlineToast(res.error ?? 'Invalid drop target')
        return
      }
      applyCanvasState(res.nextState)
    },
    [applyCanvasState, canvasState],
  )

  const handleConfirmMoveDialog = useCallback(
    (destinationParentId: string): string | null => {
      if (!canvasState || !moveDialogTargetIds) {
        return 'Nothing to move.'
      }
      const res = commandMoveNodes(canvasState, {
        nodeIds: moveDialogTargetIds,
        targetParentId: destinationParentId,
      })
      if (!res.ok || !res.nextState) {
        return res.error ?? 'Invalid move destination.'
      }
      applyCanvasState(res.nextState)
      return null
    },
    [applyCanvasState, canvasState, moveDialogTargetIds],
  )

  const handleConfirmDelete = useCallback(() => {
    if (!canvasState || !deleteDialogTargetIds) {
      return
    }
    const res = commandDeleteBranches(canvasState, deleteDialogTargetIds)
    if (!res.ok || !res.nextState) {
      setInlineToast(res.error ?? 'Could not delete item.')
      return
    }
    applyCanvasState(res.nextState)
    clearSelection()
  }, [applyCanvasState, canvasState, clearSelection, deleteDialogTargetIds])

  const handleSelectSearchResult = useCallback(
    (nodeId: string) => {
      if (!canvasState) {
        return
      }
      const ancestors = getAncestorIds(canvasState.nodes, nodeId)
      expandNodes(ancestors)
      guardInspectorDirty(() => {
        setSelection([nodeId], { openInspector: true })
        setMobileView('canvas')
        setFocusNodeRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }))
      })
    },
    [canvasState, expandNodes, guardInspectorDirty, setSelection],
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
      setRepairDialogOpen(true)
      return
    }
    if (counts.moduleCount === 0) {
      setInlineToast('Add at least one module before generating your PRD.')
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

  const handleSaveAndExit = useCallback(() => {
    guardInspectorDirty(async () => {
      if (canvasState) {
        setIsSavingAndExiting(true)
        await persistCanvasNow(canvasState)
        setIsSavingAndExiting(false)
      }
      await navigate({ to: '/app' })
    })
  }, [canvasState, guardInspectorDirty, navigate, persistCanvasNow])

  // Derived parent options for dialogs
  const formParentOptions: SelectOption[] = useMemo(() => {
    if (!canvasState || !formDialogMode || formDialogMode.type !== 'add') {
      return []
    }
    if (formDialogMode.kind === 'feature') {
      return canvasState.nodes
        .filter((n) => n.kind === 'module')
        .map((m) => ({ value: m.id, label: m.title }))
    }
    if (formDialogMode.kind === 'subfeature') {
      return canvasState.nodes
        .filter((n) => n.kind === 'feature')
        .map((f) => ({ value: f.id, label: f.title }))
    }
    return []
  }, [canvasState, formDialogMode])

  const moveDestinationOptions: SelectOption[] = useMemo(() => {
    if (!canvasState || !moveDialogTargetIds || moveDialogTargetIds.length === 0) {
      return []
    }
    const sample = canvasState.nodes.find((n) => n.id === moveDialogTargetIds[0])
    if (!sample) {
      return []
    }
    const candidateKind = sample.kind === 'feature' ? 'module' : 'feature'
    return canvasState.nodes
      .filter((n) => n.kind === candidateKind)
      .map((candidate) => {
        const allValid = moveDialogTargetIds.every(
          (id) => validateMoveNode(canvasState.nodes, id, candidate.id).valid,
        )
        return {
          value: candidate.id,
          label: candidate.title,
          disabled: !allValid,
        }
      })
  }, [canvasState, moveDialogTargetIds])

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
      description: `${validation.invalidParentNodeIds.length} disconnected ${validation.invalidParentNodeIds.length === 1 ? 'item' : 'items'} must be repaired before generating your PRD.`,
      actionLabel: 'Review issues',
      onAction: () => setRepairDialogOpen(true),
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

  const contextMenuNode = contextMenu
    ? (activeNodes.find((n) => n.id === contextMenu.nodeId) ?? null)
    : null
  const contextMenuHasChildren = contextMenuNode
    ? activeNodes.some((n) => n.parentId === contextMenuNode.id)
    : false

  const deleteTargetNodes = deleteDialogTargetIds
    ? activeNodes.filter((n) => deleteDialogTargetIds.includes(n.id))
    : []
  const totalDeleteAffected = deleteDialogTargetIds
    ? collectSubtreeWithRoot(activeNodes, deleteDialogTargetIds).length
    : 0

  const isAnyModalOpen = Boolean(
    formDialogMode ||
    moveDialogTargetIds ||
    deleteDialogTargetIds ||
    repairDialogOpen ||
    unsavedPromptAction,
  )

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
          onDirtyChange={setInspectorDirty}
          onSaveNode={handleSaveInspectorNode}
          onClose={() =>
            guardInspectorDirty(() => {
              setInspectorDirty(false)
              setInspectorOpen(false)
            })
          }
          onSelectNode={(targetId) =>
            guardInspectorDirty(() => {
              setInspectorDirty(false)
              setSelection([targetId], { openInspector: true })
            })
          }
          onAddChild={handleTriggerAddChild}
          onDuplicateNode={handleDuplicateNode}
          onRequestDeleteNode={(nodeId) => setDeleteDialogTargetIds([nodeId])}
        />
      ) : (
        <MultiSelectInspector
          selectedNodes={selectedNodes}
          onDone={() => clearSelection()}
          onBulkMove={() => setMoveDialogTargetIds(selectedNodes.map((n) => n.id))}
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
          onRequestDeleteSelected={() =>
            setDeleteDialogTargetIds(
              selectedNodes.filter((n) => n.kind !== 'project').map((n) => n.id),
            )
          }
        />
      )}
    </aside>
  ) : null

  return (
    <>
      <CanvasShell
        projectId={project.id}
        projectName={displayProjectName}
        moduleCount={counts.moduleCount}
        featureCount={counts.featureCount}
        nodes={activeNodes}
        saveStatus={saveStatus}
        saveErrorMessage={saveErrorMessage}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        isAutoLayoutRunning={layoutStatus === 'running'}
        searchQuery={searchQuery}
        mobileView={mobileView}
        banner={activeBanner}
        inspectorAside={inspectorPanel}
        onSearchQueryChange={setSearchQuery}
        onSelectSearchResult={handleSelectSearchResult}
        onUndo={undo}
        onRedo={redo}
        onAutoLayout={() => void runAutoLayout()}
        onToggleMobileView={setMobileView}
        onSaveAndExit={handleSaveAndExit}
        onGeneratePrd={() =>
          guardInspectorDirty(() => {
            void executePrdGeneration()
          })
        }
        onRetrySave={() => canvasState && void persistCanvasNow(canvasState)}
        onNavigateStage={(stage) =>
          guardInspectorDirty(async () => {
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
          })
        }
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
          <EmptyHierarchyState
            projectName={displayProjectName}
            onAddFirstModule={() =>
              setFormDialogMode({ type: 'add', kind: 'module', defaultParentId: rootNode.id })
            }
          />
        ) : mobileView === 'outline' ? (
          <HierarchyOutline
            nodes={activeNodes}
            collapsedIds={collapsedIds}
            selectedNodeIds={selectedNodeIds}
            onSelectNode={(nodeId) =>
              guardInspectorDirty(() => {
                setSelection([nodeId], { openInspector: true })
              })
            }
            onToggleCollapse={toggleCollapseNode}
            onAddChild={handleTriggerAddChild}
            onOpenActions={(nodeId, anchor) => setContextMenu({ nodeId, anchor })}
          />
        ) : (
          <FeatureFlow
            nodes={activeNodes}
            positions={canvasState?.positions ?? {}}
            collapsedIds={collapsedIds}
            selectedNodeIds={selectedNodeIds}
            searchQuery={searchQuery}
            toolMode={toolMode}
            dropTargetHighlight={dropTargetHighlight}
            focusNodeRequest={focusNodeRequest}
            fitViewNonce={fitViewNonce}
            isModalOpen={isAnyModalOpen}
            onSelectNodes={(nodeIds, openInspector) =>
              guardInspectorDirty(() => {
                setInspectorDirty(false)
                setSelection(nodeIds, { openInspector })
              })
            }
            onToggleCollapse={toggleCollapseNode}
            onChangeToolMode={setToolMode}
            onTriggerAddNode={handleTriggerAddByKind}
            onOpenNodeContextMenu={(nodeId, anchor) => setContextMenu({ nodeId, anchor })}
            onCommitDragPositions={commitDragPositions}
            onDropReparentNode={handleDropReparentNode}
            onInvalidDropFeedback={(reason) => setInlineToast(reason)}
            onSetDropTargetHighlight={setDropTargetHighlight}
            onViewportChange={setViewport}
            onUndo={undo}
            onRedo={redo}
            onRequestDeleteSelection={() => {
              const deletable = selectedNodeIds.filter((id) => id !== rootNode?.id)
              if (deletable.length > 0) {
                setDeleteDialogTargetIds(deletable)
              }
            }}
            onEscapeShortcut={() => {
              setContextMenu(null)
              if (selectedNodeIds.length > 0) {
                guardInspectorDirty(() => {
                  setInspectorDirty(false)
                  clearSelection()
                })
              }
            }}
          />
        )}
      </CanvasShell>

      {/* Node Context Menu */}
      <NodeContextMenu
        node={contextMenuNode}
        hasChildren={contextMenuHasChildren}
        isCollapsed={contextMenuNode ? collapsedIds.includes(contextMenuNode.id) : false}
        anchor={contextMenu?.anchor ?? null}
        onClose={() => setContextMenu(null)}
        onRename={(nodeId) => {
          const target = activeNodes.find((n) => n.id === nodeId)
          if (target) {
            setFormDialogMode({
              type: 'rename',
              nodeId: target.id,
              kind: target.kind,
              initialTitle: target.title,
            })
          }
        }}
        onEditDetails={(nodeId) =>
          guardInspectorDirty(() => setSelection([nodeId], { openInspector: true }))
        }
        onAddChild={handleTriggerAddChild}
        onMove={(node) => setMoveDialogTargetIds([node.id])}
        onDuplicate={handleDuplicateNode}
        onToggleCollapse={toggleCollapseNode}
        onRequestDelete={(nodeId) => setDeleteDialogTargetIds([nodeId])}
      />

      {/* Add / Rename Dialog */}
      <NodeFormDialog
        open={Boolean(formDialogMode)}
        mode={formDialogMode}
        parentOptions={formParentOptions}
        onOpenChange={(open) => {
          if (!open) {
            setFormDialogMode(null)
          }
        }}
        onSubmitAdd={handleAddNodeSubmit}
        onSubmitRename={handleRenameSubmit}
      />

      {/* Move Dialog */}
      <MoveNodeDialog
        open={Boolean(moveDialogTargetIds && moveDialogTargetIds.length > 0)}
        targetKindLabel={
          moveDialogTargetIds &&
          activeNodes.find((n) => n.id === moveDialogTargetIds[0])?.kind === 'feature'
            ? 'module'
            : 'feature'
        }
        nodeCount={moveDialogTargetIds?.length ?? 0}
        currentParentId={
          moveDialogTargetIds
            ? (activeNodes.find((n) => n.id === moveDialogTargetIds[0])?.parentId ?? null)
            : null
        }
        destinationOptions={moveDestinationOptions}
        onOpenChange={(open) => {
          if (!open) {
            setMoveDialogTargetIds(null)
          }
        }}
        onConfirmMove={handleConfirmMoveDialog}
      />

      {/* Undoable Delete Subtree Dialog */}
      <DeleteBranchDialog
        open={Boolean(deleteDialogTargetIds && deleteDialogTargetIds.length > 0)}
        targetNames={deleteTargetNodes.map((n) => n.title)}
        totalAffectedCount={totalDeleteAffected}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteDialogTargetIds(null)
          }
        }}
        onConfirmDelete={handleConfirmDelete}
      />

      {/* Invalid Parent Repair Dialog */}
      <InvalidParentRepairDialog
        open={repairDialogOpen}
        nodes={activeNodes}
        invalidNodeIds={validation.invalidParentNodeIds}
        onOpenChange={setRepairDialogOpen}
        onCommitRepairs={(repairs) => {
          if (!canvasState) return 'Canvas unavailable.'
          const res = commandRepairInvalidParents(canvasState, repairs)
          if (!res.ok || !res.nextState) {
            return res.error ?? 'Could not apply parent fixes.'
          }
          applyCanvasState(res.nextState)
          return null
        }}
      />

      {/* Unsaved Inspector Edits Prompt */}
      <Dialog
        open={Boolean(unsavedPromptAction)}
        onOpenChange={(open) => {
          if (!open) {
            setUnsavedPromptAction(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard unsaved inspector edits?</DialogTitle>
            <DialogDescription>
              You have unsaved edits in the details panel. Discard them to continue, or go back and
              click Save changes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setUnsavedPromptAction(null)}>
              Keep editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const pending = unsavedPromptAction
                setUnsavedPromptAction(null)
                setInspectorDirty(false)
                pending?.()
              }}
            >
              Discard edits
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
