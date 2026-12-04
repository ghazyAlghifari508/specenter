import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { ChevronDown, ChevronRight, Layers, SlidersHorizontal } from 'lucide-react'
import { memo } from 'react'
import { cn } from '@/lib/cn'

export interface ModuleNodeData extends Record<string, unknown> {
  nodeId: string
  title: string
  featureCount: number
  subfeatureCount: number
  isCollapsed: boolean
  isSelected: boolean
  isSearchMatch: boolean
  onToggleCollapse: (nodeId: string) => void
  onOpenActions: (nodeId: string, anchor: { x: number; y: number }) => void
}

export type ModuleFlowNode = Node<ModuleNodeData, 'module'>

export const ModuleCanvasNode = memo(function ModuleCanvasNode({
  data,
}: NodeProps<ModuleFlowNode>) {
  const hasChildren = data.featureCount > 0

  return (
    <div
      data-testid={`canvas-node-${data.nodeId}`}
      data-node-kind="module"
      className={cn(
'group relative flex h-[60px] w-[200px] items-center justify-between gap-1.5 rounded-[10px] border border-canvas-node-border bg-canvas-node px-2.5 transition-[box-shadow,background-color] duration-150 hover:border-accent/60',
data.isSelected ? 'shadow-[0_0_0_1.5px_var(--accent)]' : '',
data.isSearchMatch ? 'border-accent/80' : '',
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-surface-muted text-foreground-secondary">
          <Layers className="size-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium leading-[17px] text-foreground">
            {data.title}
          </p>
          <p className="truncate text-[11px] leading-[15px] text-foreground-secondary">
            {data.featureCount} {data.featureCount === 1 ? 'feature' : 'features'}
            {data.isCollapsed && data.featureCount > 0 ? ' (collapsed)' : ''}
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
            onClick={(e) => {
              e.stopPropagation()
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

        <button
          type="button"
          aria-label={`Actions for ${data.title}`}
          className="nodrag nopan nowheel inline-flex size-6 items-center justify-center rounded-[6px] text-foreground-muted opacity-80 transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent group-hover:opacity-100"
          onClick={(e) => {
            e.stopPropagation()
            const rect = e.currentTarget.getBoundingClientRect()
            data.onOpenActions(data.nodeId, { x: rect.left, y: rect.bottom + 4 })
          }}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
        </button>
      </div>


      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />
    </div>
  )
})
