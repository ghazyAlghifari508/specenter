import type { ImplementationStatusCounts, ImplementationTask } from '@/schemas/task'

export interface TaskProgressSnapshot {
  total: number
  todo: number
  inProgress: number
  inReview: number
  done: number
  needsReview: number
  doneAndNeedsReview: number
  /** Whole percentage, derived only from committed task statuses. */
  percent: number
}

/**
 * One deterministic selector for every view. Filters, viewport state and
 * collapsed presentation never change the denominator.
 */
export function computeImplementationProgress(
  tasks: readonly ImplementationTask[],
): TaskProgressSnapshot {
  let todo = 0
  let inProgress = 0
  let inReview = 0
  let done = 0
  let needsReview = 0
  let doneAndNeedsReview = 0

  for (const task of tasks) {
    switch (task.status) {
      case 'To do':
        todo += 1
        break
      case 'In progress':
        inProgress += 1
        break
      case 'In review':
        inReview += 1
        break
      case 'Done':
        done += 1
        break
    }
    if (task.reviewState.required) {
      needsReview += 1
      if (task.status === 'Done') {
        doneAndNeedsReview += 1
      }
    }
  }

  const total = tasks.length
  return {
    total,
    todo,
    inProgress,
    inReview,
    done,
    needsReview,
    doneAndNeedsReview,
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
  }
}

export function getStatusCounts(tasks: readonly ImplementationTask[]): ImplementationStatusCounts {
  const progress = computeImplementationProgress(tasks)
  return {
    'To do': progress.todo,
    'In progress': progress.inProgress,
    'In review': progress.inReview,
    Done: progress.done,
  }
}
