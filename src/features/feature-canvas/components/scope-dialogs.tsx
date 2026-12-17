import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type {
  FeatureHierarchyNode,
  FeaturePriority,
  ScopeExclusion,
} from '../domain/hierarchy-schema'
import { getOrderedModules } from '../domain/hierarchy-selectors'
import { getDescendantIds, validateMoveNode } from '../domain/hierarchy-validation'

export type ScopeDialog =
  | { kind: 'add-node'; nodeKind: 'module' | 'feature' | 'subfeature'; parentId: string | null }
  | { kind: 'edit-node'; nodeId: string }
  | { kind: 'exclude-node'; nodeId: string }
  | { kind: 'delete-node'; nodeId: string }
  | { kind: 'add-exclusion' }
  | { kind: 'edit-exclusion'; exclusionId: string }
  | { kind: 'include-exclusion'; exclusionId: string }
  | { kind: 'restore-exclusion'; exclusionId: string }
  | { kind: 'exclusions' }

export interface ScopeDialogsProps {
  dialog: ScopeDialog | null
  nodes: readonly FeatureHierarchyNode[]
  exclusions: readonly ScopeExclusion[]
  editable?: boolean
  onOpenDialog?: (dialog: ScopeDialog) => void
  onRemoveExclusion?: (exclusionId: string) => void
  onRequestRestoreExclusion?: (exclusionId: string) => void
  onClose: () => void
  onAddNode: (payload: {
    kind: 'module' | 'feature' | 'subfeature'
    parentId: string | null
    title: string
    description: string
    priority: FeaturePriority | null
  }) => string | undefined
  onEditNode: (payload: {
    nodeId: string
    title: string
    description: string
    priority: FeaturePriority | null
    parentId: string | null
  }) => string | undefined
  onExcludeNode: (payload: { nodeId: string; reason: string }) => string | undefined
  onDeleteNode: (nodeId: string) => string | undefined
  onAddExclusion: (payload: { title: string; reason: string }) => string | undefined
  onEditExclusion: (payload: {
    exclusionId: string
    title: string
    reason: string
  }) => string | undefined
  onIncludeExclusion: (payload: {
    exclusionId: string
    parentId: string
    title: string
    description: string
    priority: FeaturePriority | null
  }) => string | undefined
  onRestoreExclusion: (payload: {
    exclusionId: string
    destinationParentId: string
  }) => string | undefined
}

const selectClassName =
  'h-[34px] w-full rounded-[6px] border border-border bg-transparent px-2 text-[13px] text-foreground focus-visible:outline-2 focus-visible:outline-accent'

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-foreground">
        {label}
      </label>
      {children}
    </div>
  )
}

function ErrorText({ error }: { error: string | null }) {
  if (!error) return null
  return (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  )
}

function PriorityField({
  id,
  value,
  onChange,
}: {
  id: string
  value: FeaturePriority | null
  onChange: (priority: FeaturePriority | null) => void
}) {
  return (
    <Field label="Priority" htmlFor={id}>
      <select
        id={id}
        value={value ?? ''}
        onChange={(event) =>
          onChange(event.target.value === '' ? null : (event.target.value as FeaturePriority))
        }
        className={selectClassName}
      >
        <option value="">Not set</option>
        <option value="must-have">Must have</option>
        <option value="should-have">Should have</option>
        <option value="optional">Optional</option>
      </select>
    </Field>
  )
}

function NodeFormDialog({
  title,
  description,
  submitLabel,
  initialTitle,
  initialDescription,
  initialPriority,
  showPriority,
  parentField,
  onClose,
  onSubmit,
}: {
  title: string
  description: string
  submitLabel: string
  initialTitle: string
  initialDescription: string
  initialPriority: FeaturePriority | null
  showPriority: boolean
  parentField?: ReactNode
  onClose: () => void
  onSubmit: (values: {
    title: string
    description: string
    priority: FeaturePriority | null
  }) => string | undefined
}) {
  const [nodeTitle, setNodeTitle] = useState(initialTitle)
  const [nodeDescription, setNodeDescription] = useState(initialDescription)
  const [priority, setPriority] = useState<FeaturePriority | null>(initialPriority)
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const submitError = onSubmit({ title: nodeTitle, description: nodeDescription, priority })
    if (submitError) setError(submitError)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <Field label="Title" htmlFor="scope-node-title">
            <Input
              id="scope-node-title"
              value={nodeTitle}
              onChange={(event) => setNodeTitle(event.target.value)}
              autoFocus
              placeholder={title.startsWith('Add') ? 'Untitled' : undefined}
            />
          </Field>
          <Field label="Description" htmlFor="scope-node-description">
            <Textarea
              id="scope-node-description"
              value={nodeDescription}
              onChange={(event) => setNodeDescription(event.target.value)}
              rows={3}
            />
          </Field>
          {showPriority && (
            <PriorityField id="scope-node-priority" value={priority} onChange={setPriority} />
          )}
          {parentField}
          <ErrorText error={error} />
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ScopeDialogs(props: ScopeDialogsProps) {
  const { dialog, nodes, exclusions, onClose, editable = true } = props
  if (!dialog) return null
  const byId = new Map(nodes.map((node) => [node.id, node]))

  if (dialog.kind === 'exclusions') {
    return (
      <ScopeExclusionsListDialog
        exclusions={exclusions}
        editable={editable}
        onClose={onClose}
        onAddExclusion={() => props.onOpenDialog?.({ kind: 'add-exclusion' })}
        onEditExclusion={(exclusionId) =>
          props.onOpenDialog?.({ kind: 'edit-exclusion', exclusionId })
        }
        onIncludeExclusion={(exclusionId) =>
          props.onOpenDialog?.({ kind: 'include-exclusion', exclusionId })
        }
        onRestoreExclusion={(exclusionId) => {
          if (props.onRequestRestoreExclusion) {
            props.onRequestRestoreExclusion(exclusionId)
            return
          }
          props.onRestoreExclusion({ exclusionId, destinationParentId: '' })
        }}
        onRemoveExclusion={(exclusionId) => props.onRemoveExclusion?.(exclusionId)}
      />
    )
  }

  if (dialog.kind === 'add-node') {
    const parent = dialog.parentId ? byId.get(dialog.parentId) : undefined
    const parentText =
      dialog.nodeKind === 'feature'
        ? `Module: ${parent?.title ?? ''}`
        : dialog.nodeKind === 'subfeature'
          ? `Feature: ${parent?.title ?? ''}`
          : null
    const parentField = parentText ? (
      <p className="text-xs text-foreground-secondary">{parentText}</p>
    ) : null
    return (
      <NodeFormDialog
        title={`Add ${dialog.nodeKind}`}
        description="This adds a new item to the included product scope."
        submitLabel={`Add ${dialog.nodeKind}`}
        initialTitle=""
        initialDescription=""
        initialPriority={null}
        showPriority={dialog.nodeKind !== 'module'}
        parentField={parentField}
        onClose={onClose}
        onSubmit={(values) => {
          const error = props.onAddNode({
            kind: dialog.nodeKind,
            parentId: dialog.parentId,
            title: values.title,
            description: values.description,
            priority: values.priority,
          })
          if (!error) onClose()
          return error
        }}
      />
    )
  }

  if (dialog.kind === 'edit-node') {
    const node = byId.get(dialog.nodeId)
    if (!node) return null
    const isFeatureLike = node.kind === 'feature' || node.kind === 'subfeature'
    const parentOptions = isFeatureLike
      ? nodes
          .filter(
            (candidate) =>
              candidate.id !== node.parentId &&
              candidate.kind !== 'project' &&
              validateMoveNode(nodes, node.id, candidate.id),
          )
          .map((candidate) => ({ value: candidate.id, label: candidate.title }))
      : []
    return (
      <EditNodeDialog
        key={node.id}
        node={node}
        parentOptions={parentOptions}
        onClose={onClose}
        onEditNode={props.onEditNode}
      />
    )
  }

  if (dialog.kind === 'exclude-node') {
    const node = byId.get(dialog.nodeId)
    if (!node) return null
    return (
      <ExcludeNodeDialog
        key={node.id}
        node={node}
        nodes={nodes}
        onClose={onClose}
        onExcludeNode={props.onExcludeNode}
      />
    )
  }

  if (dialog.kind === 'delete-node') {
    const node = byId.get(dialog.nodeId)
    if (!node) return null
    const descendants = getDescendantIds(nodes, node.id).length
    return (
      <ConfirmDialog
        title={`Delete ${node.kind}?`}
        body={
          <>
            <p>
              Delete “{node.title}”? This permanently removes it
              {descendants > 0
                ? ` and ${descendants} nested item${descendants === 1 ? '' : 's'}`
                : ''}{' '}
              from the scope. This does not affect excluded capabilities.
            </p>
          </>
        }
        confirmLabel="Delete"
        onClose={onClose}
        onConfirm={() => {
          const error = props.onDeleteNode(node.id)
          if (!error) onClose()
          return error
        }}
      />
    )
  }

  if (dialog.kind === 'add-exclusion') {
    return (
      <ExclusionFormDialog
        title="Add exclusion"
        description="Record a capability that should remain outside this product."
        submitLabel="Add exclusion"
        initialTitle=""
        initialReason=""
        onClose={onClose}
        onSubmit={props.onAddExclusion}
      />
    )
  }

  if (dialog.kind === 'edit-exclusion') {
    const exclusion = exclusions.find((item) => item.id === dialog.exclusionId)
    if (!exclusion) return null
    return (
      <ExclusionFormDialog
        key={exclusion.id}
        title="Edit exclusion"
        description="Update the excluded capability or its reason."
        submitLabel="Save changes"
        initialTitle={exclusion.title}
        initialReason={exclusion.reason}
        onClose={onClose}
        onSubmit={(values) =>
          props.onEditExclusion({
            exclusionId: exclusion.id,
            title: values.title,
            reason: values.reason,
          })
        }
      />
    )
  }

  if (dialog.kind === 'include-exclusion') {
    const exclusion = exclusions.find((item) => item.id === dialog.exclusionId)
    if (!exclusion) return null
    return (
      <IncludeExclusionDialog
        key={exclusion.id}
        exclusion={exclusion}
        nodes={nodes}
        onClose={onClose}
        onIncludeExclusion={props.onIncludeExclusion}
      />
    )
  }

  const exclusion = exclusions.find((item) => item.id === dialog.exclusionId)
  if (!exclusion) return null
  return (
    <RestoreExclusionDialog
      key={exclusion.id}
      exclusion={exclusion}
      nodes={nodes}
      onClose={onClose}
      onRestoreExclusion={props.onRestoreExclusion}
    />
  )
}

function ScopeExclusionsListDialog({
  exclusions,
  editable,
  onClose,
  onAddExclusion,
  onEditExclusion,
  onIncludeExclusion,
  onRestoreExclusion,
  onRemoveExclusion,
}: {
  exclusions: readonly ScopeExclusion[]
  editable: boolean
  onClose: () => void
  onAddExclusion: () => void
  onEditExclusion: (exclusionId: string) => void
  onIncludeExclusion: (exclusionId: string) => void
  onRestoreExclusion: (exclusionId: string) => void
  onRemoveExclusion: (exclusionId: string) => void
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Out of scope</DialogTitle>
          <DialogDescription>
            Capabilities intentionally excluded from this product. Scope features stay in the Map.
          </DialogDescription>
        </DialogHeader>
        {exclusions.length === 0 ? (
          <p className="text-[13px] text-foreground-secondary">No explicit exclusions yet.</p>
        ) : (
          <ul className="max-h-[320px] space-y-3 overflow-y-auto">
            {exclusions.map((exclusion) => (
              <li key={exclusion.id} className="border-b border-border-subtle pb-3 last:border-b-0">
                <p className="text-[13px] font-medium text-foreground">{exclusion.title}</p>
                {exclusion.reason.trim() ? (
                  <p className="mt-0.5 text-[12px] text-foreground-secondary">{exclusion.reason}</p>
                ) : null}
                {exclusion.branchNodes.length > 0 ? (
                  <p className="mt-0.5 text-[11px] text-foreground-muted">
                    Previously included capability
                  </p>
                ) : null}
                {editable ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {exclusion.branchNodes.length > 0 ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 px-2.5 text-[12px]"
                        onClick={() => onRestoreExclusion(exclusion.id)}
                      >
                        Restore to scope
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 px-2.5 text-[12px]"
                        onClick={() => onIncludeExclusion(exclusion.id)}
                      >
                        Include in scope
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2.5 text-[12px]"
                      onClick={() => onEditExclusion(exclusion.id)}
                    >
                      Edit…
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2.5 text-[12px]"
                      onClick={() => onRemoveExclusion(exclusion.id)}
                    >
                      Remove exclusion
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          {editable ? (
            <Button type="button" variant="secondary" size="sm" onClick={onAddExclusion}>
              Add exclusion
            </Button>
          ) : null}
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EditNodeDialog({
  node,
  parentOptions,
  onClose,
  onEditNode,
}: {
  node: FeatureHierarchyNode
  parentOptions: { value: string; label: string }[]
  onClose: () => void
  onEditNode: ScopeDialogsProps['onEditNode']
}) {
  const [parentId, setParentId] = useState<string>(node.parentId ?? '')
  const isFeatureLike = node.kind === 'feature' || node.kind === 'subfeature'
  const parentLabel = node.kind === 'feature' ? 'Parent module' : 'Parent feature'
  const parentField = isFeatureLike ? (
    <Field label={parentLabel} htmlFor="scope-node-parent">
      <select
        id="scope-node-parent"
        value={parentId}
        onChange={(event) => setParentId(event.target.value)}
        className={selectClassName}
      >
        {parentOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  ) : null

  return (
    <NodeFormDialog
      title={`Edit ${node.kind}`}
      description="Changes apply to the included scope and the generated Spec."
      submitLabel="Save changes"
      initialTitle={node.title}
      initialDescription={node.description}
      initialPriority={node.priority}
      showPriority={isFeatureLike}
      parentField={parentField}
      onClose={onClose}
      onSubmit={(values) => {
        const error = onEditNode({
          nodeId: node.id,
          title: values.title,
          description: values.description,
          priority: values.priority,
          parentId: isFeatureLike ? parentId : node.parentId,
        })
        if (!error) onClose()
        return error
      }}
    />
  )
}

function ExcludeNodeDialog({
  node,
  nodes,
  onClose,
  onExcludeNode,
}: {
  node: FeatureHierarchyNode
  nodes: readonly FeatureHierarchyNode[]
  onClose: () => void
  onExcludeNode: ScopeDialogsProps['onExcludeNode']
}) {
  const [reason, setReason] = useState('')
  const descendants = getDescendantIds(nodes, node.id).length
  return (
    <ConfirmDialog
      title="Exclude from scope?"
      body={
        <>
          <p>
            Exclude “{node.title}” from scope?
            {descendants > 0
              ? ` This will also exclude ${descendants} nested subfeature${descendants === 1 ? '' : 's'}.`
              : ''}{' '}
            It will move to Out of scope and can be restored later with its original details.
          </p>
          <Field label="Reason (optional)" htmlFor="scope-exclude-reason">
            <Textarea
              id="scope-exclude-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              autoFocus
            />
          </Field>
        </>
      }
      confirmLabel="Exclude from scope"
      confirmVariant="destructive"
      onClose={onClose}
      onConfirm={() => {
        const error = onExcludeNode({ nodeId: node.id, reason })
        if (!error) onClose()
        return error
      }}
    />
  )
}

function ConfirmDialog({
  title,
  body,
  confirmLabel,
  confirmVariant = 'primary',
  onClose,
  onConfirm,
}: {
  title: string
  body: ReactNode
  confirmLabel: string
  confirmVariant?: 'primary' | 'destructive'
  onClose: () => void
  onConfirm: () => string | undefined
}) {
  const [error, setError] = useState<string | null>(null)
  function handleConfirm() {
    const confirmError = onConfirm()
    if (confirmError) setError(confirmError)
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-sm text-foreground-secondary">{body}</div>
          <ErrorText error={error} />
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" variant={confirmVariant} onClick={handleConfirm}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ExclusionFormDialog({
  title,
  description,
  submitLabel,
  initialTitle,
  initialReason,
  onClose,
  onSubmit,
}: {
  title: string
  description: string
  submitLabel: string
  initialTitle: string
  initialReason: string
  onClose: () => void
  onSubmit: (values: { title: string; reason: string }) => string | undefined
}) {
  const [exclusionTitle, setExclusionTitle] = useState(initialTitle)
  const [reason, setReason] = useState(initialReason)
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const submitError = onSubmit({ title: exclusionTitle, reason })
    if (submitError) setError(submitError)
    else onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <Field label="Capability" htmlFor="scope-exclusion-title">
            <Input
              id="scope-exclusion-title"
              value={exclusionTitle}
              onChange={(event) => setExclusionTitle(event.target.value)}
              autoFocus
            />
          </Field>
          <Field label="Reason (optional)" htmlFor="scope-exclusion-reason">
            <Textarea
              id="scope-exclusion-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
            />
          </Field>
          <ErrorText error={error} />
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function IncludeExclusionDialog({
  exclusion,
  nodes,
  onClose,
  onIncludeExclusion,
}: {
  exclusion: ScopeExclusion
  nodes: readonly FeatureHierarchyNode[]
  onClose: () => void
  onIncludeExclusion: ScopeDialogsProps['onIncludeExclusion']
}) {
  const modules = getOrderedModules(nodes)
  const features = nodes.filter((node) => node.kind === 'feature')
  const destinationOptions = [
    ...modules.map((module) => ({
      value: module.id,
      label: `New feature in ${module.title}`,
    })),
    ...features.map((feature) => ({
      value: feature.id,
      label: `New subfeature in ${feature.title}`,
    })),
  ]
  const [parentId, setParentId] = useState(destinationOptions[0]?.value ?? '')
  const [title, setTitle] = useState(exclusion.title)
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<FeaturePriority | null>(null)
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const submitError = onIncludeExclusion({
      exclusionId: exclusion.id,
      parentId,
      title,
      description,
      priority,
    })
    if (submitError) setError(submitError)
    else onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Include in scope</DialogTitle>
            <DialogDescription>
              Add “{exclusion.title}” back as a new feature or subfeature, and remove it from Out of
              scope.
            </DialogDescription>
          </DialogHeader>
          <Field label="Title" htmlFor="scope-include-title">
            <Input
              id="scope-include-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              autoFocus
            />
          </Field>
          <Field label="Description" htmlFor="scope-include-description">
            <Textarea
              id="scope-include-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
            />
          </Field>
          <PriorityField id="scope-include-priority" value={priority} onChange={setPriority} />
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-foreground">Destination</span>
            <Select
              aria-label="Destination"
              options={destinationOptions}
              value={parentId}
              onValueChange={(value) => setParentId(value ?? '')}
            />
          </div>
          <ErrorText error={error} />
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Include in scope
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RestoreExclusionDialog({
  exclusion,
  nodes,
  onClose,
  onRestoreExclusion,
}: {
  exclusion: ScopeExclusion
  nodes: readonly FeatureHierarchyNode[]
  onClose: () => void
  onRestoreExclusion: ScopeDialogsProps['onRestoreExclusion']
}) {
  const branchIds = new Set(exclusion.branchNodes.map((node) => node.id))
  const root =
    exclusion.branchNodes.find((node) => !node.parentId || !branchIds.has(node.parentId)) ?? null
  const destinationOptions =
    root?.kind === 'subfeature'
      ? nodes
          .filter((node) => node.kind === 'feature')
          .map((node) => ({ value: node.id, label: node.title }))
      : getOrderedModules(nodes).map((node) => ({ value: node.id, label: node.title }))
  const [destinationParentId, setDestinationParentId] = useState(destinationOptions[0]?.value ?? '')
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const submitError = onRestoreExclusion({
      exclusionId: exclusion.id,
      destinationParentId,
    })
    if (submitError) setError(submitError)
    else onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Restore to scope</DialogTitle>
            <DialogDescription>
              The original location of “{exclusion.title}” is no longer available. Choose where to
              restore it.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-foreground">Destination</span>
            <Select
              aria-label="Destination"
              options={destinationOptions}
              value={destinationParentId}
              onValueChange={(value) => setDestinationParentId(value ?? '')}
            />
          </div>
          <ErrorText error={error} />
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Restore to scope
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
