import { useState } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/cn'
import { setTaskPrerequisites } from '../domain/task-commands'
import { getInvalidPrerequisiteChoices } from '../domain/dependency-validation'
import { getPrerequisiteOptions } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface PrerequisiteDialogProps {
  open: boolean
  taskId: string | null
  onOpenChange: (open: boolean) => void
}

export function PrerequisiteDialog({ open, taskId, onOpenChange }: PrerequisiteDialogProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const [selected, setSelected] = useState<string[]>(() => {
    const task = taskId ? workspace?.tasks.find((item) => item.id === taskId) : undefined
    return task ? [...task.prerequisiteTaskIds] : []
  })
  const [error, setError] = useState<string | null>(null)

  if (!workspace || !taskId) {
    return null
  }
  const task = workspace.tasks.find((item) => item.id === taskId)
  if (!task) {
    return null
  }
  const options = getPrerequisiteOptions(workspace, taskId)
  const byId = new Map(workspace.tasks.map((item) => [item.id, item]))
  const availableIds = new Set(options.map((option) => option.id))
  const unavailable = [...getInvalidPrerequisiteChoices(workspace.tasks, taskId)].filter(
    ([id]) => id !== taskId && !availableIds.has(id),
  )

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function save() {
    const ok = runCommand('Edit prerequisites', (current) =>
      setTaskPrerequisites(current, task!.id, selected),
    )
    if (!ok) {
      setError('Those prerequisites would create an invalid dependency graph.')
      return
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[520px]">
        <DialogHeader>
          <DialogTitle>Prerequisites for {task.displayId}</DialogTitle>
          <DialogDescription>
            Select the tasks that must be completed before this task. Cycles and missing tasks are
            rejected.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[320px] overflow-y-auto rounded-[8px] border border-border">
          {options.length === 0 ? (
            <p className="px-3 py-6 text-center text-[12px] text-foreground-muted">
              No other tasks are available.
            </p>
          ) : (
            options.map((option) => {
              const checked = selected.includes(option.id)
              const unfinished = option.status !== 'Done'
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggle(option.id)}
                  className={cn(
                    'flex w-full items-center gap-2 border-b border-border-subtle px-3 py-2 text-left last:border-b-0 hover:bg-surface-hover',
                    checked && 'bg-accent-subtle/60',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center rounded-[4px] border',
                      checked
                        ? 'border-accent bg-accent text-accent-foreground'
                        : 'border-border-strong',
                    )}
                  >
                    {checked ? <Check className="size-3" aria-hidden="true" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] text-foreground">
                      {option.displayId} — {option.title}
                    </span>
                    <span className="block text-[10px] text-foreground-muted">{option.status}</span>
                  </span>
                  {unfinished ? (
                    <AlertTriangle
                      className="size-3.5 shrink-0 text-warning-text"
                      aria-label="Not done yet"
                    />
                  ) : null}
                </button>
              )
            })
          )}
        </div>
        {unavailable.length > 0 ? (
          <div className="space-y-1 rounded-[8px] border border-border-subtle bg-surface-hover p-2.5">
            <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
              Unavailable choices
            </p>
            {unavailable.map(([id, reason]) => (
              <p key={id} className="text-[11px] text-foreground-muted">
                <span className="text-foreground-secondary">
                  {byId.get(id)?.displayId ?? id} — {byId.get(id)?.title ?? 'Missing task'}
                </span>
                : {reason}
              </p>
            ))}
          </div>
        ) : null}
        {selected.length > 0 ? (
          <p className="text-[11px] text-foreground-muted">
            {selected.length} selected —{' '}
            {selected
              .map((id) => byId.get(id)?.displayId ?? id)
              .slice(0, 6)
              .join(', ')}
          </p>
        ) : null}
        {error ? <p className="text-[12px] text-danger-text">{error}</p> : null}
        <DialogFooter>
          <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button size="sm" onClick={save}>
            Save prerequisites
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
