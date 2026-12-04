import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FeatureHierarchyNode } from '../../domain/hierarchy-schema'

export interface MultiSelectInspectorProps {
  selectedNodes: FeatureHierarchyNode[]
  onDone: () => void
  onBulkCollapseToggle: (collapse: boolean) => void
}

export function MultiSelectInspector({
  selectedNodes,
  onDone,
  onBulkCollapseToggle,
}: MultiSelectInspectorProps) {
  const hasCollapsible = selectedNodes.some(
    (node) => node.kind === 'module' || node.kind === 'feature',
  )

  return (
    <div className="nodrag nopan nowheel flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <h2 className="text-[14px] font-medium text-foreground">
          {selectedNodes.length} nodes selected
        </h2>
        <button
          type="button"
          aria-label="Clear multi-selection"
          onClick={onDone}
          className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="rounded-[9px] border border-border bg-surface-muted/50 p-3">
          <p className="text-[12px] font-medium text-foreground">Selected items</p>
          <p className="mt-1.5 text-[12px] leading-[18px] text-foreground-secondary">
            {selectedNodes.map((node) => node.title).join(', ')}
          </p>
        </div>
        {hasCollapsible ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={() => onBulkCollapseToggle(true)}
            >
              Collapse branches
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={() => onBulkCollapseToggle(false)}
            >
              Expand branches
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center justify-end border-t border-border bg-surface px-4 py-3">
        <Button type="button" variant="secondary" size="sm" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  )
}
