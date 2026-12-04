import { useCallback, useMemo, useRef, useState } from 'react'
import '@xyflow/react/dist/style.css'
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  type Connection,
  type Edge,
} from '@xyflow/react'
import { AlertTriangle, Hand, MousePointer2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import type { TaskImplementationStatus } from '@/schemas/task'
import {
  duplicateTask,
  addDependency,
  removeDependency,
  setTaskStatus,
} from '../domain/task-commands'
import { computePhaseAnchors, measureTaskNode } from '../canvas/dagre-layout'
import {
  getDependencyWarnings,
  getGroupLabel,
  getGroupOptions,
  getVisibleTasks,
} from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskNode, type TaskFlowNode } from './task-node'

export interface TaskCanvasProps {
  onEditTask: (taskId: string) => void
  onEditWithAI: (taskId: string) => void
  onPrerequisites: (taskId: string) => void
  onSplitTask: (taskId: string) => void
  onDeleteTask: (taskId: string) => void
  onAddTask: () => void
}

interface ContextMenuState {
  taskId: string
  left: number
  y: number
}

const STATUSES: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']

export function TaskCanvas({
  onEditTask,
  onEditWithAI,
  onPrerequisites,
  onSplitTask,
  onDeleteTask,
  onAddTask,
}: TaskCanvasProps) {
  const { resolvedTheme } = useTheme()
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const moveTasks = useTaskWorkspaceStore((state) => state.moveTasks)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const setViewport = useTaskWorkspaceStore((state) => state.setViewport)
  const autoLayout = useTaskWorkspaceStore((state) => state.autoLayout)
  const layoutError = useTaskWorkspaceStore((state) => state.layoutError)
  const [menu, setMenu] = useState<ContextMenuState | null>(null)
  const [interactionMode, setInteractionMode] = useState<'select' | 'pan'>('select')
  const containerRef = useRef<HTMLDivElement>(null)

  const openActionsMenu = useCallback(
    (taskId: string, clientX: number, clientY: number) => {
      const bounds = containerRef.current?.getBoundingClientRect()
      setMenu({
        taskId,
        left: Math.max(
          4,
          Math.min(clientX - (bounds?.left ?? 0), (containerRef.current?.clientWidth ?? 600) - 210),
        ),
        y: clientY - (bounds?.top ?? 0),
      })
      selectTask(taskId)
    },
    [selectTask],
  )

  const nodeTypes = useMemo(() => ({ task: TaskNode }), [])

  const { nodes, edges } = useMemo(() => {
    if (!workspace) {
      return { nodes: [] as TaskFlowNode[], edges: [] as Edge[] }
    }
    const visible = new Set(getVisibleTasks(workspace).map((task) => task.id))
    const warnings = new Set(
      getDependencyWarnings(workspace.tasks).flatMap((warning) => warning.prerequisiteIds),
    )
    const dependents = new Map<string, number>()
    for (const task of workspace.tasks) {
      for (const prerequisiteId of task.prerequisiteTaskIds) {
        dependents.set(prerequisiteId, (dependents.get(prerequisiteId) ?? 0) + 1)
      }
    }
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
          prerequisiteCount: task.prerequisiteTaskIds.length,
          dependentCount: dependents.get(task.id) ?? 0,
          selected: workspace.selectedTaskId === task.id,
          onOpenMenu: openActionsMenu,
        },
      }
    })
    const flowEdges: Edge[] = workspace.tasks.flatMap((task) =>
      task.prerequisiteTaskIds.map((prerequisiteId) => ({
        id: `${prerequisiteId}->${task.id}`,
        source: prerequisiteId,
        target: task.id,
        type: 'smoothstep',
        style: { stroke: 'var(--canvas-edge)', strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: 'var(--accent)' },
      })),
    )
    return { nodes: flowNodes, edges: flowEdges }
  }, [workspace, openActionsMenu])

  if (!workspace) {
    return null
  }

  const phaseAnchors = computePhaseAnchors(workspace.tasks, workspace.positions)
  const phases = [
    ...new Set([
      ...phaseAnchors.map((anchor) => anchor.groupId),
      ...getGroupOptions(workspace.tasks),
    ]),
  ]

  function handleConnect(connection: Connection) {
    if (!connection.source || !connection.target) {
      return
    }
    runCommand('Add dependency', (current) =>
      addDependency(current, connection.target!, connection.source!),
    )
  }

  function handleEdgesDelete(deleted: Edge[]) {
    for (const edge of deleted) {
      const [prerequisiteId, taskId] = edge.id.split('->')
      if (prerequisiteId && taskId) {
        runCommand('Remove dependency', (current) =>
          removeDependency(current, taskId, prerequisiteId),
        )
      }
    }
  }

  return (
    <div ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden bg-surface">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        forceColorMode={resolvedTheme}
        onNodeClick={(_, node) => selectTask(node.id)}
        onPaneClick={() => {
          setMenu(null)
          selectTask(null)
        }}
        onNodeDragStop={(_, node) =>
          moveTasks({ ...workspace.positions, [node.id]: node.position })
        }
        onConnect={handleConnect}
        onEdgesDelete={handleEdgesDelete}
        onNodeContextMenu={(event, node) => {
          event.preventDefault()
          openActionsMenu(node.id, event.clientX, event.clientY)
        }}
        onMoveEnd={(_, viewport) =>
          setViewport({ x: viewport.x, y: viewport.y, zoom: viewport.zoom })
        }
        fitView={!workspace.viewportInitialized}
        defaultViewport={workspace.viewportInitialized ? workspace.viewport : undefined}
        fitViewOptions={{ padding: 0.18 }}
        nodesDraggable={interactionMode === 'select'}
        selectionOnDrag={interactionMode === 'select'}
        panOnDrag={interactionMode === 'pan'}
        panOnScroll
        panOnScrollSpeed={0.8}
        zoomOnScroll={false}
        zoomOnPinch
        minZoom={0.3}
        maxZoom={1.8}
        deleteKeyCode={null}
        className="task-flow"
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="var(--canvas-grid)" />
        <Controls showInteractive={false} className="task-flow-controls" />
        <MiniMap
          pannable
          zoomable
          className="task-flow-minimap"
          nodeColor={(node) => (node.selected ? 'var(--accent)' : 'var(--canvas-node-border)')}
        />
      </ReactFlow>

      <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-col gap-1.5">
        <div className="pointer-events-auto flex items-center gap-1 rounded-[8px] border border-border bg-surface-elevated/95 px-2 py-1.5 shadow-sm">
          <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-foreground-muted">
            Phases
          </span>
          {phases.map((phase) => (
            <span
              key={phase}
              className="rounded-full border border-border-subtle px-2 py-0.5 text-[10px] text-foreground-secondary"
            >
              {getGroupLabel(phase)}
            </span>
          ))}
        </div>
        {layoutError ? (
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-[8px] border border-warning/40 bg-warning-subtle px-2 py-1.5 text-[11px] text-warning-text">
            <AlertTriangle className="size-3" aria-hidden="true" />
            {layoutError}
            <button type="button" className="underline" onClick={autoLayout}>
              Retry
            </button>
          </div>
        ) : null}
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-[8px] border border-border bg-surface-elevated/95 p-0.5 shadow-sm">
          <button
            type="button"
            aria-pressed={interactionMode === 'select'}
            aria-label="Select tool"
            onClick={() => setInteractionMode('select')}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-[5px] px-1.5 text-[10px]',
              interactionMode === 'select'
                ? 'bg-accent-subtle text-accent-text'
                : 'text-foreground-secondary hover:bg-surface-hover',
            )}
          >
            <MousePointer2 className="size-3.5" aria-hidden="true" />
            Select
          </button>
          <button
            type="button"
            aria-pressed={interactionMode === 'pan'}
            aria-label="Pan tool"
            onClick={() => setInteractionMode('pan')}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-[5px] px-1.5 text-[10px]',
              interactionMode === 'pan'
                ? 'bg-accent-subtle text-accent-text'
                : 'text-foreground-secondary hover:bg-surface-hover',
            )}
          >
            <Hand className="size-3.5" aria-hidden="true" />
            Pan
          </button>
          <button
            type="button"
            aria-label="Add task"
            onClick={onAddTask}
            className="inline-flex h-7 items-center gap-1 rounded-[5px] px-1.5 text-[10px] text-foreground-secondary hover:bg-surface-hover"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-[6px] border border-border bg-surface-elevated/95 px-2 py-1 font-mono text-[10px] text-foreground-secondary">
        {Math.round(workspace.viewport.zoom * 100)}%
      </div>

      {workspace.tasks.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-[13px] text-foreground-secondary">No tasks yet.</p>
          <Button size="sm" className="pointer-events-auto" onClick={onAddTask}>
            <Plus className="size-3.5" aria-hidden="true" />
            Add first task
          </Button>
        </div>
      ) : null}

      {menu ? (
        <>
          <button
            type="button"
            aria-label="Close task menu"
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => setMenu(null)}
          />
          <div
            role="menu"
            aria-label={`Actions for ${menu.taskId}`}
            className="absolute z-30 w-[196px] rounded-[8px] border border-border bg-surface-elevated p-1.5 shadow-[var(--shadow-composer)]"
            style={{ left: menu.left, top: menu.y }}
          >
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM}
              onClick={() => {
                selectTask(menu.taskId)
                setMenu(null)
              }}
            >
              View task details
            </button>
            <div className="px-2 py-1 text-[10px] uppercase tracking-wide text-foreground-muted">
              Change status
            </div>
            {STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                role="menuitem"
                className={MENU_ITEM}
                onClick={() => {
                  runCommand('Change status', (current) =>
                    setTaskStatus(current, menu.taskId, status),
                  )
                  setMenu(null)
                }}
              >
                {status}
              </button>
            ))}
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM}
              onClick={() => {
                selectTask(menu.taskId)
                setMenu(null)
              }}
            >
              Show in canvas
            </button>
            <div className="my-1 h-px bg-border-subtle" />
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM}
              onClick={() => {
                onEditTask(menu.taskId)
                setMenu(null)
              }}
            >
              Edit task
            </button>
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM}
              onClick={() => {
                onEditWithAI(menu.taskId)
                setMenu(null)
              }}
            >
              Edit with AI
            </button>
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM}
              onClick={() => {
                onPrerequisites(menu.taskId)
                setMenu(null)
              }}
            >
              Add dependency
            </button>
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM}
              onClick={() => {
                runCommand('Duplicate task', (current) => duplicateTask(current, menu.taskId))
                setMenu(null)
              }}
            >
              Duplicate task
            </button>
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM}
              onClick={() => {
                onSplitTask(menu.taskId)
                setMenu(null)
              }}
            >
              Split task
            </button>
            <div className="my-1 h-px bg-border-subtle" />
            <button
              type="button"
              role="menuitem"
              className={cn(MENU_ITEM, 'text-danger-text')}
              onClick={() => {
                onDeleteTask(menu.taskId)
                setMenu(null)
              }}
            >
              Delete task
            </button>
          </div>
        </>
      ) : null}
    </div>
  )
}

const MENU_ITEM =
  'flex h-8 w-full items-center rounded-[6px] px-2 text-left text-[13px] text-foreground hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent'
