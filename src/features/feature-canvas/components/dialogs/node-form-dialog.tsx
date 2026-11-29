import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, type SelectOption } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { FeatureNodeKind, FeaturePriority } from '../../domain/hierarchy-schema'

export type NodeFormDialogMode =
  | { type: 'add'; kind: Exclude<FeatureNodeKind, 'project'>; defaultParentId: string }
  | { type: 'rename'; nodeId: string; kind: FeatureNodeKind; initialTitle: string }

export interface NodeFormDialogProps {
  open: boolean
  mode: NodeFormDialogMode | null
  parentOptions: SelectOption[]
  onOpenChange: (open: boolean) => void
  onSubmitAdd: (payload: {
    kind: Exclude<FeatureNodeKind, 'project'>
    parentId: string
    title: string
    description: string
    priority: FeaturePriority | null
  }) => string | null
  onSubmitRename: (nodeId: string, newTitle: string) => string | null
}

function getKindNoun(kind: FeatureNodeKind): string {
  switch (kind) {
    case 'project':
      return 'project'
    case 'module':
      return 'module'
    case 'feature':
      return 'feature'
    case 'subfeature':
      return 'subfeature'
  }
}

function NodeFormInner({
  mode,
  parentOptions,
  onOpenChange,
  onSubmitAdd,
  onSubmitRename,
}: {
  mode: NodeFormDialogMode
  parentOptions: SelectOption[]
  onOpenChange: (open: boolean) => void
  onSubmitAdd: NodeFormDialogProps['onSubmitAdd']
  onSubmitRename: NodeFormDialogProps['onSubmitRename']
}) {
  const [title, setTitle] = useState(mode.type === 'rename' ? mode.initialTitle : '')
  const [description, setDescription] = useState('')
  const [parentId, setParentId] = useState(mode.type === 'add' ? mode.defaultParentId : '')
  const [priority, setPriority] = useState<FeaturePriority | null>(null)
  const [error, setError] = useState<string | null>(null)

  const kindNoun = getKindNoun(mode.kind)
  const isAdd = mode.type === 'add'
  const showPriority = isAdd && (mode.kind === 'feature' || mode.kind === 'subfeature')
  const showParentSelect = isAdd && mode.kind !== 'module'

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (title.trim().length === 0) {
      setError('Name is required.')
      return
    }

    if (mode.type === 'rename') {
      const submitError = onSubmitRename(mode.nodeId, title.trim())
      if (submitError) {
        setError(submitError)
        return
      }
      onOpenChange(false)
      return
    }

    const submitError = onSubmitAdd({
      kind: mode.kind,
      parentId,
      title: title.trim(),
      description: description.trim(),
      priority,
    })
    if (submitError) {
      setError(submitError)
      return
    }
    onOpenChange(false)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{isAdd ? `Add ${kindNoun}` : `Rename ${kindNoun}`}</DialogTitle>
        <DialogDescription>
          {isAdd
            ? `Create a new ${kindNoun} inside the feature hierarchy.`
            : `Update the display name for this ${kindNoun}.`}
        </DialogDescription>
      </DialogHeader>

      <Field label="Name" htmlFor="node-form-title" error={error ?? undefined} required>
        <Input
          id="node-form-title"
          autoFocus
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            if (error) {
              setError(null)
            }
          }}
          placeholder={`e.g. ${
            mode.kind === 'module'
              ? 'Billing & Subscriptions'
              : mode.kind === 'feature'
                ? 'Recurring invoices'
                : 'Auto-retry failed charges'
          }`}
        />
      </Field>

      {showParentSelect ? (
        <Field label={mode.kind === 'feature' ? 'Parent module' : 'Parent feature'}>
          <Select
            options={parentOptions}
            value={parentId}
            onValueChange={(next) => {
              if (next) {
                setParentId(next)
              }
            }}
            placeholder="Select parent"
          />
        </Field>
      ) : null}

      {isAdd ? (
        <Field label="Description" htmlFor="node-form-description">
          <Textarea
            id="node-form-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Briefly describe what this covers..."
          />
        </Field>
      ) : null}

      {showPriority ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-foreground-secondary">Priority</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { value: 'must-have', label: 'Must have' },
                { value: 'should-have', label: 'Should have' },
                { value: 'optional', label: 'Optional' },
              ] as const
            ).map((opt) => {
              const active = priority === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPriority(active ? null : opt.value)}
                  className={`h-8 rounded-[7px] border text-[12px] font-medium transition-colors ${
                    active
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border bg-surface text-foreground-secondary hover:bg-surface-hover hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" variant="primary">
          {isAdd ? `Add ${kindNoun}` : 'Save name'}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function NodeFormDialog({
  open,
  mode,
  parentOptions,
  onOpenChange,
  onSubmitAdd,
  onSubmitRename,
}: NodeFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {mode ? (
          <NodeFormInner
            key={
              mode.type === 'add'
                ? `add:${mode.kind}:${mode.defaultParentId}`
                : `rename:${mode.nodeId}`
            }
            mode={mode}
            parentOptions={parentOptions}
            onOpenChange={onOpenChange}
            onSubmitAdd={onSubmitAdd}
            onSubmitRename={onSubmitRename}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
