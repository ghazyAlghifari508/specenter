import { useMemo, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import {
  getActivePhaseId,
  getGroupLabel,
  getKanbanGroups,
  getTaskPhases,
  getTasksByPhase,
  type TaskKanbanGroupBy,
} from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskPriorityIndicator } from './task-priority-indicator'

export function TaskKanbanView() {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  const [groupBy, setGroupBy] = useState<TaskKanbanGroupBy>('status')
  const phaseId = useTaskWorkspaceStore((state) => state.phaseId)

  const groups = useMemo(() => {
    if (!workspace) return []
    const phases = getTaskPhases(workspace)
    return getKanbanGroups(
      getTasksByPhase(workspace.tasks, phases, getActivePhaseId(phases, phaseId)),
      workspace.kanbanOrder,
      groupBy,
    )
  }, [workspace, groupBy, phaseId])

  if (!workspace) return null

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3 py-3 lg:px-5">
      <div className="mb-2 flex shrink-0 items-center justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Group tasks by ${groupBy}`}
            className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-border px-2 text-[11px] text-foreground-secondary hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            Group by: {groupBy === 'status' ? 'Status' : 'Priority'}
            <ChevronDown className="size-3" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setGroupBy('status')}>
              {groupBy === 'status' ? <Check className="size-3.5" aria-hidden="true" /> : null}
              Status
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setGroupBy('priority')}>
              {groupBy === 'priority' ? <Check className="size-3.5" aria-hidden="true" /> : null}
              Priority
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 gap-3 overflow-x-auto overflow-y-hidden pb-1">
        {groups.map((group) => (
          <section
            key={group.id}
            aria-label={`${group.label} tasks`}
            className="flex min-h-0 w-[280px] min-w-[260px] flex-1 flex-col"
          >
            <header className="mb-2 flex shrink-0 items-center justify-between px-1">
              <h2 className="text-[12px] font-medium text-foreground">{group.label}</h2>
              <span className="text-[10px] tabular-nums text-foreground-muted">
                {group.tasks.length}
              </span>
            </header>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto rounded-[8px] bg-surface-hover/45 p-1.5">
              {group.tasks.length === 0 ? (
                <p className="px-2 py-3 text-[11px] text-foreground-muted">No tasks</p>
              ) : null}
              {group.tasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => selectTask(task.id)}
                  aria-pressed={workspace.selectedTaskId === task.id}
                  aria-label={`View ${task.displayId} ${task.title}, ${task.status}`}
                  className={cn(
                    'w-full rounded-[8px] border border-border bg-surface p-2.5 text-left transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-accent',
                    workspace.selectedTaskId === task.id && 'border-foreground-muted',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-foreground-muted">
                      {task.displayId}
                    </span>
                    <TaskPriorityIndicator priority={task.priority} />
                  </div>
                  <h3 className="mt-1.5 line-clamp-2 text-[12px] font-medium leading-[17px] text-foreground">
                    {task.title}
                  </h3>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-foreground-muted">
                    <span className="truncate">{getGroupLabel(task.groupId)}</span>
                    {groupBy === 'priority' ? (
                      <span className="shrink-0">{task.status}</span>
                    ) : null}
                    {task.reviewState.required ? (
                      <span className="shrink-0 text-warning-text">Needs review</span>
                    ) : null}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
