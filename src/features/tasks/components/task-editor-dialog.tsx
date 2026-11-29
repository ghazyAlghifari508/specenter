import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getGroupLabel, getPrerequisiteOptions } from '../domain/task-selectors'
import { addTask, updateTask, type TaskDraft } from '../domain/task-commands'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface TaskEditorDialogProps {
  open: boolean
  taskId: string | null
  onOpenChange: (open: boolean) => void
}

const EMPTY_DRAFT: TaskDraft = {
  title: '',
  groupId: '',
  description: '',
  implementationScope: [],
  verificationRequirements: [],
  featureIds: [],
  sourceRequirementIds: [],
  sourceCriterionIds: [],
  prerequisiteTaskIds: [],
}

export function TaskEditorDialog({ open, taskId, onOpenChange }: TaskEditorDialogProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const [draft, setDraft] = useState<TaskDraft>(() => {
    const task = taskId ? workspace?.tasks.find((item) => item.id === taskId) : undefined
    return task
      ? {
          title: task.title,
          groupId: task.groupId,
          description: task.description,
          implementationScope: [...task.implementationScope],
          verificationRequirements: [...task.verificationRequirements],
          featureIds: [...task.featureIds],
          sourceRequirementIds: [...task.sourceRequirementIds],
          sourceCriterionIds: [...task.sourceCriterionIds],
          prerequisiteTaskIds: [...task.prerequisiteTaskIds],
        }
      : { ...EMPTY_DRAFT, groupId: 'foundation' }
  })
  const [error, setError] = useState<string | null>(null)

  if (!workspace) {
    return null
  }
  const groups = [...new Set(workspace.tasks.map((task) => task.groupId))]
  if (!groups.includes(draft.groupId) && draft.groupId) {
    groups.push(draft.groupId)
  }
  const linked = [
    ...draft.sourceRequirementIds.map((id) => `Requirement ${id}`),
    ...draft.sourceCriterionIds.map((id) => `AC ${id}`),
    ...draft.featureIds.map((id) => `Feature ${id}`),
  ]

  function save() {
    const next: TaskDraft = {
      ...draft,
      title: draft.title.trim(),
      groupId: draft.groupId.trim() || 'foundation',
      description: draft.description.trim(),
      implementationScope: parseLines(draft.implementationScope),
      verificationRequirements: parseLines(draft.verificationRequirements),
    }
    if (!next.title) {
      setError('Enter a task title.')
      return
    }
    const ok = taskId
      ? runCommand('Edit task', (current) => updateTask(current, taskId, next))
      : runCommand('Add task', (current) => addTask(current, next))
    if (!ok) {
      setError('The task could not be saved.')
      return
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[560px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{taskId ? 'Edit task' : 'Add task'}</DialogTitle>
          <DialogDescription>
            Planning changes update the canonical task artifact. Implementation status and source
            traceability are preserved.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <Field label="Title" htmlFor="task-title">
            <input
              id="task-title"
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              className={INPUT}
              placeholder="Implement validated transaction recording"
              autoFocus
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Implementation phase" htmlFor="task-phase">
              <select
                id="task-phase"
                value={draft.groupId}
                onChange={(event) => setDraft({ ...draft, groupId: event.target.value })}
                className={INPUT}
              >
                {groups.map((groupId) => (
                  <option key={groupId} value={groupId}>
                    {getGroupLabel(groupId)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Source links" htmlFor="task-source">
              <input
                id="task-source"
                value={linked.join(' · ') || 'None'}
                readOnly
                className={cnInput(INPUT, 'text-foreground-muted')}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="PRD requirement IDs" htmlFor="task-requirements">
              <input
                id="task-requirements"
                value={draft.sourceRequirementIds.join(', ')}
                onChange={(event) =>
                  setDraft({ ...draft, sourceRequirementIds: parseIds(event.target.value) })
                }
                placeholder="prd_section_1, ..."
                className={INPUT}
              />
            </Field>
            <Field label="Acceptance criterion IDs" htmlFor="task-criteria">
              <input
                id="task-criteria"
                value={draft.sourceCriterionIds.join(', ')}
                onChange={(event) =>
                  setDraft({ ...draft, sourceCriterionIds: parseIds(event.target.value) })
                }
                placeholder="AC-005, ..."
                className={INPUT}
              />
            </Field>
            <Field label="Feature IDs" htmlFor="task-features">
              <input
                id="task-features"
                value={draft.featureIds.join(', ')}
                onChange={(event) =>
                  setDraft({ ...draft, featureIds: parseIds(event.target.value) })
                }
                placeholder="feature_..., ..."
                className={INPUT}
              />
            </Field>
          </div>
          <Field label="Objective" htmlFor="task-objective">
            <textarea
              id="task-objective"
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              rows={3}
              className={INPUT}
              placeholder="What this task delivers"
            />
          </Field>
          <Field label="Implementation scope (one item per line)" htmlFor="task-scope">
            <textarea
              id="task-scope"
              value={draft.implementationScope.join('\n')}
              onChange={(event) =>
                setDraft({ ...draft, implementationScope: event.target.value.split('\n') })
              }
              rows={3}
              className={INPUT}
            />
          </Field>
          <Field label="Verification requirements (one item per line)" htmlFor="task-verification">
            <textarea
              id="task-verification"
              value={draft.verificationRequirements.join('\n')}
              onChange={(event) =>
                setDraft({ ...draft, verificationRequirements: event.target.value.split('\n') })
              }
              rows={3}
              className={INPUT}
            />
          </Field>
          <Field label="Prerequisites" htmlFor="task-prerequisites">
            <div
              id="task-prerequisites"
              className="max-h-28 space-y-1 overflow-y-auto rounded-[6px] border border-border-strong bg-surface p-2"
            >
              {getPrerequisiteOptions(workspace, taskId ?? '').map((task) => {
                const checked = draft.prerequisiteTaskIds.includes(task.id)
                return (
                  <label
                    key={task.id}
                    className="flex items-center gap-2 text-[11px] text-foreground-secondary"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setDraft({
                          ...draft,
                          prerequisiteTaskIds: checked
                            ? draft.prerequisiteTaskIds.filter((id) => id !== task.id)
                            : [...draft.prerequisiteTaskIds, task.id],
                        })
                      }
                    />
                    <span>
                      {task.displayId} — {task.title}
                    </span>
                  </label>
                )
              })}
            </div>
          </Field>
          {error ? <p className="text-[12px] text-danger-text">{error}</p> : null}
          <DialogFooter>
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              {taskId ? 'Save changes' : 'Add task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="mb-1 block text-[11px] font-medium text-foreground-secondary"
      >
        {label}
      </label>
      {children}
    </div>
  )
}

const INPUT =
  'w-full rounded-[6px] border border-border-strong bg-surface px-2.5 py-2 text-[12px] text-foreground outline-none placeholder:text-foreground-muted focus:border-accent'

function cnInput(base: string, extra: string) {
  return `${base} ${extra}`
}

function parseLines(lines: readonly string[]): string[] {
  return lines.map((line) => line.trim()).filter((line) => line.length > 0)
}

function parseIds(value: string): string[] {
  return [
    ...new Set(
      value
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ]
}
