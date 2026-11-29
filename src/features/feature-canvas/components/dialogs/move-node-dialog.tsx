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
import { Select, type SelectOption } from '@/components/ui/select'

export interface MoveNodeDialogProps {
  open: boolean
  targetKindLabel: 'module' | 'feature'
  nodeCount: number
  currentParentId: string | null
  destinationOptions: SelectOption[]
  onOpenChange: (open: boolean) => void
  onConfirmMove: (destinationParentId: string) => string | null
}

function MoveNodeFormInner({
  targetKindLabel,
  nodeCount,
  currentParentId,
  destinationOptions,
  onOpenChange,
  onConfirmMove,
}: Omit<MoveNodeDialogProps, 'open'>) {
  const defaultDest =
    destinationOptions.find((opt) => opt.value !== currentParentId && !opt.disabled)?.value ??
    destinationOptions[0]?.value ??
    ''
  const [selectedParentId, setSelectedParentId] = useState<string>(defaultDest)
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedParentId) {
      setError(`Choose a destination ${targetKindLabel}.`)
      return
    }
    const moveError = onConfirmMove(selectedParentId)
    if (moveError) {
      setError(moveError)
      return
    }
    onOpenChange(false)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Move to {targetKindLabel}</DialogTitle>
        <DialogDescription>
          Choose a new {targetKindLabel} for the{' '}
          {nodeCount === 1 ? 'selected item' : `${nodeCount} selected items`}.
        </DialogDescription>
      </DialogHeader>

      <Field
        label={targetKindLabel === 'module' ? 'Destination module' : 'Destination feature'}
        error={error ?? undefined}
      >
        <Select
          options={destinationOptions}
          value={selectedParentId}
          onValueChange={(next) => {
            setSelectedParentId(next ?? '')
            if (error) {
              setError(null)
            }
          }}
          placeholder={`Select ${targetKindLabel}`}
        />
      </Field>

      <DialogFooter>
        <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!selectedParentId}>
          Move
        </Button>
      </DialogFooter>
    </form>
  )
}

export function MoveNodeDialog({
  open,
  targetKindLabel,
  nodeCount,
  currentParentId,
  destinationOptions,
  onOpenChange,
  onConfirmMove,
}: MoveNodeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <MoveNodeFormInner
            key={`${targetKindLabel}:${currentParentId ?? 'none'}:${nodeCount}`}
            targetKindLabel={targetKindLabel}
            nodeCount={nodeCount}
            currentParentId={currentParentId}
            destinationOptions={destinationOptions}
            onOpenChange={onOpenChange}
            onConfirmMove={onConfirmMove}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
