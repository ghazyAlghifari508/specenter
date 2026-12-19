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
import { Textarea } from '@/components/ui/textarea'
import {
  getHierarchyKindLabel,
  type FeatureHierarchyNode,
  type FeaturePriority,
} from '../domain/hierarchy-schema'
import { getDescendantIds, validateMoveNode } from '../domain/hierarchy-validation'

export type ScopeDialog =
  | { kind: 'add-node'; nodeKind: 'module' | 'feature' | 'subfeature'; parentId: string | null }
  | { kind: 'edit-node'; nodeId: string }
  | { kind: 'delete-node'; nodeId: string }

export interface ScopeDialogsProps {
  dialog: ScopeDialog | null
  nodes: readonly FeatureHierarchyNode[]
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
  onDeleteNode: (nodeId: string) => string | undefined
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
  const { dialog, nodes, onClose } = props
  if (!dialog) return null
  const byId = new Map(nodes.map((node) => [node.id, node]))

  if (dialog.kind === 'add-node') {
    const parent = dialog.parentId ? byId.get(dialog.parentId) : undefined
    const parentText =
      dialog.nodeKind === 'feature'
        ? `Area: ${parent?.title ?? ''}`
        : dialog.nodeKind === 'subfeature'
          ? `Capability: ${parent?.title ?? ''}`
          : null
    const parentField = parentText ? (
      <p className="text-xs text-foreground-secondary">{parentText}</p>
    ) : null
    return (
      <NodeFormDialog
        title={`Add ${getHierarchyKindLabel(dialog.nodeKind).toLowerCase()}`}
        description="This adds a new item to the included product scope."
        submitLabel={`Add ${getHierarchyKindLabel(dialog.nodeKind).toLowerCase()}`}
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

  if (dialog.kind === 'delete-node') {
    const node = byId.get(dialog.nodeId)
    if (!node) return null
    const descendants = getDescendantIds(nodes, node.id).length
    return (
      <ConfirmDialog
        title={`Delete ${getHierarchyKindLabel(node.kind).toLowerCase()}?`}
        body={
          <>
            <p>
              Delete “{node.title}”? This permanently removes it
              {descendants > 0
                ? ` and ${descendants} nested item${descendants === 1 ? '' : 's'}`
                : ''}{' '}
              from the scope.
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
  const parentLabel = node.kind === 'feature' ? 'Parent area' : 'Parent capability'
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
      title={`Edit ${getHierarchyKindLabel(node.kind).toLowerCase()}`}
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
