import { Plus, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, type SelectOption } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type {
  FeatureHierarchyNode,
  FeatureNodeKind,
  FeaturePriority,
} from '../../domain/hierarchy-schema'
import { computeHierarchyCounts, computeNodeBranchCounts } from '../../domain/hierarchy-selectors'

export interface NodeInspectorProps {
  node: FeatureHierarchyNode
  allNodes: readonly FeatureHierarchyNode[]
  onDirtyChange: (dirty: boolean) => void
  onSaveNode: (payload: {
    nodeId: string
    title: string
    description: string
    parentId?: string | null
    priority?: FeaturePriority | null
  }) => string | null
  onClose: () => void
  onSelectNode: (nodeId: string) => void
  onAddChild: (node: FeatureHierarchyNode) => void
  onDuplicateNode: (nodeId: string) => void
  onRequestDeleteNode: (nodeId: string) => void
}

function getInspectorHeaderTitle(kind: FeatureNodeKind): string {
  switch (kind) {
    case 'project':
      return 'Project details'
    case 'module':
      return 'Module details'
    case 'feature':
      return 'Feature details'
    case 'subfeature':
      return 'Subfeature details'
  }
}

function getNameFieldLabel(kind: FeatureNodeKind): string {
  switch (kind) {
    case 'project':
      return 'Project name'
    case 'module':
      return 'Module name'
    case 'feature':
      return 'Feature name'
    case 'subfeature':
      return 'Subfeature name'
  }
}

export function NodeInspector({
  node,
  allNodes,
  onDirtyChange,
  onSaveNode,
  onClose,
  onSelectNode,
  onAddChild,
  onDuplicateNode,
  onRequestDeleteNode,
}: NodeInspectorProps) {
  const [title, setTitle] = useState(node.title)
  const [description, setDescription] = useState(node.description)
  const [parentId, setParentId] = useState<string | null>(node.parentId)
  const [priority, setPriority] = useState<FeaturePriority | null>(node.priority)
  const [error, setError] = useState<string | null>(null)

  const counts = useMemo(() => computeHierarchyCounts(allNodes), [allNodes])
  const branchCounts = useMemo(
    () => computeNodeBranchCounts(allNodes, node.id),
    [allNodes, node.id],
  )
  const modules = useMemo(
    () => allNodes.filter((item) => item.kind === 'module').sort((a, b) => a.order - b.order),
    [allNodes],
  )

  const parentOptions: SelectOption[] = useMemo(() => {
    if (node.kind === 'feature') {
      return modules.map((mod) => ({ value: mod.id, label: mod.title }))
    }
    if (node.kind === 'subfeature') {
      return allNodes
        .filter((item) => item.kind === 'feature')
        .sort((a, b) => a.order - b.order)
        .map((feat) => ({ value: feat.id, label: feat.title }))
    }
    return []
  }, [allNodes, modules, node.kind])

  const isDirty =
    title !== node.title ||
    description !== node.description ||
    parentId !== node.parentId ||
    priority !== node.priority

  function markFieldChanged(
    nextTitle: string,
    nextDescription: string,
    nextParentId: string | null,
    nextPriority: FeaturePriority | null,
  ) {
    const dirty =
      nextTitle !== node.title ||
      nextDescription !== node.description ||
      nextParentId !== node.parentId ||
      nextPriority !== node.priority
    onDirtyChange(dirty)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (title.trim().length === 0) {
      setError('Name is required.')
      return
    }
    const saveError = onSaveNode({
      nodeId: node.id,
      title: title.trim(),
      description: description.trim(),
      parentId: node.kind === 'project' ? null : parentId,
      priority: node.kind === 'feature' || node.kind === 'subfeature' ? priority : null,
    })
    if (saveError) {
      setError(saveError)
      return
    }
    setError(null)
    onDirtyChange(false)
  }

  return (
    <div className="nodrag nopan nowheel flex h-full flex-col">
      {/* Header */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <h2 className="text-[14px] font-medium text-foreground">
          {getInspectorHeaderTitle(node.kind)}
        </h2>
        <button
          type="button"
          aria-label="Close inspector"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-[6px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <Field
            label={getNameFieldLabel(node.kind)}
            htmlFor="inspector-node-title"
            error={error ?? undefined}
            required
          >
            <Input
              id="inspector-node-title"
              value={title}
              onChange={(e) => {
                const next = e.target.value
                setTitle(next)
                if (error) {
                  setError(null)
                }
                markFieldChanged(next, description, parentId, priority)
              }}
            />
          </Field>

          <Field
            label={node.kind === 'project' ? 'Project summary' : 'Description'}
            htmlFor="inspector-node-description"
          >
            <Textarea
              id="inspector-node-description"
              rows={3}
              value={description}
              onChange={(e) => {
                const next = e.target.value
                setDescription(next)
                markFieldChanged(title, next, parentId, priority)
              }}
              placeholder="Add functional details or acceptance criteria..."
            />
          </Field>

          {node.kind === 'feature' || node.kind === 'subfeature' ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-foreground-secondary">Priority</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { value: 'must-have', label: 'Must have' },
                    { value: 'should-have', label: 'Should have' },
                    { value: 'optional', label: 'Optional' },
                  ] as const
                ).map((option) => {
                  const active = priority === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        const next = active ? null : option.value
                        setPriority(next)
                        markFieldChanged(title, description, parentId, next)
                      }}
                      className={`h-8 rounded-[7px] border text-[12px] font-medium transition-colors ${
                        active
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-border bg-input-bg text-foreground-secondary hover:bg-surface-hover hover:text-foreground'
                      }`}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {parentOptions.length > 0 ? (
            <Field label={node.kind === 'feature' ? 'Parent module' : 'Parent feature'}>
              <Select
                options={parentOptions}
                value={parentId}
                onValueChange={(next) => {
                  setParentId(next)
                  markFieldChanged(title, description, next, priority)
                }}
              />
            </Field>
          ) : null}

          {/* Contextual Summary / Children */}
          {node.kind === 'project' ? (
            <div className="space-y-2 rounded-[9px] border border-border bg-surface-muted/50 p-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-foreground">Modules summary</span>
                <span className="text-foreground-secondary">
                  {counts.moduleCount} modules - {counts.featureCount} features
                </span>
              </div>
              {modules.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {modules.map((mod) => (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => onSelectNode(mod.id)}
                      className="rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-foreground-secondary hover:border-accent hover:text-foreground"
                    >
                      {mod.title}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {node.kind === 'module' ? (
            <div className="rounded-[9px] border border-border bg-surface-muted/50 p-3 text-[12px] text-foreground-secondary">
              {branchCounts.featureCount} features - {branchCounts.subfeatureCount} subfeatures
            </div>
          ) : null}

          {/* Secondary Actions */}
          <div className="flex flex-col gap-2 pt-1">
            {node.kind === 'project' || node.kind === 'module' || node.kind === 'feature' ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onAddChild(node)}
                className="justify-start gap-2"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                <span>
                  {node.kind === 'project'
                    ? 'Add module'
                    : node.kind === 'module'
                      ? 'Add feature'
                      : 'Add subfeature'}
                </span>
              </Button>
            ) : null}

            {node.kind !== 'project' ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onDuplicateNode(node.id)}
                  className="flex-1"
                >
                  Duplicate
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => onRequestDeleteNode(node.id)}
                  className="flex-1 gap-1.5"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>
                    Delete{' '}
                    {node.kind === 'module'
                      ? 'module'
                      : node.kind === 'feature'
                        ? 'feature'
                        : 'subfeature'}
                  </span>
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-surface px-4 py-3">
          {isDirty ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setTitle(node.title)
                setDescription(node.description)
                setParentId(node.parentId)
                setPriority(node.priority)
                setError(null)
                onDirtyChange(false)
              }}
            >
              Reset
            </Button>
          ) : null}
          <Button type="submit" variant="primary" size="sm" disabled={!isDirty}>
            Save changes
          </Button>
        </div>
      </form>
    </div>
  )
}
