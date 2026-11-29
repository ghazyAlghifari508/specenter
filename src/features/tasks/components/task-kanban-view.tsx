import { useState } from 'react'
import { AlertTriangle, ArrowRight, CheckCircle2, GripVertical } from 'lucide-react'
import { cn } from '@/lib/cn'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ImplementationTask, TaskImplementationStatus } from '@/schemas/task'
import { duplicateTask, setTaskStatus } from '../domain/task-commands'
import {
  getGroupLabel,
  getProgressSummary,
  getUnfinishedPrerequisiteIds,
  getVisibleTasks,
} from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface TaskKanbanViewProps {
  onEditTask: (taskId: string) => void
  onEditWithAI: (taskId: string) => void
  onPrerequisites: (taskId: string) => void
  onSplitTask: (taskId: string) => void
  onDeleteTask: (taskId: string) => void
}
const COLUMNS: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']

const COLUMN_STYLES: Record<TaskImplementationStatus, string> = {
  'To do': 'border-t-foreground-muted',
  'In progress': 'border-t-accent',
  'In review': 'border-t-warning',
  Done: 'border-t-success',
}

export function TaskKanbanView({
  onEditTask,
  onEditWithAI,
  onPrerequisites,
  onSplitTask,
  onDeleteTask,
}: TaskKanbanViewProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const [dragOverStatus, setDragOverStatus] = useState<TaskImplementationStatus | null>(null)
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
        <span>Drag cards between columns to record manual status changes.</span>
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
              onDragOver={(event) => {
                event.preventDefault()
                setDragOverStatus(status)
              }}
              onDragLeave={() => setDragOverStatus(null)}
              onDrop={(event) => {
                event.preventDefault()
                setDragOverStatus(null)
                const taskId = event.dataTransfer.getData('text/task-id')
                if (!taskId) {
                  return
                }
                runCommand('Change status', (current) => setTaskStatus(current, taskId, status))
              }}
              className={cn(
                'flex min-h-0 w-[280px] shrink-0 flex-col rounded-[10px] border border-t-2 border-border bg-surface-elevated xl:w-auto xl:flex-1',
                COLUMN_STYLES[status],
                dragOverStatus === status && 'border-accent bg-accent-subtle/30',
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
                  return (
                    <article
                      key={task.id}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/task-id', task.id)
                        event.dataTransfer.effectAllowed = 'move'
                      }}
                      onClick={() => selectTask(task.id)}
                      onDoubleClick={() => onEditTask(task.id)}
                      className={cn(
                        'cursor-grab rounded-[8px] border border-border bg-surface p-2.5 shadow-sm transition-colors hover:border-accent/50 active:cursor-grabbing',
                        workspace.selectedTaskId === task.id &&
                          'border-accent ring-2 ring-accent/20',
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <GripVertical
                          className="mt-0.5 size-3.5 shrink-0 text-foreground-muted"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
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
                          <div className="mt-1.5" onClick={(event) => event.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger className="rounded-[4px] px-1.5 py-0.5 text-[10px] text-foreground-secondary hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent">
                                Actions
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => selectTask(task.id)}>
                                  View task details
                                </DropdownMenuItem>
                                <DropdownMenuLabel>Change status</DropdownMenuLabel>
                                {COLUMNS.map((nextStatus) => (
                                  <DropdownMenuItem
                                    key={nextStatus}
                                    onClick={() =>
                                      runCommand('Change status', (current) =>
                                        setTaskStatus(current, task.id, nextStatus),
                                      )
                                    }
                                  >
                                    {nextStatus}
                                  </DropdownMenuItem>
                                ))}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => onEditTask(task.id)}>
                                  Edit task
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => onEditWithAI(task.id)}>
                                  Edit with AI
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => onPrerequisites(task.id)}>
                                  Add dependency
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    runCommand('Duplicate task', (current) =>
                                      duplicateTask(current, task.id),
                                    )
                                  }
                                >
                                  Duplicate task
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => onSplitTask(task.id)}>
                                  Split task
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => onDeleteTask(task.id)}>
                                  Delete task
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          <p className="mt-1.5 flex items-center gap-1 text-[10px] text-foreground-muted">
                            {getGroupLabel(task.groupId)}
                            <ArrowRight className="size-3" aria-hidden="true" />
                            {task.prerequisiteTaskIds.length} prerequisites
                          </p>
                        </div>
                      </div>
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
