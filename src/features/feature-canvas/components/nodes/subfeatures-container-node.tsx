import { Handle, type Node, type NodeProps, Position } from '@xyflow/react'
import { ChevronRight, Layers } from 'lucide-react'
import { memo } from 'react'
import type { FeaturePriority } from '@/features/feature-canvas/domain/hierarchy-schema'
import { cn } from '@/lib/cn'
import type { SubfeaturePreviewItem } from '@/features/tasks/canvas/task-hierarchy-graph'

export interface SubfeaturesContainerNodeData extends Record<string, unknown> {
  containerId: string
  featureId: string
  featureTitle: string
  previewSubfeatures: SubfeaturePreviewItem[]
  totalCount: number
  hasMore: boolean
  isSelected: boolean
  selectedSubfeatureId: string | null
  onInspectSubfeature: (subfeatureId: string) => void
  onViewAllSubfeatures: (containerId: string) => void
}

export type SubfeaturesContainerFlowNode = Node<
  SubfeaturesContainerNodeData,
  'subfeatures-container'
>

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

/**
 * Compact grouped preview of one feature's confirmed subfeatures. Mirrors
 * the Tasks Container metrics (`measureSubfeaturesContainer`): at most
 * three rows, then View all. Selecting a row preserves the existing
 * subfeature inspection entry point in the Task Canvas.
 */
export const SubfeaturesContainerNode = memo(function SubfeaturesContainerNode({
  data,
}: NodeProps<SubfeaturesContainerFlowNode>) {
  return (
    <div
      data-testid={`subfeatures-container-${data.featureId}`}
      data-node-kind="subfeatures-container"
      aria-label={`Subfeatures of ${data.featureTitle}: ${data.totalCount} confirmed subfeatures`}
      className={cn(
        'group relative flex h-full w-full flex-col rounded-[9px] border border-canvas-node-border bg-canvas-node px-2.5 py-2 transition-[box-shadow,background-color] duration-150 hover:border-accent/60',
        data.isSelected ? 'shadow-[0_0_0_1.5px_var(--accent)]' : '',
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-canvas-edge opacity-0"
      />

      <div className="flex h-[14px] items-center justify-between gap-1.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <Layers className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span className="text-[10px] font-semibold tracking-[0.08em] text-foreground-secondary uppercase">
            Subfeatures
          </span>
        </span>
        <span className="shrink-0 text-[10px] leading-[14px] font-medium text-foreground-secondary tabular-nums">
          {data.totalCount}
        </span>
      </div>

      <div className="mt-[6px] flex flex-col">
        {data.previewSubfeatures.map((subfeature) => {
          const priorityLabel = getPriorityShortLabel(subfeature.priority)
          const isSelected = data.selectedSubfeatureId === subfeature.id
          return (
            <button
              key={subfeature.id}
              type="button"
              aria-pressed={isSelected}
              aria-label={`${subfeature.title}${priorityLabel ? ` (${priorityLabel})` : ''}`}
              className={cn(
                'nodrag nopan nowheel flex h-[18px] w-full min-w-0 items-center gap-1.5 rounded-[5px] text-left transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent',
                isSelected ? 'bg-surface-hover' : '',
              )}
              onClick={(event) => {
                event.stopPropagation()
                data.onInspectSubfeature(subfeature.id)
              }}
            >
              <span className="min-w-0 flex-1 truncate text-[11px] leading-[14px] text-foreground">
                {subfeature.title}
              </span>
              {priorityLabel ? (
                <span className="shrink-0 text-[10px] leading-[14px] text-foreground-muted">
                  {priorityLabel}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {data.hasMore ? (
        <div className="mt-[6px] border-t border-border-subtle pt-[6px]">
          <button
            type="button"
            aria-label={`View all ${data.totalCount} subfeatures of ${data.featureTitle}`}
            className="nodrag nopan nowheel flex h-[14px] w-full items-center justify-end gap-0.5 text-[10px] leading-[14px] font-medium text-accent-text transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            onClick={(event) => {
              event.stopPropagation()
              data.onViewAllSubfeatures(data.containerId)
            }}
          >
            View all ({data.totalCount})
            <ChevronRight className="size-3" aria-hidden="true" />
          </button>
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
