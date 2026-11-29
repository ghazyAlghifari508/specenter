import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'

export interface ExitConfirmationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onLeaveWithoutSaving: () => void
}

export function ExitConfirmationDialog({
  open,
  onOpenChange,
  onLeaveWithoutSaving,
}: ExitConfirmationDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave this project?</AlertDialogTitle>
          <AlertDialogDescription>
            Your unsaved project description will be lost if you leave now.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button type="button" variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Stay
          </Button>
          <Button type="button" variant="destructive" size="sm" onClick={onLeaveWithoutSaving}>
            Leave without saving
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
