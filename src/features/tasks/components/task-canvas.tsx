import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import '@xyflow/react/dist/style.css'
import {
  MiniMap,
  type Edge,
  type Node,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react'
import { Check, Layers } from 'lucide-react'
import {
  CanvasZoomControls,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
} from '@/features/feature-canvas/components/canvas-zoom-controls'
import { FloatingTools } from '@/features/feature-canvas/components/floating-tools'
import { keepMeasuredSize } from '@/features/feature-canvas/components/keep-measured-size'
import { ReactFlowAdaptiveGridBackground } from '@/features/feature-canvas/components/react-flow-adaptive-grid-background'
import { FeatureCanvasNode } from '@/features/feature-canvas/components/nodes/feature-node'
import { ModuleCanvasNode } from '@/features/feature-canvas/components/nodes/module-node'
import { ProjectCanvasNode } from '@/features/feature-canvas/components/nodes/project-node'
import type {
  FeatureHierarchyNode,
  FeaturePriority,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { NODE_DIMENSIONS_BY_KIND } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  computeHierarchyCounts,
  computeNodeBranchCounts,
  getSubfeatureGroups,
  getVisibleHierarchyProjection,
} from '@/features/feature-canvas/domain/hierarchy-selectors'
import { MAX_CAPABILITY_BEHAVIOR_PREVIEW } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { CanvasToolMode } from '@/features/feature-canvas/store/feature-canvas-store'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useTheme } from '@/lib/theme'
import {
  computeHierarchyLayoutPositions,
  MAX_CONTAINER_PREVIEW_TASKS,
} from '@/features/feature-canvas/layout/elk-layout'
import { createFlowReconciler } from '../canvas/flow-reconciliation'
import {
  buildTaskHierarchyEdges,
  buildTaskHierarchyGraph,
  filterTaskHierarchyGraphToPopulatedBranches,
  filterVisibleTaskHierarchyGraph,
  resolveTaskDirectOwner,
} from '../canvas/task-hierarchy-graph'
import { resolveBuildScope } from '../domain/generation/provisional-plan'
import { getActivePhaseId, getTaskPhases, getTasksByPhase } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TasksContainerNode } from './tasks-container-node'

const NODE_TYPES = {
  project: ProjectCanvasNode,
  module: ModuleCanvasNode,
  feature: FeatureCanvasNode,
  'tasks-container': TasksContainerNode,
} as const

export interface TaskCanvasProps {
  /** Confirmed Feature Canvas hierarchy; defaults to an empty hierarchy
   * (tasks still render under derived Foundation/recovery branches). */
  hierarchyNodes?: readonly FeatureHierarchyNode[]
  /** Plans the tasks of one capability again after its generation failed. */
  onRetryFeature?: (featureId: string) => void
}

const NO_HIERARCHY: readonly FeatureHierarchyNode[] = []

export function TaskCanvas(props: TaskCanvasProps) {
  return (
    <ReactFlowProvider>
      <TaskCanvasInner {...props} />
    </ReactFlowProvider>
  )
}

function getPriorityShortLabel(priority: FeaturePriority | null): string | null {
  switch (priority) {
    case 'must-have':
      return 'Must'
    case 'should-have':
      return 'Should'
    case 'optional':
      return 'Optional'
    default:
      return null
  }
}

function TaskCanvasInner({ hierarchyNodes = NO_HIERARCHY, onRetryFeature }: TaskCanvasProps) {
  const { resolvedTheme } = useTheme()
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const draft = useTaskWorkspaceStore((state) => state.draft)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const setViewport = useTaskWorkspaceStore((state) => state.setViewport)
  const phaseId = useTaskWorkspaceStore((state) => state.phaseId)
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select')
  const [collapsedIds, setCollapsedIds] = useState<readonly string[]>([])
  const [selectedNodeIds, setSelectedNodeIds] = useState<readonly string[]>([])
  const [viewAllContainerId, setViewAllContainerId] = useState<string | null>(null)
  const [selectedSubfeatureId, setSelectedSubfeatureId] = useState<string | null>(null)
  const [viewAllBehaviorsFeatureId, setViewAllBehaviorsFeatureId] = useState<string | null>(null)
  const [reconcileNodes] = useState(() => createFlowReconciler<Node>())
  const [reconcileEdges] = useState(() => createFlowReconciler<Edge>())
  const reactFlow = useReactFlow()
  const surfaceRef = useRef<HTMLDivElement>(null)

  const handleToggleCollapse = useCallback((nodeId: string) => {
    setCollapsedIds((current) =>
      current.includes(nodeId) ? current.filter((id) => id !== nodeId) : [...current, nodeId],
    )
  }, [])

  const handleOpenTask = useCallback(
    (taskId: string) => {
      selectTask(taskId)
    },
    [selectTask],
  )

  const handleInspectSubfeature = useCallback((subfeatureId: string) => {
    setSelectedSubfeatureId(subfeatureId)
  }, [])

  // Viewport and selection live on the same workspace object but never change
  // the graph, so only the plan itself may invalidate it.
  const tasks = workspace?.tasks
  const storedPhases = workspace?.phases
  const phases = useMemo(
    () => (tasks ? getTaskPhases({ tasks, phases: storedPhases }) : []),
    [tasks, storedPhases],
  )
  const activePhaseId = getActivePhaseId(phases, phaseId)
  const scopedTasks = useMemo(
    () => (tasks ? getTasksByPhase(tasks, phases, activePhaseId) : []),
    [tasks, phases, activePhaseId],
  )
  const draftUnits = draft?.units
  const draftActive = draft?.active ?? false
  const scopedUnits = useMemo(() => {
    if (!draftUnits || !activePhaseId) return draftUnits
    const inPhase = new Set(
      resolveBuildScope(hierarchyNodes)
        .features.filter((feature) => feature.phaseId === activePhaseId)
        .map((feature) => feature.id),
    )
    return draftUnits.filter((unit) => inPhase.has(unit.featureId))
  }, [draftUnits, activePhaseId, hierarchyNodes])

  // R38.38 §5–§6: the Canvas consumes the same phase scope as List/Kanban.
  // The graph is built from the scoped tasks, then canonical branches
  // without matching tasks are pruned. All phases keeps the full graph.
  const graph = useMemo(
    () => buildTaskHierarchyGraph(hierarchyNodes, scopedTasks, scopedUnits),
    [hierarchyNodes, scopedTasks, scopedUnits],
  )
  const phaseGraph = useMemo(
    () => (activePhaseId ? filterTaskHierarchyGraphToPopulatedBranches(graph) : graph),
    [graph, activePhaseId],
  )

  const projection = useMemo(
    () => getVisibleHierarchyProjection([...hierarchyNodes], collapsedIds),
    [hierarchyNodes, collapsedIds],
  )

  const hierarchyNodeById = useMemo(
    () => new Map(hierarchyNodes.map((node) => [node.id, node])),
    [hierarchyNodes],
  )

  const behaviorGroupsByFeature = useMemo(
    () =>
      new Map(
        getSubfeatureGroups([...hierarchyNodes]).map((group) => [
          group.featureId,
          group.subfeatures,
        ]),
      ),
    [hierarchyNodes],
  )

  const { visibleGraph, visibleLayoutIds, positions, flowEdges } = useMemo(() => {
    // Unified collapse projection (R38.36.5 §9): containers and derived
    // branches disappear with their collapsed ancestor; canonical nodes
    // come from the shared hierarchy projection above.
    const visibleGraph = filterVisibleTaskHierarchyGraph(phaseGraph, collapsedIds)
    const positions = computeHierarchyLayoutPositions(
      visibleGraph.layoutNodes,
      visibleGraph.dimensions,
    )
    const visibleLayoutIds = new Set(visibleGraph.layoutNodes.map((node) => node.id))
    const edgeStyle = { stroke: 'var(--canvas-edge)', strokeWidth: 1.5 }
    const dashedEdgeStyle = { ...edgeStyle, strokeDasharray: '5 5', opacity: 0.65 }
    const edges: Edge[] = buildTaskHierarchyEdges(visibleGraph, visibleLayoutIds).map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'default' as const,
      selectable: false,
      focusable: false,
      style: edge.edgeKind === 'hierarchy' ? edgeStyle : dashedEdgeStyle,
    }))
    return { visibleGraph, visibleLayoutIds, positions, flowEdges: reconcileEdges(edges) }
  }, [phaseGraph, collapsedIds, reconcileEdges])

  const flowNodes = useMemo(() => {
    const counts = computeHierarchyCounts([...hierarchyNodes])
    const collapsedSet = new Set(collapsedIds)
    const selectedSet = new Set(selectedNodeIds)
    const positionOf = (id: string) => positions[id] ?? { x: 0, y: 0 }

    const hierarchyFlowNodes: Node[] = projection.visibleNodes
      .filter(
        (node): node is FeatureHierarchyNode & { kind: 'project' | 'module' | 'feature' } =>
          node.kind !== 'subfeature',
      )
      .filter((node) => !activePhaseId || visibleLayoutIds.has(node.id))
      .map((node) => {
        const isSelected = selectedSet.has(node.id)
        if (node.kind === 'project') {
          return {
            id: node.id,
            type: 'project',
            position: positionOf(node.id),
            selected: isSelected,
            data: {
              nodeId: node.id,
              title: node.title,
              moduleCount: counts.moduleCount,
              featureCount: counts.featureCount,
              isSelected,
              isSearchMatch: false,
            },
          }
        }
        if (node.kind === 'module') {
          const branchCounts = computeNodeBranchCounts([...hierarchyNodes], node.id)
          return {
            id: node.id,
            type: 'module',
            position: positionOf(node.id),
            selected: isSelected,
            data: {
              nodeId: node.id,
              title: node.title,
              capabilityCount: branchCounts.featureCount,
              isCollapsed: collapsedSet.has(node.id),
              isCollapsible: graph.derivedNodes.some(
                (derived) => derived.derivedKind === 'module-group' && derived.moduleId === node.id,
              ),
              isSelected,
              isSearchMatch: false,
              onToggleCollapse: handleToggleCollapse,
            },
          }
        }
        const branchCounts = computeNodeBranchCounts([...hierarchyNodes], node.id)
        const isCollapsed = collapsedSet.has(node.id)
        const behaviors = isCollapsed
          ? []
          : (behaviorGroupsByFeature.get(node.id) ?? []).map((behavior) => ({
              id: behavior.id,
              title: behavior.title,
              priority: behavior.priority,
            }))
        const selectedBehaviorId =
          selectedSubfeatureId &&
          (behaviorGroupsByFeature.get(node.id) ?? []).some(
            (behavior) => behavior.id === selectedSubfeatureId,
          )
            ? selectedSubfeatureId
            : null
        return {
          id: node.id,
          type: 'feature',
          position: positionOf(node.id),
          selected: isSelected,
          data: {
            nodeId: node.id,
            title: node.title,
            priority: node.priority,
            behaviorCount: branchCounts.subfeatureCount,
            behaviors: behaviors.slice(0, MAX_CAPABILITY_BEHAVIOR_PREVIEW),
            hasMoreBehaviors: behaviors.length > MAX_CAPABILITY_BEHAVIOR_PREVIEW,
            isCollapsed,
            isCollapsible: graph.containersByOwner.has(node.id),
            isSelected,
            isSearchMatch: false,
            selectedBehaviorId,
            onToggleCollapse: handleToggleCollapse,
            onSelectBehavior: handleInspectSubfeature,
            onViewAllBehaviors: setViewAllBehaviorsFeatureId,
          },
        }
      })

    // Derived Foundation / module-technical / recovery presentation nodes,
    // rendered with the ordinary project/module/feature node components.
    // Canonical counts above never include them (R38.36.5 §3, §11).
    const derivedFlowNodes: Node[] = visibleGraph.derivedNodes.map((derived) => {
      const isSelected = selectedSet.has(derived.id)
      if (derived.kind === 'project') {
        return {
          id: derived.id,
          type: 'project',
          position: positionOf(derived.id),
          selected: isSelected,
          data: {
            nodeId: derived.id,
            title: derived.title,
            moduleCount: counts.moduleCount,
            featureCount: counts.featureCount,
            subtitle: 'Project overview',
            isSelected,
            isSearchMatch: false,
          },
        }
      }
      if (derived.kind === 'module') {
        const groupCount = graph.derivedNodes.filter(
          (candidate) => candidate.parentId === derived.id,
        ).length
        return {
          id: derived.id,
          type: 'module',
          position: positionOf(derived.id),
          selected: isSelected,
          data: {
            nodeId: derived.id,
            title: derived.title,
            capabilityCount: groupCount,
            itemKind: 'task-group',
            isCollapsed: collapsedSet.has(derived.id),
            isCollapsible: true,
            isSelected,
            isSearchMatch: false,
            onToggleCollapse: handleToggleCollapse,
          },
        }
      }
      return {
        id: derived.id,
        type: 'feature',
        position: positionOf(derived.id),
        selected: isSelected,
        data: {
          nodeId: derived.id,
          title: derived.title,
          priority: null,
          roleLabel: 'Task group',
          behaviorCount: 0,
          behaviors: [],
          hasMoreBehaviors: false,
          isCollapsed: collapsedSet.has(derived.id),
          isCollapsible: true,
          isSelected,
          isSearchMatch: false,
          onToggleCollapse: handleToggleCollapse,
        },
      }
    })

    const containerFlowNodes: Node[] = visibleGraph.containers.map((container) => {
      const dimension = graph.dimensions[container.id]!
      return {
        id: container.id,
        type: 'tasks-container',
        position: positionOf(container.id),
        width: dimension.width,
        height: dimension.height,
        selected: selectedSet.has(container.id),
        data: {
          containerId: container.id,
          ownerId: container.ownerId,
          ownerTitle: container.ownerTitle,
          doneCount: container.doneCount,
          totalCount: container.totalCount,
          previewTasks: container.previewTasks,
          hasMore: container.totalCount > MAX_CONTAINER_PREVIEW_TASKS,
          isSelected: selectedSet.has(container.id),
          state: container.state,
          onRetry:
            !draftActive && (container.state === 'failed' || container.state === 'cancelled')
              ? onRetryFeature
              : undefined,
          onOpenTask: handleOpenTask,
          onViewAll: setViewAllContainerId,
        },
      }
    })

    return reconcileNodes(
      [...hierarchyFlowNodes, ...derivedFlowNodes, ...containerFlowNodes].map((node) =>
        keepMeasuredSize(node, reactFlow),
      ),
    )
  }, [
    hierarchyNodes,
    projection,
    graph,
    visibleGraph,
    visibleLayoutIds,
    positions,
    draftActive,
    onRetryFeature,
    reconcileNodes,
    reactFlow,
    activePhaseId,
    collapsedIds,
    selectedNodeIds,
    selectedSubfeatureId,
    behaviorGroupsByFeature,
    handleToggleCollapse,
    handleOpenTask,
    handleInspectSubfeature,
  ])

  // R38.38 §7: when a phase change leaves every node outside the current
  // viewport, fit the filtered graph. The viewport is otherwise preserved
  // and the canvas never remounts on phase changes.
  const previousPhaseIdRef = useRef(activePhaseId)
  useEffect(() => {
    if (previousPhaseIdRef.current === activePhaseId) return
    previousPhaseIdRef.current = activePhaseId
    const surface = surfaceRef.current
    if (!surface || flowNodes.length === 0) return
    const viewport = reactFlow.getViewport()
    if (viewport.zoom <= 0) return
    const worldLeft = -viewport.x / viewport.zoom
    const worldTop = -viewport.y / viewport.zoom
    const worldRight = worldLeft + surface.clientWidth / viewport.zoom
    const worldBottom = worldTop + surface.clientHeight / viewport.zoom
    const intersects = flowNodes.some((node) => {
      const dimension =
        graph.dimensions[node.id] ??
        NODE_DIMENSIONS_BY_KIND[node.type as keyof typeof NODE_DIMENSIONS_BY_KIND]
      const width = dimension?.width ?? 200
      const height = dimension?.height ?? 60
      return (
        node.position.x < worldRight &&
        node.position.x + width > worldLeft &&
        node.position.y < worldBottom &&
        node.position.y + height > worldTop
      )
    })
    if (!intersects) {
      void reactFlow.fitView({ padding: 0.18, duration: 220 })
    }
  }, [activePhaseId, flowNodes, graph.dimensions, reactFlow])

  const viewAllContainer =
    graph.containers.find((container) => container.id === viewAllContainerId) ?? null

  const viewAllBehaviorsFeature = viewAllBehaviorsFeatureId
    ? (hierarchyNodeById.get(viewAllBehaviorsFeatureId) ?? null)
    : null
  const viewAllBehaviors = viewAllBehaviorsFeatureId
    ? [...(behaviorGroupsByFeature.get(viewAllBehaviorsFeatureId) ?? [])]
    : []

  const viewAllTaskOwnerLabels = new Map<string, string>()
  if (viewAllContainer) {
    for (const task of viewAllContainer.tasks) {
      const direct = resolveTaskDirectOwner(task, hierarchyNodeById)
      if (direct?.kind === 'subfeature') {
        viewAllTaskOwnerLabels.set(task.id, direct.title)
      }
    }
  }

  if (!workspace) return null

  const panMode = toolMode === 'pan'

  function zoomToSelection() {
    const selected = reactFlow.getNodes().filter((node) => selectedNodeIds.includes(node.id))
    if (selected.length > 0) {
      void reactFlow.fitView({ nodes: selected, padding: 0.35, maxZoom: 1.25, duration: 220 })
    }
  }

  return (
    <div
      ref={surfaceRef}
      className="feature-canvas-surface relative min-h-0 flex-1 overflow-hidden"
    >
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        forceColorMode={resolvedTheme}
        minZoom={MIN_CANVAS_ZOOM}
        maxZoom={MAX_CANVAS_ZOOM}
        panOnScroll
        zoomOnScroll={false}
        zoomOnPinch
        panActivationKeyCode="Space"
        panOnDrag={panMode ? true : [1, 2]}
        selectionOnDrag={!panMode}
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        deleteKeyCode={null}
        nodesConnectable={false}
        nodesDraggable={false}
        fitView={!workspace.viewportInitialized}
        defaultViewport={workspace.viewportInitialized ? workspace.viewport : undefined}
        fitViewOptions={{ padding: 0.18, minZoom: 0.65, maxZoom: 1 }}
        className="feature-flow"
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => setSelectedNodeIds([node.id])}
        onPaneClick={() => {
          setSelectedNodeIds([])
          setSelectedSubfeatureId(null)
          selectTask(null)
        }}
        onSelectionChange={({ nodes: rfSelected }) => {
          const nextIds = rfSelected.map((node) => node.id)
          if (
            nextIds.length !== selectedNodeIds.length ||
            nextIds.some((id, index) => id !== selectedNodeIds[index])
          ) {
            setSelectedNodeIds(nextIds)
          }
        }}
        onMoveEnd={(_, viewport) => setViewport(viewport)}
      >
        <ReactFlowAdaptiveGridBackground />
        <MiniMap
          pannable
          zoomable
          bgColor="var(--feature-minimap-bg)"
          maskColor="var(--feature-minimap-mask)"
          maskStrokeColor="var(--feature-minimap-mask-stroke)"
          maskStrokeWidth={1}
          nodeStrokeColor={(node) =>
            selectedNodeIds.includes(node.id)
              ? 'var(--accent)'
              : 'var(--feature-minimap-node-stroke)'
          }
          nodeBorderRadius={4}
          style={{
            width: 180,
            height: 110,
            backgroundColor: 'var(--feature-minimap-bg)',
            border: '1px solid var(--feature-minimap-border)',
            borderRadius: '10px',
            overflow: 'hidden',
          }}
          nodeColor={(node) =>
            selectedNodeIds.includes(node.id) ? 'var(--accent)' : 'var(--feature-minimap-node)'
          }
          className="hidden sm:block"
        />
      </ReactFlow>

      <div className="pointer-events-none absolute top-4 left-4 z-20">
        <div className="pointer-events-auto">
          <FloatingTools toolMode={toolMode} onChangeToolMode={setToolMode} />
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2">
        <div className="pointer-events-auto">
          <CanvasZoomControls
            zoom={workspace.viewport.zoom}
            hasSelection={selectedNodeIds.length > 0}
            onZoomIn={() => void reactFlow.zoomIn({ duration: 160 })}
            onZoomOut={() => void reactFlow.zoomOut({ duration: 160 })}
            onSelectZoomPreset={(zoom) => void reactFlow.zoomTo(zoom, { duration: 160 })}
            onFitToView={() => void reactFlow.fitView({ padding: 0.18, duration: 220 })}
            onZoomToSelection={zoomToSelection}
          />
        </div>
      </div>

      <Dialog
        open={viewAllContainer !== null}
        onOpenChange={(open) => !open && setViewAllContainerId(null)}
      >
        <DialogContent className="w-[440px]">
          <DialogHeader>
            <DialogTitle>
              {viewAllContainer
                ? `Implementation tasks for ${viewAllContainer.ownerTitle}`
                : 'Implementation tasks'}
            </DialogTitle>
            <DialogDescription>
              {viewAllContainer
                ? `${viewAllContainer.doneCount} of ${viewAllContainer.totalCount} completed. Select a task to inspect it.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {viewAllContainer ? (
            <ul className="max-h-[50vh] space-y-1 overflow-y-auto rounded-[8px] border border-border bg-surface p-2">
              {viewAllContainer.tasks.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
                    onClick={() => {
                      setViewAllContainerId(null)
                      selectTask(task.id)
                    }}
                  >
                    {task.status === 'Done' ? (
                      <Check className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                    ) : (
                      <span className="size-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="shrink-0 font-mono text-[10px] text-foreground-muted">
                      {task.displayId}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-foreground">
                      {task.title}
                    </span>
                    {viewAllTaskOwnerLabels.get(task.id) ? (
                      <span className="max-w-[35%] shrink-0 truncate text-[10px] text-foreground-muted">
                        {viewAllTaskOwnerLabels.get(task.id)}
                      </span>
                    ) : null}
                    <span className="shrink-0 rounded-full border border-border-subtle px-2 py-0.5 text-[10px] text-foreground-muted">
                      {task.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={viewAllBehaviorsFeature !== null}
        onOpenChange={(open) => !open && setViewAllBehaviorsFeatureId(null)}
      >
        <DialogContent className="w-[440px]">
          <DialogHeader>
            <DialogTitle>
              {viewAllBehaviorsFeature
                ? `Behaviors of ${viewAllBehaviorsFeature.title}`
                : 'Behaviors'}
            </DialogTitle>
            <DialogDescription>
              {viewAllBehaviorsFeature
                ? `${viewAllBehaviors.length} confirmed behaviors. Select a behavior to inspect it.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {viewAllBehaviorsFeature ? (
            <ul className="max-h-[50vh] space-y-1 overflow-y-auto rounded-[8px] border border-border bg-surface p-2">
              {viewAllBehaviors.map((behavior) => {
                const priorityLabel = getPriorityShortLabel(behavior.priority)
                return (
                  <li key={behavior.id}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
                      onClick={() => {
                        setViewAllBehaviorsFeatureId(null)
                        setSelectedSubfeatureId(behavior.id)
                      }}
                    >
                      <Layers className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-[12px] text-foreground">
                        {behavior.title}
                      </span>
                      {priorityLabel ? (
                        <span className="shrink-0 rounded-full border border-border-subtle px-2 py-0.5 text-[10px] text-foreground-muted">
                          {priorityLabel}
                        </span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
