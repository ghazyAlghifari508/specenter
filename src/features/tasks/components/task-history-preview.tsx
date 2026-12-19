import { useMemo, useState, type ReactNode } from 'react'
import type { ImplementationTask, TaskVersion } from '@/schemas/task'
import { getGroupLabel } from '../domain/task-selectors'
import { computeRecommendedOrder } from '../domain/topological-order'
import { TaskPriorityIndicator } from './task-priority-indicator'

export function TaskHistoryPreview({ version }: { version: TaskVersion }) {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    () => version.tasks[0]?.id ?? null,
  )
  const orderedTasks = useMemo(() => {
    const order = computeRecommendedOrder(version.tasks)
    const byId = new Map(version.tasks.map((task) => [task.id, task]))
    return [...order.taskIds, ...order.unresolvedIds]
      .map((id) => byId.get(id))
      .filter((task): task is ImplementationTask => Boolean(task))
  }, [version.tasks])
  const groups = [...new Set(orderedTasks.map((task) => task.groupId))]
  const selectedTask = version.tasks.find((task) => task.id === selectedTaskId) ?? null
  const tasksById = new Map(version.tasks.map((task) => [task.id, task]))

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-3 py-4 lg:px-5">
        <p className="mb-3 text-[11px] text-foreground-muted">Historical build plan</p>
        {orderedTasks.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-foreground-secondary">
            This plan contains no tasks.
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {groups.map((groupId) => {
              const groupTasks = orderedTasks.filter((task) => task.groupId === groupId)
              return (
                <section key={groupId} aria-label={getGroupLabel(groupId)}>
                  <div className="mb-1.5 flex items-center justify-between px-1">
                    <h2 className="text-[12px] font-medium text-foreground-secondary">
                      {getGroupLabel(groupId)}
                    </h2>
                    <span className="text-[10px] tabular-nums text-foreground-muted">
                      {groupTasks.length}
                    </span>
                  </div>
                  <div className="divide-y divide-border-subtle border-y border-border-subtle">
                    {groupTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        aria-pressed={selectedTaskId === task.id}
                        aria-label={`${task.displayId} ${task.title}, ${task.priority ?? 'medium'} priority`}
                        onClick={() => setSelectedTaskId(task.id)}
                        className={`grid min-h-11 w-full min-w-0 grid-cols-[20px_42px_minmax(0,1fr)_auto] items-center gap-2 rounded-[6px] px-2 text-left text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                          selectedTaskId === task.id
                            ? 'bg-surface-selected'
                            : 'hover:bg-surface-hover'
                        }`}
                      >
                        <TaskPriorityIndicator priority={task.priority} />
                        <span className="font-mono text-[10px] text-foreground-muted">
                          {task.displayId}
                        </span>
                        <span className="min-w-0 truncate font-medium text-foreground">
                          {task.title}
                        </span>
                        <span className="text-[10px] capitalize text-foreground-secondary">
                          {task.priority ?? 'medium'}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </main>

      {selectedTask ? (
        <aside
          aria-label="Historical task details"
          className="min-h-0 shrink-0 border-t border-border bg-surface-subtle lg:w-[300px] lg:border-l lg:border-t-0"
        >
          <header className="border-b border-border px-4 py-3">
            <p className="font-mono text-[10px] text-foreground-muted">{selectedTask.displayId}</p>
            <h2 className="mt-0.5 text-[14px] font-semibold text-foreground">
              {selectedTask.title}
            </h2>
            <div className="mt-2 flex items-center gap-2 text-[11px] text-foreground-secondary">
              <TaskPriorityIndicator priority={selectedTask.priority} />
              <span className="capitalize">{selectedTask.priority ?? 'medium'} priority</span>
              <span aria-hidden="true">·</span>
              <span>{getGroupLabel(selectedTask.groupId)}</span>
            </div>
          </header>
          <div className="max-h-[42vh] min-h-0 space-y-4 overflow-y-auto px-4 py-4 text-[12px] leading-[18px] lg:max-h-full">
            <DetailSection title="Objective">
              <p className="text-foreground-secondary">
                {selectedTask.description || 'Not specified'}
              </p>
            </DetailSection>
            <DetailSection title="Implementation scope">
              <StringList values={selectedTask.implementationScope} empty="Not specified" />
            </DetailSection>
            <DetailSection title="Prerequisites">
              {selectedTask.prerequisiteTaskIds.length === 0 ? (
                <p className="text-foreground-muted">No prerequisites</p>
              ) : (
                <ul className="space-y-1 text-foreground-secondary">
                  {selectedTask.prerequisiteTaskIds.map((id) => {
                    const prerequisite = tasksById.get(id)
                    return (
                      <li key={id}>
                        {prerequisite
                          ? `${prerequisite.displayId} — ${prerequisite.title}`
                          : 'Prerequisite unavailable'}
                      </li>
                    )
                  })}
                </ul>
              )}
            </DetailSection>
            <DetailSection title="Related requirements">
              <StringList
                values={[
                  ...selectedTask.sourceRequirementIds.map((id) => `Requirement: ${id}`),
                  ...selectedTask.sourceCriterionIds.map((id) => `Acceptance criterion: ${id}`),
                  ...selectedTask.featureIds.map((id) => `Capability: ${id}`),
                ]}
                empty="No linked source items"
              />
            </DetailSection>
            <DetailSection title="Verification">
              <StringList values={selectedTask.verificationRequirements} empty="Not specified" />
            </DetailSection>
          </div>
        </aside>
      ) : null}
    </div>
  )
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-foreground-muted">
        {title}
      </h3>
      {children}
    </section>
  )
}

function StringList({ values, empty }: { values: readonly string[]; empty: string }) {
  return values.length === 0 ? (
    <p className="text-foreground-muted">{empty}</p>
  ) : (
    <ul className="list-disc space-y-1 pl-4 text-foreground-secondary">
      {values.map((value, index) => (
        <li key={`${value}-${index}`}>{value}</li>
      ))}
    </ul>
  )
}
