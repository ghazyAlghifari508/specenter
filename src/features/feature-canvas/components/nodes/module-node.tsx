import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { ChevronDown, ChevronRight, Layers } from 'lucide-react'
import { memo } from 'react'
import { cn } from '@/lib/cn'

export interface ModuleNodeData extends Record<string, unknown> {
  nodeId: string
  title: string
  capabilityCount: number
  /** Derived Task Canvas groups count task groups instead of capabilities. */
  itemKind?: 'capability' | 'task-group'
  /** Task Canvas: branch also collapses derived technical groups. */
  isCollapsible?: boolean
  /** True only while progressive generation is actively awaiting child nodes. */
  isPendingChildren?: boolean
  isCollapsed: boolean
  isSelected: boolean
  onToggleCollapse: (nodeId: string) => void
}

export type ModuleFlowNode = Node<ModuleNodeData, 'module'>

export const ModuleCanvasNode = memo(function ModuleCanvasNode({
  data,
}: NodeProps<ModuleFlowNode>) {
  const hasChildren = data.capabilityCount > 0 || data.isCollapsible === true
  const isTaskGroup = data.itemKind === 'task-group'
  const countLabel = isTaskGroup
    ? `${data.capabilityCount} ${data.capabilityCount === 1 ? 'task group' : 'task groups'}`
    : data.isPendingChildren && data.capabilityCount === 0
      ? 'Pending capabilities'
      : `${data.capabilityCount} ${data.capabilityCount === 1 ? 'capability' : 'capabilities'}`

  return (
    <div
      data-testid={`canvas-node-${data.nodeId}`}
      data-node-kind="module"
      aria-label={`${data.title}, Area, ${countLabel}`}
      className={cn(
        'group relative flex h-[60px] w-[200px] items-center justify-between gap-1.5 rounded-[10px] border border-canvas-node-border bg-canvas-node px-2.5 transition-[box-shadow,background-color] duration-150 hover:border-accent/60',
        data.isSelected ? 'shadow-[0_0_0_1.5px_var(--accent)]' : '',
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-surface-muted text-foreground-secondary">
          <Layers className="size-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] leading-[17px] font-medium text-foreground">
            {data.title}
          </p>
          <p className="truncate text-[11px] leading-[15px] text-foreground-secondary">
            {countLabel}
            {data.isCollapsed && data.capabilityCount > 0 ? ' (collapsed)' : ''}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {hasChildren ? (
          <button
            type="button"
            aria-label={data.isCollapsed ? `Expand ${data.title}` : `Collapse ${data.title}`}
            aria-expanded={!data.isCollapsed}
            className="nodrag nopan nowheel inline-flex size-6 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            onClick={(event) => {
              event.stopPropagation()
              data.onToggleCollapse(data.nodeId)
            }}
          >
            {data.isCollapsed ? (
              <ChevronRight className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />
    </div>
  )
})
