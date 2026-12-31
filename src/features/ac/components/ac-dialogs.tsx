import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
export interface SourceRequirementDialogProps {
  open: boolean
  requirementId: string | null
  heading: string
  summary: string
  state?: 'current' | 'changed' | 'missing'
  onOpenChange: (open: boolean) => void
  onOpenInPrd: () => void
}

export function SourceRequirementDialog({
  open,
  requirementId,
  heading,
  summary,
  state = 'current',
  onOpenChange,
  onOpenInPrd,
}: SourceRequirementDialogProps) {
  const stateLabel =
    state === 'missing'
      ? 'Requirement no longer exists - review the AC source reference.'
      : state === 'changed'
        ? 'Source changed after these criteria were created - review current Spec content.'
        : 'Current Spec content.'
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[420px]">
        <DialogHeader>
          <DialogTitle>Source requirement</DialogTitle>
          <DialogDescription>{requirementId ?? 'No linked requirement'}</DialogDescription>
        </DialogHeader>
        <div className="rounded-[9px] border border-border bg-surface-muted p-3">
          <p className="text-[13px] font-medium text-foreground">{heading}</p>
          <p className="mt-1.5 max-h-[50vh] overflow-y-auto text-[12px] leading-[19px] whitespace-pre-line text-foreground-secondary">
            {summary}
          </p>
          <p className="mt-2 text-[11px] text-foreground-muted">{stateLabel}</p>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={onOpenInPrd}>
            {state === 'missing' ? 'Open Spec' : 'Open in Spec →'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
export interface TaskGenerationReviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onReviewCriteria: () => void
  onContinue: () => void
}

export function TaskGenerationReviewDialog({
  open,
  onOpenChange,
  onReviewCriteria,
  onContinue,
}: TaskGenerationReviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[420px]">
        <DialogHeader>
          <DialogTitle>Review source changes before generating tasks</DialogTitle>
          <DialogDescription>
            The Spec changed after these acceptance criteria were prepared.
          </DialogDescription>
        </DialogHeader>
        <p className="text-[12px] leading-[19px] text-foreground-secondary">
          You can review the affected criteria first, or continue with the current committed
          artifact. Incomplete coverage remains visible and does not block generation.
        </p>
        <DialogFooter>
          <Button variant="secondary" onClick={onReviewCriteria}>
            Review criteria
          </Button>
          <Button onClick={onContinue}>Continue anyway</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
