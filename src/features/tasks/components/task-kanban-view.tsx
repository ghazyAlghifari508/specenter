import { AlertTriangle, ArrowRight, CheckCircle2, Sparkles } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { ImplementationTask, TaskImplementationStatus } from '@/schemas/task'
import {
  getGroupLabel,
  getProgressSummary,
  getUnfinishedPrerequisiteIds,
  getVisibleTasks,
} from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface TaskKanbanViewProps {
  onEditWithAI: (taskId: string) => void
}

const COLUMNS: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']

const COLUMN_STYLES: Record<TaskImplementationStatus, string> = {
  'To do': 'border-t-foreground-muted',
  'In progress': 'border-t-accent',
  'In review': 'border-t-warning',
  Done: 'border-t-success',
}

export function TaskKanbanView({ onEditWithAI }: TaskKanbanViewProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  if (!workspace) {
    return null
  }
  const visible = new Set(getVisibleTasks(workspace).map((task) => task.id))
  const progress = getProgressSummary(workspace.tasks)
  const byId = new Map(workspace.tasks.map((task) => [task.id, task]))
  const allDone = workspace.tasks.length > 0 && progress.done === workspace.tasks.length

  return (
    <div className="min-h-0 flex-1 overflow-hidden px-3 py-3 lg:px-5">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-foreground-secondary">
        <span>Implementation status updates arrive from the agent or CLI.</span>
        {allDone ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-success-subtle px-2 py-0.5 text-success-text">
            <CheckCircle2 className="size-3" aria-hidden="true" />
            All tasks done
          </span>
        ) : null}
      </div>
      <div className="flex h-[calc(100%-32px)] gap-3 overflow-x-auto pb-1">
        {COLUMNS.map((status) => {
          const ids = workspace.kanbanOrder[status] ?? []
          const columnTasks = ids
            .map((id) => byId.get(id))
            .filter((task): task is ImplementationTask => Boolean(task) && visible.has(task!.id))
          return (
            <section
              key={status}
              aria-label={`${status} column`}
              className={cn(
                'flex min-h-0 w-[280px] shrink-0 flex-col rounded-[10px] border border-t-2 border-border bg-surface-elevated xl:w-auto xl:flex-1',
                COLUMN_STYLES[status],
              )}
            >
              <header className="flex items-center justify-between border-b border-border-subtle px-3 py-2">
                <h2 className="text-[12px] font-semibold text-foreground">{status}</h2>
                <span className="rounded-full bg-surface-hover px-1.5 py-0.5 font-mono text-[10px] text-foreground-muted">
                  {columnTasks.length}
                </span>
              </header>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
                {columnTasks.length === 0 ? (
                  <p className="rounded-[8px] border border-dashed border-border px-3 py-6 text-center text-[11px] text-foreground-muted">
                    No tasks in this column
                  </p>
                ) : null}
                {columnTasks.map((task) => {
                  const warning = getUnfinishedPrerequisiteIds(workspace.tasks, task.id).length > 0
                  const selected = workspace.selectedTaskId === task.id
                  return (
                    <article
                      key={task.id}
                      className={cn(
                        'rounded-[8px] border border-border bg-surface p-2.5 shadow-sm transition-colors hover:border-accent/50',
                        selected && 'border-accent ring-2 ring-accent/20',
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => selectTask(task.id)}
                          aria-label={`View ${task.displayId} details`}
                          className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] text-foreground-muted">
                              {task.displayId}
                            </span>
                            {warning ? (
                              <span title="Unfinished prerequisites" className="text-warning-text">
                                <AlertTriangle
                                  className="size-3.5"
                                  aria-label="Dependency warning"
                                />
                              </span>
                            ) : null}
                            {task.reviewState.required && status === 'Done' ? (
                              <span
                                title={task.reviewState.reasons.join('; ')}
                                className="rounded-full bg-warning-subtle px-1.5 py-0.5 text-[10px] text-warning-text"
                              >
                                Needs review
                              </span>
                            ) : null}
                          </div>
                          <h3 className="mt-1 line-clamp-2 text-[12px] font-medium text-foreground">
                            {task.title}
                          </h3>
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${task.displayId} with AI`}
                          onClick={() => onEditWithAI(task.id)}
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-[6px] text-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          <Sparkles className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="mt-1.5 flex items-center gap-1 text-[10px] text-foreground-muted">
                        {getGroupLabel(task.groupId)}
                        <ArrowRight className="size-3" aria-hidden="true" />
                        {task.prerequisiteTaskIds.length} prerequisites
                      </p>
                    </article>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
