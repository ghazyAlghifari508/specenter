import { ChevronDown, ChevronRight, FolderKanban, Layers } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getHierarchyKindLabel, type FeatureHierarchyNode } from '../../domain/hierarchy-schema'
import { computeHierarchyCounts, getFeaturePriorityLabel } from '../../domain/hierarchy-selectors'

export interface NodeInspectorProps {
  node: FeatureHierarchyNode
  allNodes: readonly FeatureHierarchyNode[]
  collapsed: boolean
  onClose: () => void
  onSelectNode: (nodeId: string) => void
  onToggleCollapse: (nodeId: string) => void
}

/**
 * Read-only Scope details. The Features Map is a review surface after
 * generation; scope changes flow through the Workspace Assistant.
 */
export function NodeInspector({
  node,
  allNodes,
  collapsed,
  onClose,
  onSelectNode,
  onToggleCollapse,
}: NodeInspectorProps) {
  const parent = node.parentId ? allNodes.find((item) => item.id === node.parentId) : null
  const children = allNodes
    .filter((item) => item.parentId === node.id)
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
  const counts = computeHierarchyCounts(allNodes)
  const isCollapsible = (node.kind === 'module' || node.kind === 'feature') && children.length > 0
  const kindLabel = getHierarchyKindLabel(node.kind)
  const childNoun =
    node.kind === 'project'
      ? children.length === 1
        ? 'area'
        : 'areas'
      : node.kind === 'module'
        ? children.length === 1
          ? 'capability'
          : 'capabilities'
        : children.length === 1
          ? 'behavior'
          : 'behaviors'

  return (
    <div className="nodrag nopan nowheel flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <h2 className="text-[14px] font-medium text-foreground">{kindLabel} details</h2>
        <button
          type="button"
          aria-label="Close inspector"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <section>
          <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            {kindLabel}
          </p>
          <h3 className="mt-1 text-[15px] font-semibold text-foreground">{node.title}</h3>
          <p className="mt-2 whitespace-pre-wrap text-[12px] leading-[19px] text-foreground-secondary">
            {node.description || 'No description provided.'}
          </p>
        </section>

        {node.kind === 'feature' || node.kind === 'subfeature' ? (
          <section className="rounded-[9px] border border-border bg-surface-muted/50 p-3">
            <p className="text-[11px] font-medium text-foreground-muted">Priority</p>
            <p className="mt-1 text-[12px] text-foreground-secondary">
              {getFeaturePriorityLabel(node.priority)}
            </p>
          </section>
        ) : null}

        {node.kind === 'project' ? (
          <section className="rounded-[9px] border border-border bg-surface-muted/50 p-3">
            <div className="flex items-center gap-2 text-[12px] font-medium text-foreground">
              <FolderKanban className="size-3.5 text-accent" aria-hidden="true" />
              Project hierarchy
            </div>
            <p className="mt-1 text-[12px] text-foreground-secondary">
              {counts.moduleCount} {counts.moduleCount === 1 ? 'area' : 'areas'} ·{' '}
              {counts.featureCount} {counts.featureCount === 1 ? 'capability' : 'capabilities'} ·{' '}
              {counts.subfeatureCount} {counts.subfeatureCount === 1 ? 'behavior' : 'behaviors'}
            </p>
          </section>
        ) : null}

        {parent ? (
          <section>
            <h4 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
              Parent
            </h4>
            <button
              type="button"
              onClick={() => onSelectNode(parent.id)}
              className="flex w-full items-center gap-2 rounded-[8px] border border-border bg-surface-muted/50 p-2.5 text-left hover:border-accent/50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Layers className="size-3.5 text-foreground-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-[12px] text-foreground-secondary">
                {parent.title}
              </span>
              <span className="text-[10px] text-foreground-muted">
                {getHierarchyKindLabel(parent.kind)}
              </span>
            </button>
          </section>
        ) : null}

        {isCollapsible ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full justify-start gap-1.5"
            onClick={() => onToggleCollapse(node.id)}
          >
            {collapsed ? (
              <ChevronRight className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            )}
            {collapsed ? 'Expand branch' : 'Collapse branch'}
          </Button>
        ) : null}

        {children.length > 0 ? (
          <section>
            <h4 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
              {children.length} {childNoun}
            </h4>
            <ul className="space-y-1">
              {children.map((child) => (
                <li key={child.id}>
                  <button
                    type="button"
                    onClick={() => onSelectNode(child.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-[7px] px-2 py-1.5 text-left text-[12px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span className="min-w-0 truncate">{child.title}</span>
                    <span className="shrink-0 text-[10px] text-foreground-muted">
                      {getHierarchyKindLabel(child.kind)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center justify-end border-t border-border bg-surface px-4 py-3">
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  )
}
