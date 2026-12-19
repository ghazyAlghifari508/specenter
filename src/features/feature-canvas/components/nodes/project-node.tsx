import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { FolderKanban } from 'lucide-react'
import { memo } from 'react'
import { cn } from '@/lib/cn'

export interface ProjectNodeData extends Record<string, unknown> {
  nodeId: string
  title: string
  moduleCount: number
  featureCount: number
  /** Optional override for derived presentation roots. */
  subtitle?: string
  isSelected: boolean
}

export type ProjectFlowNode = Node<ProjectNodeData, 'project'>

export const ProjectCanvasNode = memo(function ProjectCanvasNode({
  data,
}: NodeProps<ProjectFlowNode>) {
  const subtitle =
    data.subtitle ??
    `${data.moduleCount} ${data.moduleCount === 1 ? 'area' : 'areas'} · ${data.featureCount} ${
      data.featureCount === 1 ? 'capability' : 'capabilities'
    }`

  return (
    <div
      data-testid={`canvas-node-${data.nodeId}`}
      data-node-kind="project"
      className={cn(
        'group relative flex h-[60px] w-[220px] items-center justify-between gap-2 rounded-[10px] border border-canvas-node-border bg-canvas-node px-3 transition-[box-shadow,background-color] duration-150 hover:border-accent/60',
        data.isSelected ? 'shadow-[0_0_0_1.5px_var(--accent)]' : '',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-accent-soft text-accent">
          <FolderKanban className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] leading-[17px] font-medium text-foreground">
            {data.title}
          </p>
          <p className="truncate text-[11px] leading-[15px] text-foreground-secondary">
            {subtitle}
          </p>
        </div>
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
