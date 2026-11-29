import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { validateProjectName, type ProjectRecord } from '@/schemas/project'

interface RenameProjectFormProps {
  project: ProjectRecord
  isPending: boolean
  onCancel: () => void
  onSubmitName: (nextName: string) => Promise<boolean>
}

function RenameProjectForm({ project, isPending, onCancel, onSubmitName }: RenameProjectFormProps) {
  const [nameInput, setNameInput] = useState(project.name)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const displayedError = validationError ?? submitError

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPending) {
      return
    }

    const check = validateProjectName(nameInput)
    if (!check.valid) {
      setValidationError(check.error)
      setSubmitError(null)
      return
    }

    setValidationError(null)
    setSubmitError(null)

    const ok = await onSubmitName(check.trimmed)
    if (!ok) {
      setSubmitError("Couldn't update project.")
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="rename-project-input" className="text-[13px] font-medium text-foreground">
          Project name
        </label>
        <input
          id="rename-project-input"
          type="text"
          value={nameInput}
          autoFocus
          disabled={isPending}
          placeholder="Enter project name"
          aria-invalid={displayedError ? 'true' : undefined}
          aria-describedby={displayedError ? 'rename-project-error' : undefined}
          onChange={(event) => {
            setNameInput(event.target.value)
            if (validationError) {
              setValidationError(null)
            }
            if (submitError) {
              setSubmitError(null)
            }
          }}
          className="h-[38px] w-full rounded-[8px] border border-border-input bg-input-bg px-3 text-[14px] text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger"
        />
        {displayedError ? (
          <p id="rename-project-error" role="alert" className="text-[12.5px] text-danger-text">
            {displayedError}
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="secondary" size="sm" disabled={isPending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={isPending} disabled={isPending}>
          {isPending ? 'Saving...' : 'Save'}
        </Button>
      </DialogFooter>
    </form>
  )
}

interface RenameProjectDialogProps {
  project: ProjectRecord | null
  open: boolean
  isPending: boolean
  onOpenChange: (open: boolean) => void
  onSubmitRename: (projectId: string, name: string) => Promise<boolean>
}

export function RenameProjectDialog({
  project,
  open,
  isPending,
  onOpenChange,
  onSubmitRename,
}: RenameProjectDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isPending) {
          return
        }
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent showCloseButton={!isPending}>
        <DialogHeader>
          <DialogTitle>Rename project</DialogTitle>
        </DialogHeader>

        {project ? (
          <RenameProjectForm
            key={project.id}
            project={project}
            isPending={isPending}
            onCancel={() => onOpenChange(false)}
            onSubmitName={(trimmedName) => onSubmitRename(project.id, trimmedName)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
