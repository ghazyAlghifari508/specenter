import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'

export interface UpdateIdeaDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirmUpdate: () => void
}

export function UpdateIdeaDialog({ open, onOpenChange, onConfirmUpdate }: UpdateIdeaDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Update your project idea?</AlertDialogTitle>
          <AlertDialogDescription>
            Some discovery questions may need to change based on your updated description.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button type="button" variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={onConfirmUpdate}>
            Update idea
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
