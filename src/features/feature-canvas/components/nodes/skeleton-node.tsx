import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { memo } from 'react'
import { cn } from '@/lib/cn'
import type { FeatureNodeKind } from '../../domain/hierarchy-schema'

export interface SkeletonNodeData extends Record<string, unknown> {
  kind: FeatureNodeKind
  width: number
  height: number
}

export type SkeletonFlowNode = Node<SkeletonNodeData, 'skeleton'>

const RADIUS_BY_KIND: Record<FeatureNodeKind, string> = {
  project: 'rounded-[10px]',
  module: 'rounded-[10px]',
  feature: 'rounded-[9px]',
  subfeature: 'rounded-[7px]',
}

/**
 * Presentation-only silhouette. Mirrors the canonical node dimensions and
 * corner geometry so the placeholder composition and the accepted hierarchy
 * occupy the same visual structure. Never carries artifact data.
 */
export const SkeletonCanvasNode = memo(function SkeletonCanvasNode({
  data,
}: NodeProps<SkeletonFlowNode>) {
  return (
    <div
      aria-hidden="true"
      data-skeleton-kind={data.kind}
      style={{ width: data.width, height: data.height }}
      className={cn(
        'scope-skeleton-node relative flex flex-col justify-center gap-1.5 border border-canvas-node-border/70 bg-canvas-node/70 px-2.5 py-2',
        RADIUS_BY_KIND[data.kind],
      )}
    >
      {data.kind !== 'subfeature' ? (
        <Handle
          type="target"
          position={Position.Left}
          isConnectable={false}
          className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
        />
      ) : null}
      <span className="scope-skeleton-bar h-2.5 w-[62%] rounded-full" />
      {data.kind === 'project' || data.kind === 'module' ? (
        <span className="scope-skeleton-bar h-2 w-[42%] rounded-full" />
      ) : null}
      {data.kind === 'feature' ? (
        <span className="flex flex-col gap-1">
          <span className="scope-skeleton-bar h-1.5 w-[54%] rounded-full" />
          <span className="scope-skeleton-bar h-1.5 w-[46%] rounded-full" />
        </span>
      ) : null}
      {data.kind !== 'subfeature' ? (
        <Handle
          type="source"
          position={Position.Right}
          isConnectable={false}
          className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
        />
      ) : null}
    </div>
  )
})
