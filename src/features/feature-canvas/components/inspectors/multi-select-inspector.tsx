import { Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FeatureHierarchyNode } from '../../domain/hierarchy-schema'

export interface MultiSelectInspectorProps {
  selectedNodes: FeatureHierarchyNode[]
  onDone: () => void
  onBulkMove: (kind: 'feature' | 'subfeature') => void
  onBulkCollapseToggle: (collapse: boolean) => void
  onRequestDeleteSelected: () => void
}

export function MultiSelectInspector({
  selectedNodes,
  onDone,
  onBulkMove,
  onBulkCollapseToggle,
  onRequestDeleteSelected,
}: MultiSelectInspectorProps) {
  const includesRoot = selectedNodes.some((node) => node.kind === 'project')
  const allFeatures = selectedNodes.length > 0 && selectedNodes.every((n) => n.kind === 'feature')
  const allSubfeatures =
    selectedNodes.length > 0 && selectedNodes.every((n) => n.kind === 'subfeature')
  const hasCollapsible = selectedNodes.some((n) => n.kind === 'module' || n.kind === 'feature')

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

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="rounded-[9px] border border-border bg-surface-muted/50 p-3">
          <p className="text-[12px] font-medium text-foreground">Selected items</p>
          <p className="mt-1.5 text-[12px] leading-[18px] text-foreground-secondary">
            {selectedNodes.map((n) => n.title).join(', ')}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {allFeatures ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onBulkMove('feature')}
            >
              Move to module
            </Button>
          ) : null}

          {allSubfeatures ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onBulkMove('subfeature')}
            >
              Move to feature
            </Button>
          ) : null}

          {hasCollapsible ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => onBulkCollapseToggle(true)}
              >
                Collapse branch
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => onBulkCollapseToggle(false)}
              >
                Expand branch
              </Button>
            </div>
          ) : null}

          {includesRoot ? (
            <p className="text-[12px] text-foreground-secondary">
              Project root cannot be deleted or moved in bulk selection.
            </p>
          ) : (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={onRequestDeleteSelected}
              className="gap-1.5"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span>Delete selected ({selectedNodes.length})</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-end border-t border-border bg-surface px-4 py-3">
        <Button type="button" variant="primary" size="sm" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  )
}
