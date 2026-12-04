import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { memo } from 'react'
import { cn } from '@/lib/cn'
import type { FeaturePriority } from '../../domain/hierarchy-schema'

export interface SubfeatureNodeData extends Record<string, unknown> {
  nodeId: string
  title: string
  priority: FeaturePriority | null
  isSelected: boolean
  isSearchMatch: boolean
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
        'group relative flex h-[34px] w-[158px] items-center justify-between gap-1 rounded-[7px] border border-canvas-node-border bg-canvas-node px-2 transition-[box-shadow,background-color] duration-150 hover:border-accent/60',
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

      <p className="min-w-0 flex-1 truncate text-[11px] font-medium leading-[14px] text-foreground">
        {data.title}
      </p>
    </div>
  )
})
