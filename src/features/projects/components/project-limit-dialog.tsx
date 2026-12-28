import { useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { formatProjectLimitDescription, type ProjectLimitState } from '../domain/project-limit'

export function ProjectLimitDialog({
  limit,
  open,
  onOpenChange,
  onViewPlans,
}: {
  limit: ProjectLimitState
  open: boolean
  onOpenChange: (open: boolean) => void
  onViewPlans?: () => void
}) {
  const navigate = useNavigate()

  function handleViewPlans() {
    if (onViewPlans) {
      onViewPlans()
      return
    }
    onOpenChange(false)
    void navigate({ to: '/settings/billing' })
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Project limit reached</AlertDialogTitle>
          <AlertDialogDescription>{formatProjectLimitDescription(limit)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button type="button" variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={handleViewPlans}>
            View plans
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
