import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export interface DeleteBranchDialogProps {
  open: boolean
  targetNames: string[]
  totalAffectedCount: number
  onOpenChange: (open: boolean) => void
  onConfirmDelete: () => void
}

export function DeleteBranchDialog({
  open,
  targetNames,
  totalAffectedCount,
  onOpenChange,
  onConfirmDelete,
}: DeleteBranchDialogProps) {
  const isSingle = targetNames.length === 1
  const title = isSingle
    ? `Delete "${targetNames[0]}"?`
    : `Delete ${targetNames.length} selected items?`

  const extraDescendantCount = Math.max(0, totalAffectedCount - targetNames.length)
  const description =
    extraDescendantCount > 0
      ? `This will also remove ${extraDescendantCount} nested ${extraDescendantCount === 1 ? 'item' : 'items'} underneath. You can still undo this action.`
      : 'You can still undo this action.'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              onConfirmDelete()
              onOpenChange(false)
            }}
          >
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
