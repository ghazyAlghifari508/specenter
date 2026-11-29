import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { memo } from 'react'
import { cn } from '@/lib/cn'
import type { FeaturePriority } from '../../domain/hierarchy-schema'

export interface FeatureNodeData extends Record<string, unknown> {
  nodeId: string
  title: string
  priority: FeaturePriority | null
  subfeatureCount: number
  isCollapsed: boolean
  isSelected: boolean
  isSearchMatch: boolean
  dropTargetState: 'valid' | 'invalid' | null
  dropTargetReason?: string
  onToggleCollapse: (nodeId: string) => void
  onOpenActions: (nodeId: string, anchor: { x: number; y: number }) => void
}

export type FeatureFlowNode = Node<FeatureNodeData, 'feature'>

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

export const FeatureCanvasNode = memo(function FeatureCanvasNode({
  data,
}: NodeProps<FeatureFlowNode>) {
  const priorityLabel = getPriorityShortLabel(data.priority)
  const hasSubfeatures = data.subfeatureCount > 0

  return (
    <div
      data-testid={`canvas-node-${data.nodeId}`}
      data-node-kind="feature"
      className={cn(
        'group relative flex h-[56px] w-[176px] flex-col justify-center rounded-[9px] border px-2.5 py-1.5 transition-[border-color,box-shadow,background-color] duration-150',
        data.dropTargetState === 'valid'
          ? 'border-2 border-dashed border-accent bg-accent-soft/30 shadow-[0_0_0_2px_rgba(0,184,237,0.18)]'
          : data.dropTargetState === 'invalid'
            ? 'border-2 border-dashed border-danger bg-danger-soft/20'
            : data.isSelected
              ? 'border-2 border-accent bg-accent-soft/20 shadow-[0_0_0_2px_rgba(0,184,237,0.18)]'
              : data.isSearchMatch
                ? 'border-accent/80 bg-canvas-node'
                : 'border-canvas-node-border bg-canvas-node hover:border-accent/60',
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />

      <div className="flex items-center justify-between gap-1">
        <p className="min-w-0 flex-1 truncate text-[12px] font-medium leading-[16px] text-foreground">
          {data.title}
        </p>

        <div className="flex shrink-0 items-center gap-0.5">
          {hasSubfeatures ? (
            <button
              type="button"
              aria-label={data.isCollapsed ? `Expand ${data.title}` : `Collapse ${data.title}`}
              aria-expanded={!data.isCollapsed}
              className="nodrag nopan nowheel inline-flex size-5 items-center justify-center rounded-[5px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              onClick={(e) => {
                e.stopPropagation()
                data.onToggleCollapse(data.nodeId)
              }}
            >
              {data.isCollapsed ? (
                <ChevronRight className="size-3" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-3" aria-hidden="true" />
              )}
            </button>
          ) : null}

          <button
            type="button"
            aria-label={`Actions for ${data.title}`}
            className="nodrag nopan nowheel inline-flex size-5 items-center justify-center rounded-[5px] text-foreground-muted opacity-80 transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent group-hover:opacity-100"
            onClick={(e) => {
              e.stopPropagation()
              const rect = e.currentTarget.getBoundingClientRect()
              data.onOpenActions(data.nodeId, { x: rect.left, y: rect.bottom + 4 })
            }}
          >
            <SlidersHorizontal className="size-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-1 flex items-center justify-between gap-1.5 text-[10px] leading-[13px]">
        {priorityLabel ? (
          <span
            className={cn(
              'rounded px-1.5 py-0.5 font-medium',
              data.priority === 'must-have'
                ? 'bg-accent-soft text-accent'
                : data.priority === 'should-have'
                  ? 'bg-surface-muted text-foreground-secondary'
                  : 'bg-surface-hover text-foreground-muted',
            )}
          >
            {priorityLabel}
          </span>
        ) : (
          <span className="text-foreground-muted">Feature</span>
        )}
        {hasSubfeatures ? (
          <span className="truncate text-foreground-muted">
            {data.subfeatureCount} sub
            {data.isCollapsed ? ' collapsed' : ''}
          </span>
        ) : null}
      </div>

      {data.dropTargetState === 'invalid' && data.dropTargetReason ? (
        <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-danger px-1.5 py-0.5 text-[10px] font-medium text-white shadow">
          {data.dropTargetReason}
        </span>
      ) : null}

      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />
    </div>
  )
})
