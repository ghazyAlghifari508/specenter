import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export interface RestoreArtifactVersionDialogProps {
  open: boolean
  versionTitle: string
  artifactName: string
  isRestoring: boolean
  errorMessage?: string | null
  consequence?: string
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

export function RestoreArtifactVersionDialog({
  open,
  versionTitle,
  artifactName,
  isRestoring,
  errorMessage,
  consequence,
  onOpenChange,
  onConfirm,
}: RestoreArtifactVersionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[420px]">
        <DialogHeader>
          <DialogTitle>Restore this version?</DialogTitle>
          <DialogDescription>
            Restore “{versionTitle}” as the current {artifactName}.
          </DialogDescription>
        </DialogHeader>
        <p className="text-[12px] leading-[19px] text-foreground-secondary">
          {consequence ?? 'Your existing current version will remain available in Version History.'}
        </p>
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
          <Button type="button" variant="primary" disabled={isRestoring} onClick={onConfirm}>
            {isRestoring ? 'Restoring…' : 'Restore'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
