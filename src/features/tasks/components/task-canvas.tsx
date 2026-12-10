import { useCallback, useMemo, useState } from 'react'
import '@xyflow/react/dist/style.css'
import {
  MiniMap,
  type Edge,
  type Node,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react'
import { Check } from 'lucide-react'
import {
  CanvasZoomControls,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
} from '@/features/feature-canvas/components/canvas-zoom-controls'
import { FloatingTools } from '@/features/feature-canvas/components/floating-tools'
import { FeatureCanvasNode } from '@/features/feature-canvas/components/nodes/feature-node'
import { ModuleCanvasNode } from '@/features/feature-canvas/components/nodes/module-node'
import { ProjectCanvasNode } from '@/features/feature-canvas/components/nodes/project-node'
import { SubfeatureCanvasNode } from '@/features/feature-canvas/components/nodes/subfeature-node'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  computeHierarchyCounts,
  computeNodeBranchCounts,
  getVisibleHierarchyProjection,
} from '@/features/feature-canvas/domain/hierarchy-selectors'
import { computeHierarchyLayoutPositions } from '@/features/feature-canvas/layout/elk-layout'
import type { CanvasToolMode } from '@/features/feature-canvas/store/feature-canvas-store'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useTheme } from '@/lib/theme'
import { buildTaskHierarchyGraph } from '../canvas/task-hierarchy-graph'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TasksContainerNode } from './tasks-container-node'

const NODE_TYPES = {
  project: ProjectCanvasNode,
  module: ModuleCanvasNode,
  feature: FeatureCanvasNode,
  subfeature: SubfeatureCanvasNode,
  'tasks-container': TasksContainerNode,
} as const

export interface TaskCanvasProps {
  /** Confirmed Feature Canvas hierarchy; defaults to an empty hierarchy
   * (project-level tasks still render as a standalone container). */
  hierarchyNodes?: readonly FeatureHierarchyNode[]
}

export function TaskCanvas(props: TaskCanvasProps) {
  return (
    <ReactFlowProvider>
      <TaskCanvasInner {...props} />
    </ReactFlowProvider>
  )
}

function TaskCanvasInner({ hierarchyNodes = [] }: TaskCanvasProps) {
  const { resolvedTheme } = useTheme()
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const setViewport = useTaskWorkspaceStore((state) => state.setViewport)
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select')
  const [collapsedIds, setCollapsedIds] = useState<readonly string[]>([])
  const [selectedNodeIds, setSelectedNodeIds] = useState<readonly string[]>([])
  const [viewAllContainerId, setViewAllContainerId] = useState<string | null>(null)
  const reactFlow = useReactFlow()

  const handleToggleCollapse = useCallback((nodeId: string) => {
    setCollapsedIds((current) =>
      current.includes(nodeId)
        ? current.filter((id) => id !== nodeId)
        : [...current, nodeId],
    )
  }, [])

  const handleOpenTask = useCallback(
    (taskId: string) => {
      selectTask(taskId)
    },
    [selectTask],
  )

  const graph = useMemo(
    () => buildTaskHierarchyGraph(hierarchyNodes, workspace?.tasks ?? []),
    [hierarchyNodes, workspace?.tasks],
  )

  const projection = useMemo(
    () => getVisibleHierarchyProjection([...hierarchyNodes], collapsedIds),
    [hierarchyNodes, collapsedIds],
  )

  const { flowNodes, flowEdges } = useMemo(() => {
    if (!workspace) {
      return { flowNodes: [] as Node[], flowEdges: [] as Edge[] }
    }

    const counts = computeHierarchyCounts([...hierarchyNodes])
    const collapsedSet = new Set(collapsedIds)
    const selectedSet = new Set(selectedNodeIds)
    const hierarchyIdSet = new Set(hierarchyNodes.map((node) => node.id))
    const visibleIdSet = new Set(projection.visibleNodes.map((node) => node.id))
    const visibleContainers = graph.containers.filter(
      (container) => !hierarchyIdSet.has(container.ownerId) || visibleIdSet.has(container.ownerId),
    )

    const layoutNodes = [
      ...projection.visibleNodes.map((node) => ({
        id: node.id,
        kind: node.kind,
        parentId: node.parentId,
        order: node.order,
      })),
      ...visibleContainers.map((container) => ({
        id: container.id,
        kind: 'tasks-container',
        parentId: container.ownerId,
        order: 0,
      })),
    ]
    const positions = computeHierarchyLayoutPositions(layoutNodes, graph.dimensions)
    const positionOf = (id: string) => positions[id] ?? { x: 0, y: 0 }

    const hierarchyFlowNodes: Node[] = projection.visibleNodes.map((node) => {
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
            featureCount: branchCounts.featureCount,
            subfeatureCount: branchCounts.subfeatureCount,
            isCollapsed: collapsedSet.has(node.id),
            isSelected,
            isSearchMatch: false,
            onToggleCollapse: handleToggleCollapse,
          },
        }
      }
      if (node.kind === 'feature') {
        const branchCounts = computeNodeBranchCounts([...hierarchyNodes], node.id)
        return {
          id: node.id,
          type: 'feature',
          position: positionOf(node.id),
          selected: isSelected,
          data: {
            nodeId: node.id,
            title: node.title,
            priority: node.priority,
            subfeatureCount: branchCounts.subfeatureCount,
            isCollapsed: collapsedSet.has(node.id),
            isSelected,
            isSearchMatch: false,
            onToggleCollapse: handleToggleCollapse,
          },
        }
      }
      return {
        id: node.id,
        type: 'subfeature',
        position: positionOf(node.id),
        selected: isSelected,
        data: {
          nodeId: node.id,
          title: node.title,
          priority: node.priority,
          isSelected,
          isSearchMatch: false,
        },
      }
    })

    const containerFlowNodes: Node[] = visibleContainers.map((container) => {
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
          hasMore: container.totalCount > container.previewTasks.length,
          isSelected: selectedSet.has(container.id),
          onOpenTask: handleOpenTask,
          onViewAll: setViewAllContainerId,
        },
      }
    })

    const kindById = new Map(projection.visibleNodes.map((node) => [node.id, node.kind]))
    const edgeStyle = { stroke: 'var(--canvas-edge)', strokeWidth: 1.5 }
    const hierarchyEdges = projection.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: kindById.get(edge.source) === 'project' ? 'bezier' : 'straight',
      selectable: false,
      focusable: false,
      style: edgeStyle,
    }))
    const containerEdges = visibleContainers
      .filter((container) => visibleIdSet.has(container.ownerId))
      .map((container) => ({
        id: `e_${container.ownerId}__${container.id}`,
        source: container.ownerId,
        target: container.id,
        type: container.ownerKind === 'project' ? 'bezier' : 'straight',
        selectable: false,
        focusable: false,
        style: edgeStyle,
      }))

    return {
      flowNodes: [...hierarchyFlowNodes, ...containerFlowNodes] as Node[],
      flowEdges: [...hierarchyEdges, ...containerEdges] as Edge[],
    }
  }, [
    workspace,
    hierarchyNodes,
    projection,
    graph,
    collapsedIds,
    selectedNodeIds,
    handleToggleCollapse,
    handleOpenTask,
  ])

  const viewAllContainer =
    graph.containers.find((container) => container.id === viewAllContainerId) ?? null

  if (!workspace) return null

  const panMode = toolMode === 'pan'

  function zoomToSelection() {
    const selected = reactFlow.getNodes().filter((node) => selectedNodeIds.includes(node.id))
    if (selected.length > 0) {
      void reactFlow.fitView({ nodes: selected, padding: 0.35, maxZoom: 1.25, duration: 220 })
    }
  }

  return (
    <div className="feature-canvas-surface relative min-h-0 flex-1 overflow-hidden">
      <div className="feature-canvas-dot-grid" aria-hidden="true" />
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
        fitViewOptions={{ padding: 0.18 }}
        className="feature-flow"
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => setSelectedNodeIds([node.id])}
        onPaneClick={() => {
          setSelectedNodeIds([])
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
              {viewAllContainer ? `${viewAllContainer.ownerTitle} tasks` : 'Tasks'}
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
    </div>
  )
}
