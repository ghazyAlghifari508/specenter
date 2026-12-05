import { useMemo, useState } from 'react'
import '@xyflow/react/dist/style.css'
import {
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
  type NodeProps,
  useReactFlow,
} from '@xyflow/react'
import { AlertTriangle } from 'lucide-react'
import {
  CanvasZoomControls,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
} from '@/features/feature-canvas/components/canvas-zoom-controls'
import { FloatingTools } from '@/features/feature-canvas/components/floating-tools'
import type { CanvasToolMode } from '@/features/feature-canvas/store/feature-canvas-store'
import { cn } from '@/lib/cn'
import type { ImplementationTask } from '@/schemas/task'
import { useTheme } from '@/lib/theme'
import { measureTaskNode } from '../canvas/dagre-layout'
import { getDependencyWarnings, getVisibleTasks } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskPriorityIndicator } from './task-priority-indicator'

interface TaskNodeData extends Record<string, unknown> {
  task: ImplementationTask
  dimmed: boolean
  warning: boolean
}

type TaskFlowNode = Node<TaskNodeData, 'task'>

const TASK_NODE_TYPES = { task: TaskNode }

export function TaskCanvas() {
  return (
    <ReactFlowProvider>
      <TaskCanvasInner />
    </ReactFlowProvider>
  )
}

function TaskCanvasInner() {
  const { resolvedTheme } = useTheme()
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const setViewport = useTaskWorkspaceStore((state) => state.setViewport)
  const autoLayout = useTaskWorkspaceStore((state) => state.autoLayout)
  const layoutError = useTaskWorkspaceStore((state) => state.layoutError)
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select')
  const reactFlow = useReactFlow<TaskFlowNode>()

  const { nodes, edges } = useMemo(() => {
    if (!workspace) return { nodes: [] as TaskFlowNode[], edges: [] as Edge[] }
    const visible = new Set(getVisibleTasks(workspace).map((task) => task.id))
    const warnings = new Set(
      getDependencyWarnings(workspace.tasks).flatMap((warning) => warning.prerequisiteIds),
    )
    const taskIds = new Set(workspace.tasks.map((task) => task.id))
    const flowNodes: TaskFlowNode[] = workspace.tasks.map((task) => {
      const dimension = measureTaskNode(task)
      return {
        id: task.id,
        type: 'task',
        position: workspace.positions[task.id] ?? { x: 40, y: 40 },
        width: dimension.width,
        height: dimension.height,
        selected: workspace.selectedTaskId === task.id,
        data: {
          task,
          dimmed: !visible.has(task.id),
          warning: warnings.has(task.id) || task.reviewState.required,
        },
      }
    })
    const edgeIds = new Set<string>()
    const flowEdges: Edge[] = workspace.tasks.flatMap((task) =>
      task.prerequisiteTaskIds.flatMap((prerequisiteId) => {
        const id = `${prerequisiteId}->${task.id}`
        if (!taskIds.has(prerequisiteId) || edgeIds.has(id)) return []
        edgeIds.add(id)
        return [
          {
            id,
            source: prerequisiteId,
            target: task.id,
            type: 'smoothstep',
            style: { stroke: 'var(--canvas-edge)', strokeWidth: 1.5 },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 14,
              height: 14,
              color: 'var(--canvas-edge)',
            },
          },
        ]
      }),
    )
    return { nodes: flowNodes, edges: flowEdges }
  }, [workspace])

  if (!workspace) return null

  const selectedNodeIds = nodes.filter((node) => node.selected).map((node) => node.id)
  const panMode = toolMode === 'pan'

  function zoomToSelection() {
    const selected = reactFlow.getNodes().filter((node) => node.selected)
    if (selected.length > 0) {
      void reactFlow.fitView({ nodes: selected, padding: 0.35, maxZoom: 1.25, duration: 220 })
    }
  }

  return (
    <div className="feature-canvas-surface relative min-h-0 flex-1 overflow-hidden">
      <div className="feature-canvas-dot-grid" aria-hidden="true" />
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={TASK_NODE_TYPES}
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
        className="task-flow"
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => selectTask(node.id)}
        onPaneClick={() => selectTask(null)}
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
            node.selected ? 'var(--accent)' : 'var(--feature-minimap-node-stroke)'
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
          nodeColor={(node) => (node.selected ? 'var(--accent)' : 'var(--feature-minimap-node)')}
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
      {layoutError ? (
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2 rounded-[8px] border border-warning/40 bg-surface-elevated px-2.5 py-2 text-[11px] text-warning-text">
          <AlertTriangle className="size-3.5" aria-hidden="true" />
          <span>{layoutError}</span>
          <button type="button" className="underline" onClick={autoLayout}>
            Retry layout
          </button>
        </div>
      ) : null}
    </div>
  )
}

function TaskNode({ data, selected }: NodeProps<TaskFlowNode>) {
  const { task, dimmed, warning } = data
  return (
    <div
      role="group"
      aria-label={`${task.displayId} — ${task.title}. Priority: ${task.priority ?? 'medium'}. ${task.status}${task.reviewState.required ? '. Needs review' : ''}`}
      className={cn(
        'group w-[224px] rounded-[10px] border bg-surface-elevated px-3 py-2.5 text-foreground transition-opacity',
        selected
          ? 'border-foreground-muted ring-1 ring-foreground-muted/20'
          : 'border-border-strong',
        dimmed && 'opacity-35',
      )}
      data-task-id={task.id}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!size-2 !border !border-canvas-edge !bg-canvas-surface"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] tracking-[0.04em] text-foreground-muted">
          {task.displayId}
        </span>
        <TaskPriorityIndicator priority={task.priority} />
      </div>
      <p className="mt-1.5 line-clamp-2 text-[12px] leading-[17px] font-medium text-foreground">
        {task.title}
      </p>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border-subtle pt-1.5 text-[10px] text-foreground-secondary">
        <span>{task.status}</span>
        {warning ? <span className="text-warning-text">Needs review</span> : null}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!size-2 !border !border-canvas-edge !bg-canvas-surface"
      />
    </div>
  )
}
