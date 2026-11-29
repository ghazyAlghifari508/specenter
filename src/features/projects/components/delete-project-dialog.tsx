import { AlertCircle } from 'lucide-react'
import { useState } from 'react'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import type { ProjectRecord } from '@/schemas/project'

interface DeleteProjectDialogBodyProps {
  project: ProjectRecord
  isPending: boolean
  onCancel: () => void
  onConfirmDelete: (projectId: string) => Promise<boolean>
}

function DeleteProjectDialogBody({
  project,
  isPending,
  onCancel,
  onConfirmDelete,
}: DeleteProjectDialogBodyProps) {
  const [hasError, setHasError] = useState(false)

  async function handleConfirm() {
    if (isPending) {
      return
    }
    setHasError(false)
    const ok = await onConfirmDelete(project.id)
    if (!ok) {
      setHasError(true)
    }
  }

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete project?</AlertDialogTitle>
        <AlertDialogDescription>
          {project.name} and its planning documents will be permanently deleted.
          <br />
          <br />
          This action cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>

      {hasError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[8px] border border-danger/35 bg-danger-subtle/60 px-3 py-2.5 text-[12.5px] font-medium text-danger-text dark:bg-danger/15"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>Couldn&apos;t delete project. Please try again.</span>
        </div>
      ) : null}

      <AlertDialogFooter>
        <Button type="button" variant="secondary" size="sm" disabled={isPending} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          variant={hasError ? 'secondary' : 'destructive'}
          size="sm"
          loading={isPending}
          disabled={isPending}
          onClick={() => void handleConfirm()}
        >
          {isPending ? 'Deleting...' : hasError ? 'Retry' : 'Delete'}
        </Button>
      </AlertDialogFooter>
    </>
  )
}

interface DeleteProjectDialogProps {
  project: ProjectRecord | null
  open: boolean
  isPending: boolean
  onOpenChange: (open: boolean) => void
  onConfirmDelete: (projectId: string) => Promise<boolean>
}

export function DeleteProjectDialog({
  project,
  open,
  isPending,
  onOpenChange,
  onConfirmDelete,
}: DeleteProjectDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isPending) {
          return
        }
        onOpenChange(nextOpen)
      }}
    >
      <AlertDialogContent>
        {project ? (
          <DeleteProjectDialogBody
            key={project.id}
            project={project}
            isPending={isPending}
            onCancel={() => onOpenChange(false)}
            onConfirmDelete={onConfirmDelete}
          />
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  )
}
