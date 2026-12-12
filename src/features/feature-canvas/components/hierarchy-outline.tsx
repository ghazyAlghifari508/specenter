import { ChevronDown, ChevronRight, FolderKanban, Layers } from 'lucide-react'
import { cn } from '@/lib/cn'
import { EmptyState } from '@/components/ui/empty-state'
import type { FeatureHierarchyNode } from '../domain/hierarchy-schema'

export interface HierarchyOutlineProps {
  nodes: readonly FeatureHierarchyNode[]
  collapsedIds: readonly string[]
  selectedNodeIds: readonly string[]
  onSelectNode: (nodeId: string) => void
  onToggleCollapse: (nodeId: string) => void
}

function sortByOrder(left: FeatureHierarchyNode, right: FeatureHierarchyNode): number {
  return left.order - right.order || left.id.localeCompare(right.id)
}

export function HierarchyOutline({
  nodes,
  collapsedIds,
  selectedNodeIds,
  onSelectNode,
  onToggleCollapse,
}: HierarchyOutlineProps) {
  const root = nodes.find((node) => node.kind === 'project')
  const collapsedSet = new Set(collapsedIds)
  const selectedSet = new Set(selectedNodeIds)
  const modules = nodes
    .filter((node) => node.kind === 'module' && (!root || node.parentId === root.id))
    .sort(sortByOrder)

  return (
    <div
      data-testid="hierarchy-outline-view"
      className="h-full w-full overflow-y-auto bg-canvas-bg p-3 pb-24"
    >
      <div className="mx-auto max-w-[680px] space-y-3">
        {root ? (
          <button
            type="button"
            onClick={() => onSelectNode(root.id)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-[10px] border bg-canvas-surface px-3 py-2.5 text-left',
              selectedSet.has(root.id) ? 'border-accent bg-accent-soft/15' : 'border-border',
            )}
          >
            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-accent-soft text-accent">
              <FolderKanban className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-foreground">
                {root.title}
              </span>
              <span className="block text-[11px] text-foreground-secondary">Project root</span>
            </span>
          </button>
        ) : null}

        {modules.length === 0 ? (
          <div className="rounded-[10px] border border-dashed border-border bg-canvas-surface p-6 text-center">
            <EmptyState size="inline" title="No modules have been generated yet." />
          </div>
        ) : (
          modules.map((module) => {
            const features = nodes
              .filter((node) => node.kind === 'feature' && node.parentId === module.id)
              .sort(sortByOrder)
            const moduleCollapsed = collapsedSet.has(module.id)
            return (
              <section
                key={module.id}
                className="overflow-hidden rounded-[10px] border border-border bg-canvas-surface"
              >
                <header
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-2.5',
                    selectedSet.has(module.id) ? 'bg-accent-soft/15' : 'bg-surface-elevated/40',
                  )}
                >
                  {features.length > 0 ? (
                    <button
                      type="button"
                      aria-label={`${moduleCollapsed ? 'Expand' : 'Collapse'} ${module.title}`}
                      aria-expanded={!moduleCollapsed}
                      onClick={() => onToggleCollapse(module.id)}
                      className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover"
                    >
                      {moduleCollapsed ? (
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
                    onClick={() => onSelectNode(module.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-[13px] font-medium text-foreground">
                      {module.title}
                    </span>
                    <span className="block text-[11px] text-foreground-secondary">
                      {features.length} {features.length === 1 ? 'feature' : 'features'}
                    </span>
                  </button>
                </header>

                {!moduleCollapsed && features.length > 0 ? (
                  <div className="divide-y divide-border/70 border-t border-border">
                    {features.map((feature) => {
                      const subfeatures = nodes
                        .filter(
                          (node) => node.kind === 'subfeature' && node.parentId === feature.id,
                        )
                        .sort(sortByOrder)
                      const featureCollapsed = collapsedSet.has(feature.id)
                      return (
                        <div key={feature.id} className="px-3 py-2 pl-6">
                          <div
                            className={cn(
                              'flex items-center gap-1.5 rounded-[7px] px-2 py-1.5',
                              selectedSet.has(feature.id) ? 'bg-accent-soft/20' : '',
                            )}
                          >
                            {subfeatures.length > 0 ? (
                              <button
                                type="button"
                                aria-label={`${featureCollapsed ? 'Expand' : 'Collapse'} ${feature.title}`}
                                aria-expanded={!featureCollapsed}
                                onClick={() => onToggleCollapse(feature.id)}
                                className="inline-flex size-5 shrink-0 items-center justify-center rounded text-foreground-secondary hover:bg-surface-hover"
                              >
                                {featureCollapsed ? (
                                  <ChevronRight className="size-3" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="size-3" aria-hidden="true" />
                                )}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => onSelectNode(feature.id)}
                              className="min-w-0 flex-1 truncate text-left text-[12px] font-medium text-foreground"
                            >
                              {feature.title}
                            </button>
                          </div>
                          {!featureCollapsed && subfeatures.length > 0 ? (
                            <ul className="mt-1 space-y-1 pl-7">
                              {subfeatures.map((subfeature) => (
                                <li key={subfeature.id}>
                                  <button
                                    type="button"
                                    onClick={() => onSelectNode(subfeature.id)}
                                    className={cn(
                                      'w-full truncate rounded-[6px] px-2 py-1 text-left text-[11px] hover:bg-surface-hover',
                                      selectedSet.has(subfeature.id)
                                        ? 'bg-accent-soft/20 text-foreground'
                                        : 'text-foreground-secondary',
                                    )}
                                  >
                                    {subfeature.title}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : null}
              </section>
            )
          })
        )}
      </div>
    </div>
  )
}
