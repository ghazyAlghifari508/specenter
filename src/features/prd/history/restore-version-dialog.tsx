import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export interface RestoreVersionDialogProps {
  open: boolean
  isRestoring: boolean
  errorMessage?: string | null
  onOpenChange: (open: boolean) => void
  onConfirmRestore: () => void
}

export function RestoreVersionDialog({
  open,
  isRestoring,
  errorMessage,
  onOpenChange,
  onConfirmRestore,
}: RestoreVersionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[420px]">
        <DialogHeader>
          <DialogTitle>Restore this version?</DialogTitle>
          <DialogDescription>
            The current PRD will be replaced with this version. Your current document will remain
            available in Version History.
          </DialogDescription>
        </DialogHeader>

        {errorMessage ? (
          <p role="alert" className="text-[12px] font-medium text-danger-text">
            {errorMessage}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={isRestoring}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" variant="primary" disabled={isRestoring} onClick={onConfirmRestore}>
            {isRestoring ? 'Restoring...' : 'Restore version'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
