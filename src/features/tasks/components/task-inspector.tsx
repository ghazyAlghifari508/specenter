import {
  AlertTriangle,
  Copy,
  ExternalLink,
  GitBranch,
  Pencil,
  Split,
  Trash2,
  X,
} from 'lucide-react'
import { Button, IconButton } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import type { TaskImplementationStatus } from '@/schemas/task'
import { acknowledgeTaskReview, duplicateTask, setTaskStatus } from '../domain/task-commands'
import { getGroupLabel, getUnfinishedPrerequisiteIds } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface RequirementReference {
  id: string
  type: 'Requirement' | 'Acceptance criterion' | 'Feature'
}

export interface TaskInspectorProps {
  onEdit: (taskId: string) => void
  onEditWithAI: (taskId: string) => void
  onPrerequisites: (taskId: string) => void
  onSplit: (taskId: string) => void
  onDelete: (taskId: string) => void
  onNavigateRequirement: (reference: RequirementReference) => void
  onClose: () => void
}

const STATUSES: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']

export function TaskInspector({
  onEdit,
  onEditWithAI,
  onPrerequisites,
  onSplit,
  onDelete,
  onNavigateRequirement,
  onClose,
}: TaskInspectorProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  if (!workspace?.selectedTaskId) {
    return null
  }
  const task = workspace.tasks.find((item) => item.id === workspace.selectedTaskId)
  if (!task) {
    return null
  }
  const byId = new Map(workspace.tasks.map((item) => [item.id, item]))
  const unfinished = getUnfinishedPrerequisiteIds(workspace.tasks, task.id)
  const dependents = workspace.tasks.filter((item) => item.prerequisiteTaskIds.includes(task.id))
  const references: RequirementReference[] = [
    ...task.sourceRequirementIds.map((id) => ({ id, type: 'Requirement' as const })),
    ...task.sourceCriterionIds.map((id) => ({ id, type: 'Acceptance criterion' as const })),
    ...task.featureIds.map((id) => ({ id, type: 'Feature' as const })),
  ]

  return (
    <aside
      aria-label="Task details"
      className="fixed inset-0 z-40 flex h-full w-full shrink-0 flex-col overflow-hidden border-l border-border bg-surface-elevated sm:inset-y-[50px] sm:left-auto sm:right-0 sm:w-[340px] lg:static lg:inset-auto lg:z-auto lg:h-full"
    >
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <p className="font-mono text-[10px] tracking-[0.06em] text-foreground-muted">
            {task.displayId}
          </p>
          <h2 className="mt-0.5 text-[14px] font-semibold text-foreground">Task details</h2>
        </div>
        <IconButton label="Close task details" size={26} tone="ghost" onClick={onClose}>
          <X className="size-3.5" aria-hidden="true" />
        </IconButton>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <div>
          <h3 className="text-[13px] leading-[19px] font-medium text-foreground">{task.title}</h3>
          <div className="mt-2 flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                className={cn(
                  'inline-flex h-[28px] items-center gap-1.5 rounded-[6px] border border-border-strong px-2 text-[11px] text-foreground-secondary hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent',
                )}
              >
                {task.status}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {STATUSES.map((status) => (
                  <DropdownMenuItem
                    key={status}
                    onClick={() =>
                      runCommand('Change status', (current) =>
                        setTaskStatus(current, task.id, status),
                      )
                    }
                  >
                    {status}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <span className="rounded-full border border-border-subtle px-2 py-0.5 text-[10px] text-foreground-muted">
              {getGroupLabel(task.groupId)}
            </span>
          </div>
          {unfinished.length > 0 ? (
            <div className="mt-2 flex items-start gap-1.5 rounded-[8px] border border-warning/30 bg-warning-subtle px-2 py-1.5 text-[11px] text-warning-text">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {unfinished.length} prerequisite{unfinished.length === 1 ? '' : 's'} not done:{' '}
                {unfinished.map((id) => byId.get(id)?.displayId ?? id).join(', ')}
              </span>
            </div>
          ) : null}
          {task.reviewState.required ? (
            <div className="mt-2 rounded-[8px] border border-warning/30 bg-warning-subtle px-2 py-1.5 text-[11px] text-warning-text">
              <p>
                Needs review:{' '}
                {task.reviewState.reasons.join('; ') || 'Source requirements changed.'}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <button type="button" className="underline" onClick={() => onEdit(task.id)}>
                  Review task
                </button>
                <button type="button" className="underline" onClick={() => onEditWithAI(task.id)}>
                  Ask AI
                </button>
                <button
                  type="button"
                  className="underline"
                  onClick={() =>
                    runCommand('Acknowledge task review', (current) =>
                      acknowledgeTaskReview(current, task.id),
                    )
                  }
                >
                  Acknowledge review
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <InspectorSection title="Objective">
          <p className="text-[12px] leading-[18px] text-foreground-secondary">{task.description}</p>
        </InspectorSection>

        <InspectorSection title="Implementation scope">
          {task.implementationScope.length === 0 ? (
            <p className="text-[12px] text-foreground-muted">Not specified</p>
          ) : (
            <ul className="list-disc space-y-1 pl-4 text-[12px] leading-[18px] text-foreground-secondary">
              {task.implementationScope.map((item, index) => (
                <li key={`${item}-${index}`}>{item}</li>
              ))}
            </ul>
          )}
        </InspectorSection>

        <InspectorSection
          title="Prerequisites"
          action={
            <button
              type="button"
              className="text-[11px] text-accent-text hover:underline"
              onClick={() => onPrerequisites(task.id)}
            >
              Edit
            </button>
          }
        >
          {task.prerequisiteTaskIds.length === 0 ? (
            <p className="text-[12px] text-foreground-muted">No prerequisites</p>
          ) : (
            <ul className="space-y-1">
              {task.prerequisiteTaskIds.map((id) => {
                const prerequisite = byId.get(id)
                return (
                  <li key={id} className="flex items-center justify-between text-[12px]">
                    <span className="text-foreground-secondary">
                      {prerequisite?.displayId ?? id} — {prerequisite?.title ?? 'Missing task'}
                    </span>
                    <span className="text-[10px] text-foreground-muted">
                      {prerequisite?.status ?? '—'}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </InspectorSection>

        <InspectorSection title="Dependent tasks">
          {dependents.length === 0 ? (
            <p className="text-[12px] text-foreground-muted">No dependent tasks</p>
          ) : (
            <ul className="space-y-1">
              {dependents.map((dependent) => (
                <li key={dependent.id} className="text-[12px] text-foreground-secondary">
                  {dependent.displayId} — {dependent.title}
                </li>
              ))}
            </ul>
          )}
        </InspectorSection>

        <InspectorSection title="Related requirements">
          {references.length === 0 ? (
            <p className="text-[12px] text-foreground-muted">No linked source items</p>
          ) : (
            <ul className="space-y-1">
              {references.map((reference) => (
                <li key={`${reference.type}-${reference.id}`}>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-[12px] text-accent-text hover:underline"
                    onClick={() => onNavigateRequirement(reference)}
                  >
                    <span className="text-foreground-muted">{reference.type}:</span> {reference.id}
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </InspectorSection>

        <InspectorSection title="Verification requirements">
          {task.verificationRequirements.length === 0 ? (
            <p className="text-[12px] text-foreground-muted">Not specified</p>
          ) : (
            <ul className="list-disc space-y-1 pl-4 text-[12px] leading-[18px] text-foreground-secondary">
              {task.verificationRequirements.map((item, index) => (
                <li key={`${item}-${index}`}>{item}</li>
              ))}
            </ul>
          )}
        </InspectorSection>

        {task.lastStatusUpdate ? (
          <InspectorSection title="Last status update">
            <p className="text-[12px] text-foreground-secondary">
              {task.lastStatusUpdate.source === 'cli' ? 'CLI' : 'Manual'} —{' '}
              {new Date(task.lastStatusUpdate.updatedAt).toLocaleString()}
              {task.lastStatusUpdate.eventId ? ` — ${task.lastStatusUpdate.eventId}` : ''}
            </p>
          </InspectorSection>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-3">
        <Button size="sm" className="gap-1.5" onClick={() => onEdit(task.id)}>
          <Pencil className="size-3.5" aria-hidden="true" />
          Edit task
        </Button>
        <IconButton
          label="Edit prerequisites"
          size={34}
          tone="surface"
          onClick={() => onPrerequisites(task.id)}
        >
          <GitBranch className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          label="Split task with AI"
          size={34}
          tone="surface"
          onClick={() => onSplit(task.id)}
        >
          <Split className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          label="Duplicate task"
          size={34}
          tone="surface"
          onClick={() => runCommand('Duplicate task', (current) => duplicateTask(current, task.id))}
        >
          <Copy className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton label="Delete task" size={34} tone="surface" onClick={() => onDelete(task.id)}>
          <Trash2 className="size-4 text-danger-text" aria-hidden="true" />
        </IconButton>
      </footer>
    </aside>
  )
}

function InspectorSection({
  title,
  action,
  children,
}: {
  title: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section>
      <div className="mb-1.5 flex items-center justify-between">
        <h4 className="text-[11px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
          {title}
        </h4>
        {action}
      </div>
      {children}
    </section>
  )
}
