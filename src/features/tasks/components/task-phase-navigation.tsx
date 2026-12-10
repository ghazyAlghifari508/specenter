import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { getActivePhaseId, getTaskPhases, resolveTaskPhase } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

/**
 * Shared phase scope for List and Kanban (R38.19 §9–12). Phases come from the
 * canonical R38.17 metadata (legacy workspaces derive them from task groups);
 * phases without tasks are never offered. Canvas ignores this selection.
 */
export function TaskPhaseNavigation() {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const phaseId = useTaskWorkspaceStore((state) => state.phaseId)
  const setPhaseId = useTaskWorkspaceStore((state) => state.setPhaseId)

  const phases = useMemo(() => {
    if (!workspace) return []
    const all = getTaskPhases(workspace)
    const populated = new Set(
      workspace.tasks.map((task) => resolveTaskPhase(task, all)?.id).filter(Boolean),
    )
    return all.filter((phase) => populated.has(phase.id))
  }, [workspace])

  if (!workspace || phases.length === 0) return null

  const activePhaseId = getActivePhaseId(phases, phaseId)
  const options: Array<{ id: string | null; label: string }> = [
    { id: null, label: 'All phases' },
    ...phases.map((phase) => ({ id: phase.id, label: phase.title })),
  ]

  return (
    <nav
      aria-label="Implementation phases"
      className="task-list-scroll flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-border bg-surface px-3 py-2 lg:px-5"
    >
      {options.map((option) => {
        const active = option.id === activePhaseId
        return (
          <button
            key={option.id ?? 'all-phases'}
            type="button"
            aria-current={active ? 'true' : undefined}
            onClick={() => setPhaseId(option.id)}
            className={cn(
              'inline-flex h-8 shrink-0 items-center rounded-[8px] px-3.5 text-[14px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent',
              active
                ? 'bg-surface-selected font-medium text-foreground'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </nav>
  )
}
