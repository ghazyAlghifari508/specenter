import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { memo } from 'react'
import { cn } from '@/lib/cn'
import {
  measureCapabilityNodeDimensions,
  type FeaturePriority,
} from '../../domain/hierarchy-schema'

export interface CapabilityBehaviorItem {
  id: string
  title: string
  priority: FeaturePriority | null
}

export interface FeatureNodeData extends Record<string, unknown> {
  nodeId: string
  title: string
  priority: FeaturePriority | null
  /** Task Canvas: branch also collapses its tasks group, even without behaviors. */
  isCollapsible?: boolean
  /** Visible behavior preview rows rendered inside the capability node. */
  behaviors: CapabilityBehaviorItem[]
  behaviorCount: number
  hasMoreBehaviors: boolean
  /** Label for non-capability derived grouping nodes in the Build Map. */
  roleLabel?: string
  /** True only while progressive generation is actively awaiting behaviors. */
  isPendingChildren?: boolean
  isCollapsed: boolean
  isSelected: boolean
  selectedBehaviorId?: string | null
  onToggleCollapse: (nodeId: string) => void
  onSelectBehavior?: (behaviorId: string) => void
  onViewAllBehaviors?: (nodeId: string) => void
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
  const isCapability = (data.roleLabel ?? 'Capability') === 'Capability'
  const showBehaviors = !data.isCollapsed && data.behaviors.length > 0
  const showPendingBehavior = Boolean(
    data.isPendingChildren && !data.isCollapsed && data.behaviorCount === 0,
  )
  const dimensions = measureCapabilityNodeDimensions(
    showBehaviors ? data.behaviorCount : showPendingBehavior ? 1 : 0,
    !(showBehaviors || showPendingBehavior),
  )
  const behaviorSummary =
    data.behaviorCount === 1 ? '1 behavior' : `${data.behaviorCount} behaviors`
  const roleLabel = data.roleLabel ?? 'Capability'
  const metaLabel =
    isCapability && data.behaviorCount > 0 ? `${roleLabel} · ${behaviorSummary}` : roleLabel

  return (
    <div
      data-testid={`canvas-node-${data.nodeId}`}
      data-node-kind="feature"
      aria-label={`${data.title}, ${roleLabel}${
        data.behaviorCount > 0 ? `, ${behaviorSummary}` : ''
      }`}
      style={{ width: dimensions.width, height: dimensions.height }}
      className={cn(
        'group relative flex flex-col rounded-[9px] border border-canvas-node-border bg-canvas-node px-2.5 py-2 transition-[box-shadow,background-color] duration-150 hover:border-accent/60',
        data.isSelected ? 'shadow-[0_0_0_1.5px_var(--accent)]' : '',
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />

      <div className="flex h-[18px] shrink-0 items-center justify-between gap-1">
        <p className="min-w-0 flex-1 truncate text-[12px] leading-[18px] font-medium text-foreground">
          {data.title}
        </p>

        <div className="flex shrink-0 items-center gap-1">
          {priorityLabel ? (
            <span className="text-[10px] leading-[14px] font-medium text-foreground-secondary">
              {priorityLabel}
            </span>
          ) : null}
          {data.behaviorCount > 0 || data.isCollapsible ? (
            <button
              type="button"
              aria-label={data.isCollapsed ? `Expand ${data.title}` : `Collapse ${data.title}`}
              aria-expanded={!data.isCollapsed}
              className="nodrag nopan nowheel inline-flex size-5 items-center justify-center rounded-[5px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              onClick={(event) => {
                event.stopPropagation()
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
        </div>
      </div>

      <div className="mt-1 flex h-[14px] shrink-0 items-center justify-between gap-1.5 text-[10px] leading-[14px] text-foreground-muted">
        <span className="min-w-0 truncate">{metaLabel}</span>
        {data.isCollapsed && data.behaviorCount > 0 ? (
          <span className="shrink-0">collapsed</span>
        ) : null}
      </div>

      {showBehaviors ? (
        <div className="mt-[6px] flex shrink-0 flex-col">
          {data.behaviors.map((behavior) => {
            const behaviorPriority = getPriorityShortLabel(behavior.priority)
            const isSelected = data.selectedBehaviorId === behavior.id
            return (
              <button
                key={behavior.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${behavior.title}${behaviorPriority ? ` (${behaviorPriority})` : ''}`}
                className={cn(
                  'nodrag nopan nowheel flex h-[20px] w-full min-w-0 items-center gap-1.5 rounded-[5px] px-1 text-left transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent',
                  isSelected ? 'bg-surface-hover' : '',
                )}
                onClick={(event) => {
                  event.stopPropagation()
                  data.onSelectBehavior?.(behavior.id)
                }}
              >
                <span className="min-w-0 flex-1 truncate text-[11px] leading-[15px] text-foreground">
                  {behavior.title}
                </span>
                {behaviorPriority ? (
                  <span className="shrink-0 text-[10px] leading-[14px] text-foreground-muted">
                    {behaviorPriority}
                  </span>
                ) : null}
              </button>
            )
          })}

          {data.hasMoreBehaviors ? (
            <button
              type="button"
              aria-label={`View all ${data.behaviorCount} behaviors of ${data.title}`}
              className="nodrag nopan nowheel mt-1 flex h-[18px] w-full items-center justify-end gap-0.5 border-t border-border-subtle pt-1 text-[10px] leading-[14px] font-medium text-accent-text transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              onClick={(event) => {
                event.stopPropagation()
                data.onViewAllBehaviors?.(data.nodeId)
              }}
            >
              View all {data.behaviorCount}
              <ChevronRight className="size-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : showPendingBehavior ? (
        <div
          data-testid={`pending-behaviors-${data.nodeId}`}
          className="mt-[6px] flex h-[20px] shrink-0 items-center px-1 text-[11px] leading-[15px] text-foreground-muted"
        >
          Pending behaviors
        </div>
      ) : null}

      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />
    </div>
  )
})
