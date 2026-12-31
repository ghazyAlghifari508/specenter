import { Columns3, Layers, Workflow } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { TaskViewId } from '@/schemas/task'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskProgressIndicator } from './task-progress-indicator'
import { TaskPhaseNavigation } from './task-phase-navigation'

const VIEW_TABS: Array<{ id: TaskViewId; label: string; icon: typeof Layers }> = [
  { id: 'phases', label: 'Phases', icon: Layers },
  { id: 'canvas', label: 'Map', icon: Workflow },
  { id: 'kanban', label: 'Board', icon: Columns3 },
]

export function TaskWorkspaceToolbar() {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const setActiveView = useTaskWorkspaceStore((state) => state.setActiveView)

  if (!workspace) return null

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2 lg:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <div
          role="tablist"
          aria-label="Build views"
          className="flex shrink-0 rounded-[8px] border border-border bg-surface-hover p-0.5 dark:bg-surface-subtle"
        >
          {VIEW_TABS.map((tab) => {
            const Icon = tab.icon
            const active = workspace.activeView === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveView(tab.id)}
                className={cn(
                  'inline-flex h-[29px] items-center gap-1.5 rounded-[6px] px-2 text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-accent sm:px-2.5 sm:text-[12px]',
                  active
                    ? 'bg-surface-elevated text-foreground shadow-sm dark:bg-surface-selected'
                    : 'text-foreground-secondary hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            )
          })}
        </div>
        <TaskPhaseNavigation />
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
        <TaskProgressIndicator />
      </div>
    </div>
  )
}
