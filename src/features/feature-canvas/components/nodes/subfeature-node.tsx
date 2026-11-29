import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { SlidersHorizontal } from 'lucide-react'
import { memo } from 'react'
import { cn } from '@/lib/cn'
import type { FeaturePriority } from '../../domain/hierarchy-schema'

export interface SubfeatureNodeData extends Record<string, unknown> {
  nodeId: string
  title: string
  priority: FeaturePriority | null
  isSelected: boolean
  isSearchMatch: boolean
  dropTargetState: 'valid' | 'invalid' | null
  dropTargetReason?: string
  onOpenActions: (nodeId: string, anchor: { x: number; y: number }) => void
}

export type SubfeatureFlowNode = Node<SubfeatureNodeData, 'subfeature'>

export const SubfeatureCanvasNode = memo(function SubfeatureCanvasNode({
  data,
}: NodeProps<SubfeatureFlowNode>) {
  return (
    <div
      data-testid={`canvas-node-${data.nodeId}`}
      data-node-kind="subfeature"
      className={cn(
        'group relative flex h-[34px] w-[158px] items-center justify-between gap-1 rounded-[7px] border px-2 transition-[border-color,box-shadow,background-color] duration-150',
        data.dropTargetState === 'invalid'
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

      <p className="min-w-0 flex-1 truncate text-[11px] font-medium leading-[14px] text-foreground">
        {data.title}
      </p>

      <button
        type="button"
        aria-label={`Actions for ${data.title}`}
        className="nodrag nopan nowheel inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] text-foreground-muted opacity-80 transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent group-hover:opacity-100"
        onClick={(e) => {
          e.stopPropagation()
          const rect = e.currentTarget.getBoundingClientRect()
          data.onOpenActions(data.nodeId, { x: rect.left, y: rect.bottom + 4 })
        }}
      >
        <SlidersHorizontal className="size-3" aria-hidden="true" />
      </button>

      {data.dropTargetState === 'invalid' && data.dropTargetReason ? (
        <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-danger px-1.5 py-0.5 text-[10px] font-medium text-white shadow">
          {data.dropTargetReason}
        </span>
      ) : null}
    </div>
  )
})
