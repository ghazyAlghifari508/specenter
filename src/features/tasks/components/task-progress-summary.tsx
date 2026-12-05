import { getProgressSummary } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export function TaskProgressSummary() {
  const tasks = useTaskWorkspaceStore((state) => state.workspace?.tasks ?? [])
  const progress = getProgressSummary(tasks)
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border-subtle px-3 py-2 lg:px-5">
      <span className="whitespace-nowrap text-[11px] text-foreground-secondary">
        Implementation progress
      </span>
      <div
        role="progressbar"
        aria-label="Implementation progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        className="h-1.5 min-w-12 max-w-[240px] flex-1 overflow-hidden rounded-full bg-surface-hover"
      >
        <div
          className="h-full rounded-full bg-foreground-secondary transition-[width] duration-200"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <span className="whitespace-nowrap text-[11px] tabular-nums text-foreground-muted">
        {progress.done} of {progress.total} completed
      </span>
    </div>
  )
}
