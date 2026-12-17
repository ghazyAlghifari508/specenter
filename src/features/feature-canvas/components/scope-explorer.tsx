import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Ban,
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconButton } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import type {
  FeatureHierarchyNode,
  FeaturePriority,
  ScopeExclusion,
} from '../domain/hierarchy-schema'
import {
  getOrderedChildren,
  getOrderedModules,
  getOwningModuleId,
  getFeaturePriorityLabel,
  computeScopeSummary,
} from '../domain/hierarchy-selectors'
import { cn } from '@/lib/cn'

export interface ScopeFocusRequest {
  nodeId?: string
  exclusionId?: string
  nonce: number
}

export interface ScopeExplorerProps {
  nodes: readonly FeatureHierarchyNode[]
  exclusions: readonly ScopeExclusion[]
  editable: boolean
  selectedNodeId: string | null
  focusRequest: ScopeFocusRequest | null
  onSelectNode: (nodeId: string) => void
  onAddModule: () => void
  onAddFeature: (moduleId: string) => void
  onAddSubfeature: (featureId: string) => void
  onEditNode: (nodeId: string) => void
  onChangePriority: (nodeId: string, priority: FeaturePriority | null) => void
  onMoveNode: (nodeId: string, direction: 'up' | 'down') => void
  onExcludeNode: (nodeId: string) => void
  onDeleteNode: (nodeId: string) => void
  onAddExclusion: () => void
  onEditExclusion: (exclusionId: string) => void
  onRemoveExclusion: (exclusionId: string) => void
  onRestoreExclusion: (exclusionId: string) => void
  onIncludeExclusion: (exclusionId: string) => void
}

const BOUNDARIES_VALUE = '__boundaries__'

function firstFeatureId(nodes: readonly FeatureHierarchyNode[], moduleId: string): string | null {
  return getOrderedChildren(nodes, moduleId).find((n) => n.kind === 'feature')?.id ?? null
}

/**
 * Scope Explorer (R39.3): the default, structured Scope view. Module
 * navigation on the left, the selected module's included features with
 * expandable subfeatures in the main pane, and explicit product boundaries.
 * Expansion/module selection here is presentation-only state.
 */
export function ScopeExplorer({
  nodes,
  exclusions,
  editable,
  selectedNodeId,
  focusRequest,
  onSelectNode,
  onAddModule,
  onAddFeature,
  onAddSubfeature,
  onEditNode,
  onChangePriority,
  onMoveNode,
  onExcludeNode,
  onDeleteNode,
  onAddExclusion,
  onEditExclusion,
  onRemoveExclusion,
  onRestoreExclusion,
  onIncludeExclusion,
}: ScopeExplorerProps) {
  const modules = useMemo(() => getOrderedModules(nodes), [nodes])
  const summary = useMemo(() => computeScopeSummary(nodes, exclusions), [nodes, exclusions])

  const [boundariesView, setBoundariesView] = useState(false)
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(
    () => modules[0]?.id ?? null,
  )
  const [expandedFeatureIds, setExpandedFeatureIds] = useState<Set<string>>(() => {
    const first = modules[0]
    const firstFeature = first ? firstFeatureId(nodes, first.id) : null
    return new Set(firstFeature ? [firstFeature] : [])
  })

  const activeModuleId =
    selectedModuleId && modules.some((m) => m.id === selectedModuleId)
      ? selectedModuleId
      : (modules[0]?.id ?? null)
  const activeModule = modules.find((m) => m.id === activeModuleId) ?? null

  useEffect(() => {
    if (!focusRequest) return
    if (focusRequest.exclusionId) {
      setBoundariesView(true)
      return
    }
    if (!focusRequest.nodeId) return
    const targetId = focusRequest.nodeId
    setBoundariesView(false)
    const owningModuleId = getOwningModuleId(nodes, targetId)
    if (owningModuleId) {
      setSelectedModuleId(owningModuleId)
    }
    setExpandedFeatureIds((prev) => {
      const next = new Set(prev)
      const byId = new Map(nodes.map((n) => [n.id, n]))
      let cursor = byId.get(targetId)
      while (cursor && cursor.parentId) {
        const parent = byId.get(cursor.parentId)
        if (parent?.kind === 'feature') next.add(parent.id)
        cursor = parent
      }
      const target = byId.get(targetId)
      if (target?.kind === 'feature' && getOrderedChildren(nodes, target.id).length > 0) {
        next.add(target.id)
      }
      return next
    })
    const timer = window.setTimeout(() => {
      document
        .querySelector(`[data-scope-node-id="${CSS.escape(targetId)}"]`)
        ?.scrollIntoView?.({ block: 'nearest' })
    }, 60)
    return () => window.clearTimeout(timer)
    // focusRequest identity (nonce) drives re-runs; nodes only read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest])

  function selectModule(moduleId: string) {
    setBoundariesView(false)
    setSelectedModuleId(moduleId)
    const first = firstFeatureId(nodes, moduleId)
    setExpandedFeatureIds(new Set(first ? [first] : []))
  }

  function toggleFeature(featureId: string) {
    setExpandedFeatureIds((prev) => {
      const next = new Set(prev)
      if (next.has(featureId)) next.delete(featureId)
      else next.add(featureId)
      return next
    })
  }

  const features = activeModule ? getOrderedChildren(nodes, activeModule.id) : []

  return (
    <div className="flex min-h-0 flex-1 pt-12" data-testid="scope-explorer">
      <aside
        className="hidden w-[264px] shrink-0 flex-col border-r border-border md:flex"
        aria-label="Product scope modules"
      >
        <div className="px-4 pt-2 pb-1">
          <h2 className="text-[13px] font-semibold text-foreground">Product scope</h2>
          <p className="mt-1 text-xs leading-[1.5] text-foreground-secondary">
            {summary.moduleCount} modules · {summary.featureCount} features ·{' '}
            {summary.subfeatureCount} subfeatures
          </p>
        </div>
        <nav className="mt-2 min-h-0 flex-1 overflow-y-auto px-2.5 pb-3" aria-label="Modules">
          {modules.map((module) => {
            const count = getOrderedChildren(nodes, module.id).filter(
              (n) => n.kind === 'feature',
            ).length
            const selected = !boundariesView && module.id === activeModuleId
            return (
              <button
                key={module.id}
                type="button"
                aria-current={selected ? 'true' : undefined}
                onClick={() => selectModule(module.id)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-left text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
                  selected
                    ? 'bg-accent-subtle font-medium text-foreground'
                    : 'text-foreground-secondary hover:bg-surface-secondary hover:text-foreground',
                )}
              >
                <span className="truncate">{module.title}</span>
                <span className="text-xs text-foreground-secondary">{count}</span>
              </button>
            )
          })}
        </nav>
        <div className="border-t border-border px-3.5 py-3">
          <p className="text-[11px] font-medium tracking-wide text-foreground-secondary uppercase">
            Product boundaries
          </p>
          <button
            type="button"
            aria-current={boundariesView ? 'true' : undefined}
            onClick={() => setBoundariesView(true)}
            className={cn(
              'mt-1.5 flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-left text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
              boundariesView
                ? 'bg-accent-subtle font-medium text-foreground'
                : 'text-foreground-secondary hover:bg-surface-secondary hover:text-foreground',
            )}
          >
            <span>Out of scope</span>
            <span className="text-xs text-foreground-secondary">{exclusions.length}</span>
          </button>
          {editable && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-1 w-full justify-start"
              onClick={onAddModule}
            >
              <Plus className="h-4 w-4" aria-hidden />
              Add module
            </Button>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="border-b border-border px-4 py-3 md:hidden">
          <Select
            aria-label="Select module"
            options={[
              ...modules.map((module) => ({ value: module.id, label: module.title })),
              { value: BOUNDARIES_VALUE, label: `Out of scope (${exclusions.length})` },
            ]}
            value={boundariesView ? BOUNDARIES_VALUE : (activeModuleId ?? '')}
            onValueChange={(value) => {
              if (!value) return
              if (value === BOUNDARIES_VALUE) setBoundariesView(true)
              else selectModule(value)
            }}
          />
        </div>

        {boundariesView ? (
          <BoundariesList
            exclusions={exclusions}
            editable={editable}
            onAddExclusion={onAddExclusion}
            onEditExclusion={onEditExclusion}
            onRemoveExclusion={onRemoveExclusion}
            onRestoreExclusion={onRestoreExclusion}
            onIncludeExclusion={onIncludeExclusion}
          />
        ) : activeModule ? (
          <section aria-label={`Module ${activeModule.title}`} className="pb-10">
            <div className="flex flex-wrap items-start justify-between gap-4 px-4 pt-2 sm:px-8">
              <div className="min-w-0 flex-1 basis-[240px]">
                <h2 className="break-words text-[22px] font-semibold leading-tight tracking-[-0.015em] text-foreground">
                  {activeModule.title}
                </h2>
                {activeModule.description.trim() && (
                  <p className="mt-1.5 max-w-[640px] break-words text-sm leading-[1.6] text-foreground-secondary">
                    {activeModule.description}
                  </p>
                )}
                <p className="mt-2 text-xs text-foreground-secondary">
                  {features.length === 1 ? '1 feature' : `${features.length} features`}
                </p>
              </div>
              {editable && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onAddFeature(activeModule.id)}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  Add feature
                </Button>
              )}
            </div>

            {features.length === 0 ? (
              <div className="px-4 py-10 sm:px-8">
                <p className="text-sm font-medium text-foreground">No features yet</p>
                <p className="mt-1 text-sm text-foreground-secondary">
                  Add a feature to include it in this module.
                </p>
              </div>
            ) : (
              <div className="mt-5 border-t border-border/70">
                {features.map((feature) => (
                  <FeatureRow
                    key={feature.id}
                    feature={feature}
                    nodes={nodes}
                    editable={editable}
                    selectedNodeId={selectedNodeId}
                    expanded={expandedFeatureIds.has(feature.id)}
                    onToggle={() => toggleFeature(feature.id)}
                    onSelectNode={onSelectNode}
                    onAddSubfeature={onAddSubfeature}
                    onEditNode={onEditNode}
                    onChangePriority={onChangePriority}
                    onMoveNode={onMoveNode}
                    onExcludeNode={onExcludeNode}
                    onDeleteNode={onDeleteNode}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <div className="px-4 py-12 text-center sm:px-8">
            <h2 className="text-lg font-semibold text-foreground">No modules yet</h2>
            <p className="mt-1 text-sm text-foreground-secondary">
              Add a module to start defining the product scope.
            </p>
            {editable && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="mt-4"
                onClick={onAddModule}
              >
                <Plus className="h-4 w-4" aria-hidden />
                Add module
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function PriorityControl({
  node,
  editable,
  onChangePriority,
}: {
  node: FeatureHierarchyNode
  editable: boolean
  onChangePriority: (priority: FeaturePriority | null) => void
}) {
  if (!editable) {
    return (
      <span className="shrink-0 text-xs whitespace-nowrap text-foreground-secondary">
        {getFeaturePriorityLabel(node.priority)}
      </span>
    )
  }
  return (
    <select
      aria-label={`Priority for ${node.title}`}
      value={node.priority ?? ''}
      onChange={(event) =>
        onChangePriority(event.target.value === '' ? null : (event.target.value as FeaturePriority))
      }
      className="h-7 shrink-0 rounded-[6px] border border-border bg-transparent px-1 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-accent"
    >
      <option value="">Not set</option>
      <option value="must-have">Must have</option>
      <option value="should-have">Should have</option>
      <option value="optional">Optional</option>
    </select>
  )
}

function NodeActionsMenu({
  node,
  editable,
  siblingIndex,
  siblingCount,
  isFeature,
  onAddSubfeature,
  onEdit,
  onMove,
  onExclude,
  onDelete,
}: {
  node: FeatureHierarchyNode
  editable: boolean
  siblingIndex: number
  siblingCount: number
  isFeature: boolean
  onAddSubfeature?: () => void
  onEdit: () => void
  onMove: (direction: 'up' | 'down') => void
  onExclude: () => void
  onDelete: () => void
}) {
  if (!editable) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton type="button" size={26} tone="ghost" label={`More actions for ${node.title}`}>
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </IconButton>
        }
      />
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil className="h-4 w-4" aria-hidden />
          Edit
        </DropdownMenuItem>
        {isFeature && onAddSubfeature && (
          <DropdownMenuItem onClick={onAddSubfeature}>
            <Plus className="h-4 w-4" aria-hidden />
            Add subfeature
          </DropdownMenuItem>
        )}
        <DropdownMenuItem disabled={siblingIndex <= 0} onClick={() => onMove('up')}>
          <ArrowUp className="h-4 w-4" aria-hidden />
          Move up
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={siblingIndex < 0 || siblingIndex >= siblingCount - 1}
          onClick={() => onMove('down')}
        >
          <ArrowDown className="h-4 w-4" aria-hidden />
          Move down
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onExclude}>
          <Ban className="h-4 w-4" aria-hidden />
          Exclude from scope
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDelete}>
          <Trash2 className="h-4 w-4" aria-hidden />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function FeatureRow({
  feature,
  nodes,
  editable,
  selectedNodeId,
  expanded,
  onToggle,
  onSelectNode,
  onAddSubfeature,
  onEditNode,
  onChangePriority,
  onMoveNode,
  onExcludeNode,
  onDeleteNode,
}: {
  feature: FeatureHierarchyNode
  nodes: readonly FeatureHierarchyNode[]
  editable: boolean
  selectedNodeId: string | null
  expanded: boolean
  onToggle: () => void
  onSelectNode: (nodeId: string) => void
  onAddSubfeature: (featureId: string) => void
  onEditNode: (nodeId: string) => void
  onChangePriority: (nodeId: string, priority: FeaturePriority | null) => void
  onMoveNode: (nodeId: string, direction: 'up' | 'down') => void
  onExcludeNode: (nodeId: string) => void
  onDeleteNode: (nodeId: string) => void
}) {
  const subfeatures = getOrderedChildren(nodes, feature.id)
  const siblings = feature.parentId ? getOrderedChildren(nodes, feature.parentId) : [feature]
  const siblingIndex = siblings.findIndex((n) => n.id === feature.id)
  const selected = selectedNodeId === feature.id
  const showDescription = feature.description.trim().length > 0

  return (
    <div className="border-b border-border/60">
      <div
        data-scope-node-id={feature.id}
        className={cn(
          'flex flex-wrap items-center gap-x-2 gap-y-2 px-4 py-3 transition-colors sm:flex-nowrap sm:px-8',
          selected && 'bg-accent-subtle',
        )}
      >
        {subfeatures.length > 0 ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${feature.title}`}
            onClick={onToggle}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            {expanded ? (
              <ChevronDown className="h-4 w-4" aria-hidden />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden />
            )}
          </button>
        ) : (
          <span className="h-7 w-7 shrink-0" aria-hidden />
        )}
        <button
          type="button"
          onClick={() => onSelectNode(feature.id)}
          aria-current={selected ? 'true' : undefined}
          className="min-w-0 flex-1 basis-[180px] rounded-[6px] text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        >
          <span className="block break-words text-sm font-medium leading-[1.4] text-foreground">
            {feature.title}
          </span>
          {showDescription && (
            <span className="mt-0.5 block break-words text-xs leading-[1.5] text-foreground-secondary">
              {feature.description}
            </span>
          )}
        </button>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {subfeatures.length > 0 && (
            <span className="hidden shrink-0 text-xs text-foreground-secondary sm:inline">
              {subfeatures.length} subfeatures
            </span>
          )}
          <PriorityControl
            node={feature}
            editable={editable}
            onChangePriority={(priority) => onChangePriority(feature.id, priority)}
          />
          <NodeActionsMenu
            node={feature}
            editable={editable}
            siblingIndex={siblingIndex}
            siblingCount={siblings.length}
            isFeature
            onAddSubfeature={() => onAddSubfeature(feature.id)}
            onEdit={() => onEditNode(feature.id)}
            onMove={(direction) => onMoveNode(feature.id, direction)}
            onExclude={() => onExcludeNode(feature.id)}
            onDelete={() => onDeleteNode(feature.id)}
          />
        </div>
      </div>
      {expanded && subfeatures.length > 0 && (
        <div className="ml-7 border-l border-border/70 sm:ml-12">
          {subfeatures.map((subfeature) => {
            const subSiblings = getOrderedChildren(nodes, subfeature.parentId ?? '')
            return (
              <div
                key={subfeature.id}
                data-scope-node-id={subfeature.id}
                className={cn(
                  'flex flex-wrap items-center gap-x-2 gap-y-1.5 py-2.5 pr-4 pl-3 transition-colors sm:flex-nowrap sm:pr-8 sm:pl-4',
                  selectedNodeId === subfeature.id && 'bg-accent-subtle',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectNode(subfeature.id)}
                  className="min-w-0 flex-1 basis-[180px] rounded-[6px] text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                >
                  <span className="block break-words text-sm leading-[1.4] text-foreground">
                    {subfeature.title}
                  </span>
                  {subfeature.description.trim() && (
                    <span className="mt-0.5 block break-words text-xs leading-[1.5] text-foreground-secondary">
                      {subfeature.description}
                    </span>
                  )}
                </button>
                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <PriorityControl
                    node={subfeature}
                    editable={editable}
                    onChangePriority={(priority) => onChangePriority(subfeature.id, priority)}
                  />
                  <NodeActionsMenu
                    node={subfeature}
                    editable={editable}
                    siblingIndex={subSiblings.findIndex((n) => n.id === subfeature.id)}
                    siblingCount={subSiblings.length}
                    isFeature={false}
                    onEdit={() => onEditNode(subfeature.id)}
                    onMove={(direction) => onMoveNode(subfeature.id, direction)}
                    onExclude={() => onExcludeNode(subfeature.id)}
                    onDelete={() => onDeleteNode(subfeature.id)}
                  />
                </div>
              </div>
            )
          })}
          {editable && (
            <div className="px-3 pb-3 sm:px-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onAddSubfeature(feature.id)}
              >
                <Plus className="h-4 w-4" aria-hidden />
                Add subfeature
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function BoundariesList({
  exclusions,
  editable,
  onAddExclusion,
  onEditExclusion,
  onRemoveExclusion,
  onRestoreExclusion,
  onIncludeExclusion,
}: {
  exclusions: readonly ScopeExclusion[]
  editable: boolean
  onAddExclusion: () => void
  onEditExclusion: (exclusionId: string) => void
  onRemoveExclusion: (exclusionId: string) => void
  onRestoreExclusion: (exclusionId: string) => void
  onIncludeExclusion: (exclusionId: string) => void
}) {
  return (
    <section aria-label="Out of scope" className="px-4 pt-2 pb-10 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.015em] text-foreground">
            Out of scope
          </h2>
          <p className="mt-1 text-sm text-foreground-secondary">
            Capabilities intentionally excluded from this product.
          </p>
        </div>
        {editable && (
          <Button type="button" variant="secondary" size="sm" onClick={onAddExclusion}>
            <Plus className="h-4 w-4" aria-hidden />
            Add exclusion
          </Button>
        )}
      </div>

      {exclusions.length === 0 ? (
        <div className="mt-6">
          <p className="text-sm text-foreground">No explicit exclusions yet.</p>
          <p className="mt-1 text-sm text-foreground-secondary">
            Add capabilities that should remain outside this product.
          </p>
        </div>
      ) : (
        <div className="mt-2">
          {exclusions.map((exclusion) => (
            <div
              key={exclusion.id}
              data-scope-exclusion-id={exclusion.id}
              className="border-b border-border/60 py-4"
            >
              <p className="text-sm font-medium text-foreground">{exclusion.title}</p>
              {exclusion.reason.trim() && (
                <p className="mt-0.5 text-sm text-foreground-secondary">{exclusion.reason}</p>
              )}
              {exclusion.branchNodes.length > 0 && (
                <p className="mt-0.5 text-xs text-foreground-secondary">
                  Previously included capability
                </p>
              )}
              {editable && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {exclusion.branchNodes.length > 0 ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onRestoreExclusion(exclusion.id)}
                    >
                      Restore to scope
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onIncludeExclusion(exclusion.id)}
                    >
                      Include in scope
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onEditExclusion(exclusion.id)}
                  >
                    Edit…
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onRemoveExclusion(exclusion.id)}
                  >
                    Remove exclusion…
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
