import { getProgressSummary } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export function TaskProgressIndicator() {
  const tasks = useTaskWorkspaceStore((state) => state.workspace?.tasks ?? [])
  const progress = getProgressSummary(tasks)

  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-label={`${progress.done} of ${progress.total} tasks completed`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        className="h-1 w-[92px] min-w-12 max-w-[96px] shrink overflow-hidden rounded-full bg-surface-hover"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <span className="shrink-0 whitespace-nowrap text-[12px] tabular-nums text-foreground-secondary">
        {progress.done}/{progress.total}
      </span>
    </div>
  )
}
