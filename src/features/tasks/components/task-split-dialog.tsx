import { useState } from 'react'
import { Plus, Split, Trash2 } from 'lucide-react'
import { Button, IconButton } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { splitTask, type SplitReplacement } from '../domain/task-commands'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface TaskSplitDialogProps {
  open: boolean
  taskId: string | null
  onOpenChange: (open: boolean) => void
}

interface ReplacementDraft extends SplitReplacement {
  scopeText: string
  verificationText: string
}

const INPUT =
  'w-full rounded-[6px] border border-border-strong bg-surface px-2.5 py-2 text-[12px] text-foreground outline-none placeholder:text-foreground-muted focus:border-accent'

function emptyReplacement(): ReplacementDraft {
  return {
    title: '',
    description: '',
    implementationScope: [],
    verificationRequirements: [],
    scopeText: '',
    verificationText: '',
  }
}

export function TaskSplitDialog({ open, taskId, onOpenChange }: TaskSplitDialogProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const [arrangement, setArrangement] = useState<'sequential' | 'independent'>('sequential')
  const [replacements, setReplacements] = useState<ReplacementDraft[]>(() => [
    emptyReplacement(),
    emptyReplacement(),
  ])
  const [error, setError] = useState<string | null>(null)

  if (!workspace || !taskId) {
    return null
  }
  const task = workspace.tasks.find((item) => item.id === taskId)
  if (!task) {
    return null
  }
  const dependents = workspace.tasks.filter((item) => item.prerequisiteTaskIds.includes(taskId))

  function update(index: number, patch: Partial<ReplacementDraft>) {
    setReplacements((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    )
  }

  function save() {
    const cleaned = replacements
      .map((item) => ({
        ...item,
        title: item.title.trim(),
        description: item.description.trim(),
        implementationScope: item.scopeText
          .split('\n')
          .map((value) => value.trim())
          .filter(Boolean),
        verificationRequirements: item.verificationText
          .split('\n')
          .map((value) => value.trim())
          .filter(Boolean),
      }))
      .filter((item) => item.title.length > 0)
    if (cleaned.length < 2) {
      setError('Define at least two replacement tasks with meaningful titles.')
      return
    }
    const ok = runCommand('Split task', (current) =>
      splitTask(current, taskId!, cleaned, undefined, arrangement),
    )
    if (!ok) {
      setError('The split could not be committed without creating an invalid graph.')
      return
    }
    setError(null)
    setReplacements([emptyReplacement(), emptyReplacement()])
    setArrangement('sequential')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[640px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Split className="size-4 text-accent-text" aria-hidden="true" />
            Split {task.displayId} — {task.title}
          </DialogTitle>
          <DialogDescription>
            Define the replacement tasks. Source references are preserved; the original record
            remains available in history.
          </DialogDescription>
        </DialogHeader>

        <label className="block text-[11px] font-medium text-foreground-secondary">
          Dependency arrangement
          <select
            value={arrangement}
            onChange={(event) =>
              setArrangement(event.target.value === 'independent' ? 'independent' : 'sequential')
            }
            className={`mt-1 ${INPUT}`}
          >
            <option value="sequential">
              Sequential — each replacement depends on the previous one
            </option>
            <option value="independent">
              Independent — every replacement inherits the original prerequisites
            </option>
          </select>
        </label>

        <div className="space-y-3">
          {replacements.map((replacement, index) => (
            <section
              key={index}
              className="rounded-[8px] border border-border bg-surface p-3"
              aria-label={`Replacement ${index + 1}`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
                  Replacement {index + 1}
                </h3>
                {replacements.length > 2 ? (
                  <IconButton
                    label={`Remove replacement ${index + 1}`}
                    size={26}
                    tone="ghost"
                    onClick={() =>
                      setReplacements((current) =>
                        current.filter((_, itemIndex) => itemIndex !== index),
                      )
                    }
                  >
                    <Trash2 className="size-3.5 text-danger-text" aria-hidden="true" />
                  </IconButton>
                ) : null}
              </div>
              <div className="mt-2 space-y-2">
                <input
                  value={replacement.title}
                  onChange={(event) => update(index, { title: event.target.value })}
                  placeholder="Replacement task title"
                  aria-label={`Replacement ${index + 1} title`}
                  className={INPUT}
                />
                <textarea
                  value={replacement.description}
                  onChange={(event) => update(index, { description: event.target.value })}
                  placeholder="Objective"
                  aria-label={`Replacement ${index + 1} objective`}
                  rows={2}
                  className={INPUT}
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <textarea
                    value={replacement.scopeText}
                    onChange={(event) => update(index, { scopeText: event.target.value })}
                    placeholder="Implementation scope (one per line)"
                    aria-label={`Replacement ${index + 1} implementation scope`}
                    rows={3}
                    className={INPUT}
                  />
                  <textarea
                    value={replacement.verificationText}
                    onChange={(event) => update(index, { verificationText: event.target.value })}
                    placeholder="Verification (one per line)"
                    aria-label={`Replacement ${index + 1} verification requirements`}
                    rows={3}
                    className={INPUT}
                  />
                </div>
              </div>
            </section>
          ))}
        </div>

        <Button
          variant="secondary"
          size="sm"
          className="w-fit gap-1.5"
          onClick={() => setReplacements((current) => [...current, emptyReplacement()])}
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add replacement
        </Button>

        <div className="rounded-[8px] border border-border-subtle bg-surface-hover px-3 py-2 text-[11px] text-foreground-secondary">
          <p>
            {task.prerequisiteTaskIds.length} incoming prerequisite
            {task.prerequisiteTaskIds.length === 1 ? '' : 's'}
            {task.prerequisiteTaskIds.length > 0
              ? ` (${task.prerequisiteTaskIds
                  .map((id) => workspace.tasks.find((item) => item.id === id)?.displayId ?? id)
                  .join(', ')})`
              : ''}{' '}
            — {dependents.length} dependent task{dependents.length === 1 ? '' : 's'} will be rewired
            to the replacement set
            {dependents.length > 0
              ? ` (${dependents.map((dependent) => dependent.displayId).join(', ')})`
              : ''}
            .
          </p>
          <p className="mt-1 text-foreground-muted">
            Replacements start in To do. The original task is preserved in reversal history.
          </p>
        </div>

        {error ? <p className="text-[12px] text-danger-text">{error}</p> : null}

        <DialogFooter>
          <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button size="sm" onClick={save}>
            Split task
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
