import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { FolderKanban } from 'lucide-react'
import { memo } from 'react'
import { cn } from '@/lib/cn'

export interface ProjectNodeData extends Record<string, unknown> {
  nodeId: string
  title: string
  moduleCount: number
  featureCount: number
  isSelected: boolean
  isSearchMatch: boolean
}

export type ProjectFlowNode = Node<ProjectNodeData, 'project'>

export const ProjectCanvasNode = memo(function ProjectCanvasNode({
  data,
}: NodeProps<ProjectFlowNode>) {
  return (
    <div
      data-testid={`canvas-node-${data.nodeId}`}
      data-node-kind="project"
      className={cn(
        'group relative flex h-[60px] w-[220px] items-center justify-between gap-2 rounded-[10px] border border-canvas-node-border bg-canvas-node px-3 transition-[box-shadow,background-color] duration-150 hover:border-accent/60',
        data.isSelected ? 'shadow-[0_0_0_1.5px_var(--accent)]' : '',
        data.isSearchMatch ? 'border-accent/80' : '',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-accent-soft text-accent">
          <FolderKanban className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium leading-[17px] text-foreground">
            {data.title}
          </p>
          <p className="truncate text-[11px] leading-[15px] text-foreground-secondary">
            {data.moduleCount} modules - {data.featureCount} features
          </p>
        </div>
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
