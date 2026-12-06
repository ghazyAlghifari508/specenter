import { Filter, LayoutGrid, ListOrdered, Search, Waypoints, X } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { getButtonClassName } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import type { TaskImplementationStatus, TaskPriority, TaskViewId } from '@/schemas/task'
import { getGroupOptions, getGroupLabel } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskProgressIndicator } from './task-progress-indicator'

const VIEW_TABS: Array<{ id: TaskViewId; label: string; icon: typeof LayoutGrid }> = [
  { id: 'canvas', label: 'Canvas', icon: Waypoints },
  { id: 'list', label: 'List', icon: ListOrdered },
  { id: 'kanban', label: 'Kanban', icon: LayoutGrid },
]
const STATUSES: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']
const PRIORITIES: TaskPriority[] = ['high', 'medium', 'low']

export function TaskWorkspaceToolbar() {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const setActiveView = useTaskWorkspaceStore((state) => state.setActiveView)
  const setSearch = useTaskWorkspaceStore((state) => state.setSearch)
  const setFilter = useTaskWorkspaceStore((state) => state.setFilter)

  if (!workspace) return null
  const groups = getGroupOptions(workspace.tasks)
  const hasFilter =
    workspace.filters.status !== null ||
    Boolean(workspace.filters.priority) ||
    workspace.filters.groupId !== null ||
    workspace.filters.needsReview ||
    workspace.filters.unfinishedPrerequisites

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2 lg:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <div
          role="tablist"
          aria-label="Task views"
          className="flex shrink-0 rounded-[8px] border border-border bg-surface-hover p-0.5"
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
                  'inline-flex h-[29px] items-center gap-1.5 rounded-[6px] px-2 text-[11px] transition-colors sm:px-2.5 sm:text-[12px]',
                  active
                    ? 'bg-surface-elevated text-foreground shadow-sm'
                    : 'text-foreground-secondary hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
        {workspace.activeView !== 'canvas' ? (
          <>
            <div className="relative min-w-[120px] max-w-[230px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-foreground-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={workspace.search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks"
                aria-label="Search tasks"
                className="h-[32px] w-full rounded-[6px] border border-border bg-surface-elevated pr-7 pl-8 text-[11px] text-foreground outline-none placeholder:text-foreground-muted focus:border-accent sm:text-[12px]"
              />
              {workspace.search ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-foreground-muted hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger
                className={getButtonClassName({
                  variant: 'secondary',
                  size: 'sm',
                  className: cn(
                    'h-8 shrink-0 gap-1.5 px-2 text-[11px]',
                    hasFilter && 'border-foreground-muted',
                  ),
                })}
              >
                <Filter className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Filter</span>
                {hasFilter ? <span className="text-[10px] font-medium">On</span> : null}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[220px]">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Status</DropdownMenuLabel>
                  {STATUSES.map((status) => (
                    <DropdownMenuCheckboxItem
                      key={status}
                      checked={workspace.filters.status === status}
                      onCheckedChange={(checked) => setFilter('status', checked ? status : null)}
                    >
                      {status}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Priority</DropdownMenuLabel>
                  {PRIORITIES.map((priority) => (
                    <DropdownMenuCheckboxItem
                      key={priority}
                      checked={workspace.filters.priority === priority}
                      onCheckedChange={(checked) =>
                        setFilter('priority', checked ? priority : null)
                      }
                    >
                      {priority.replace(/^./, (letter) => letter.toUpperCase())}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Phase</DropdownMenuLabel>
                  <DropdownMenuCheckboxItem
                    checked={workspace.filters.groupId === null}
                    onCheckedChange={() => setFilter('groupId', null)}
                  >
                    All phases
                  </DropdownMenuCheckboxItem>
                  {groups.map((groupId) => (
                    <DropdownMenuCheckboxItem
                      key={groupId}
                      checked={workspace.filters.groupId === groupId}
                      onCheckedChange={(checked) => setFilter('groupId', checked ? groupId : null)}
                    >
                      {getGroupLabel(groupId)}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  checked={workspace.filters.needsReview}
                  onCheckedChange={(checked) => setFilter('needsReview', checked)}
                >
                  Needs review
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={workspace.filters.unfinishedPrerequisites}
                  onCheckedChange={(checked) => setFilter('unfinishedPrerequisites', checked)}
                >
                  Unfinished prerequisites
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : null}
        <TaskProgressIndicator />
      </div>
    </div>
  )
}
