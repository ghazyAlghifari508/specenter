import {
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Layers,
  Plus,
  SlidersHorizontal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import type { FeatureHierarchyNode } from '../domain/hierarchy-schema'

export interface HierarchyOutlineProps {
  nodes: readonly FeatureHierarchyNode[]
  collapsedIds: readonly string[]
  selectedNodeIds: readonly string[]
  onSelectNode: (nodeId: string) => void
  onToggleCollapse: (nodeId: string) => void
  onAddChild: (node: FeatureHierarchyNode) => void
  onOpenActions: (nodeId: string, anchor: { x: number; y: number }) => void
}

function sortByOrder(a: FeatureHierarchyNode, b: FeatureHierarchyNode): number {
  return a.order - b.order || a.id.localeCompare(b.id)
}

export function HierarchyOutline({
  nodes,
  collapsedIds,
  selectedNodeIds,
  onSelectNode,
  onToggleCollapse,
  onAddChild,
  onOpenActions,
}: HierarchyOutlineProps) {
  const root = nodes.find((n) => n.kind === 'project')
  const collapsedSet = new Set(collapsedIds)
  const selectedSet = new Set(selectedNodeIds)
  const modules = nodes
    .filter((n) => n.kind === 'module' && (!root || n.parentId === root.id))
    .sort(sortByOrder)

  return (
    <div
      data-testid="hierarchy-outline-view"
      className="h-full w-full overflow-y-auto bg-canvas-bg p-3 pb-24"
    >
      <div className="mx-auto max-w-[680px] space-y-3">
        {root ? (
          <div
            className={cn(
              'flex items-center justify-between gap-2 rounded-[10px] border bg-canvas-surface px-3 py-2.5',
              selectedSet.has(root.id) ? 'border-accent bg-accent-soft/15' : 'border-border',
            )}
          >
            <button
              type="button"
              onClick={() => onSelectNode(root.id)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-accent-soft text-accent">
                <FolderKanban className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-foreground">{root.title}</p>
                <p className="text-[11px] text-foreground-secondary">Project root</p>
              </div>
            </button>

            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => onAddChild(root)}
              className="h-7 gap-1 px-2 text-[11px]"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Add module</span>
            </Button>
          </div>
        ) : null}

        {modules.length === 0 ? (
          <div className="rounded-[10px] border border-dashed border-border bg-canvas-surface p-6 text-center text-[13px] text-foreground-secondary">
            No modules yet. Add your first module above.
          </div>
        ) : (
          modules.map((mod) => {
            const features = nodes
              .filter((n) => n.kind === 'feature' && n.parentId === mod.id)
              .sort(sortByOrder)
            const isModCollapsed = collapsedSet.has(mod.id)

            return (
              <div
                key={mod.id}
                className="overflow-hidden rounded-[10px] border border-border bg-canvas-surface"
              >
                <div
                  className={cn(
                    'flex items-center justify-between gap-2 px-3 py-2.5',
                    selectedSet.has(mod.id) ? 'bg-accent-soft/15' : 'bg-surface-elevated/40',
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    {features.length > 0 ? (
                      <button
                        type="button"
                        aria-label={
                          isModCollapsed ? `Expand ${mod.title}` : `Collapse ${mod.title}`
                        }
                        onClick={() => onToggleCollapse(mod.id)}
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover"
                      >
                        {isModCollapsed ? (
                          <ChevronRight className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="size-3.5" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      <span className="inline-flex size-6 shrink-0 items-center justify-center text-foreground-muted">
                        <Layers className="size-3.5" aria-hidden="true" />
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectNode(mod.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {mod.title}
                      </p>
                      <p className="text-[11px] text-foreground-secondary">
                        {features.length} {features.length === 1 ? 'feature' : 'features'}
                      </p>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Add feature under ${mod.title}`}
                      onClick={() => onAddChild(mod)}
                      className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Actions for ${mod.title}`}
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect()
                        onOpenActions(mod.id, { x: rect.left, y: rect.bottom + 4 })
                      }}
                      className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
                    >
                      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {!isModCollapsed && features.length > 0 ? (
                  <div className="divide-y divide-border/70 border-t border-border">
                    {features.map((feat) => {
                      const subfeatures = nodes
                        .filter((n) => n.kind === 'subfeature' && n.parentId === feat.id)
                        .sort(sortByOrder)
                      const isFeatCollapsed = collapsedSet.has(feat.id)

                      return (
                        <div key={feat.id} className="px-3 py-2 pl-6">
                          <div
                            className={cn(
                              'flex items-center justify-between gap-2 rounded-[7px] px-2 py-1.5',
                              selectedSet.has(feat.id) ? 'bg-accent-soft/20' : '',
                            )}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-1.5">
                              {subfeatures.length > 0 ? (
                                <button
                                  type="button"
                                  aria-label={
                                    isFeatCollapsed
                                      ? `Expand ${feat.title}`
                                      : `Collapse ${feat.title}`
                                  }
                                  onClick={() => onToggleCollapse(feat.id)}
                                  className="inline-flex size-5 shrink-0 items-center justify-center rounded text-foreground-secondary hover:bg-surface-hover"
                                >
                                  {isFeatCollapsed ? (
                                    <ChevronRight className="size-3" aria-hidden="true" />
                                  ) : (
                                    <ChevronDown className="size-3" aria-hidden="true" />
                                  )}
                                </button>
                              ) : null}

                              <button
                                type="button"
                                onClick={() => onSelectNode(feat.id)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <p className="truncate text-[12px] font-medium text-foreground">
                                  {feat.title}
                                </p>
                              </button>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Add subfeature under ${feat.title}`}
                                onClick={() => onAddChild(feat)}
                                className="inline-flex size-6 items-center justify-center rounded text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
                              >
                                <Plus className="size-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Actions for ${feat.title}`}
                                onClick={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect()
                                  onOpenActions(feat.id, { x: rect.left, y: rect.bottom + 4 })
                                }}
                                className="inline-flex size-6 items-center justify-center rounded text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
                              >
                                <SlidersHorizontal className="size-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {!isFeatCollapsed && subfeatures.length > 0 ? (
                            <div className="mt-1 space-y-1 pl-6">
                              {subfeatures.map((sub) => (
                                <div
                                  key={sub.id}
                                  className={cn(
                                    'flex items-center justify-between gap-2 rounded-[6px] px-2 py-1 text-[11px]',
                                    selectedSet.has(sub.id)
                                      ? 'bg-accent-soft/20 text-foreground'
                                      : 'text-foreground-secondary hover:bg-surface-hover',
                                  )}
                                >
                                  <button
                                    type="button"
                                    onClick={() => onSelectNode(sub.id)}
                                    className="min-w-0 flex-1 truncate text-left"
                                  >
                                    {sub.title}
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Actions for ${sub.title}`}
                                    onClick={(e) => {
                                      const rect = e.currentTarget.getBoundingClientRect()
                                      onOpenActions(sub.id, { x: rect.left, y: rect.bottom + 4 })
                                    }}
                                    className="inline-flex size-5 items-center justify-center rounded text-foreground-muted hover:text-foreground"
                                  >
                                    <SlidersHorizontal className="size-3" aria-hidden="true" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
