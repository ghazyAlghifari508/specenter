import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface UnsavedChangesDialogProps {
  open: boolean
  discardDisabled?: boolean
  onDiscard: () => void
  onKeepEditing: () => void
}

export function UnsavedChangesDialog({
  open,
  discardDisabled = false,
  onDiscard,
  onKeepEditing,
}: UnsavedChangesDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onKeepEditing()
        }
      }}
    >
      <DialogContent showCloseButton={false} className="!w-[388px] !gap-3 p-5">
        <DialogHeader>
          <DialogTitle className="!font-semibold">Unsaved changes</DialogTitle>
        </DialogHeader>

        <p className="text-[13px] leading-[19px] text-foreground-secondary">
          You have changes that haven&apos;t been saved.
        </p>

        <DialogFooter className="pt-1">
          <Button
            variant="secondary"
            size="sm"
            className="!h-[35px]"
            disabled={discardDisabled}
            onClick={onDiscard}
          >
            Discard changes
          </Button>
          <Button size="sm" className="!h-[33px]" onClick={onKeepEditing}>
            Keep editing
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
