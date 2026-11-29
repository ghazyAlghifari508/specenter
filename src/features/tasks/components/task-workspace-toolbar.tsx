import {
  Bot,
  ChevronDown,
  CirclePlus,
  Filter,
  LayoutGrid,
  ListOrdered,
  RotateCcw,
  Search,
  Sparkles,
  Terminal,
  Waypoints,
  X,
} from 'lucide-react'
import { Button, getButtonClassName, IconButton } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import type { TaskImplementationStatus, TaskViewId } from '@/schemas/task'
import { getGroupOptions, getGroupLabel, getProgressSummary } from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'

export interface TaskWorkspaceToolbarProps {
  onAddTask: () => void
  onSimulateCli: (scenario?: 'failure' | 'warning' | 'duplicate' | 'obsolete') => void
}

const VIEW_TABS: Array<{ id: TaskViewId; label: string; icon: typeof LayoutGrid }> = [
  { id: 'canvas', label: 'Canvas', icon: Waypoints },
  { id: 'list', label: 'List', icon: ListOrdered },
  { id: 'kanban', label: 'Kanban', icon: LayoutGrid },
]

const STATUSES: TaskImplementationStatus[] = ['To do', 'In progress', 'In review', 'Done']

export function TaskWorkspaceToolbar({ onAddTask, onSimulateCli }: TaskWorkspaceToolbarProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const history = useTaskWorkspaceStore((state) => state.history)
  const setActiveView = useTaskWorkspaceStore((state) => state.setActiveView)
  const setSearch = useTaskWorkspaceStore((state) => state.setSearch)
  const setFilter = useTaskWorkspaceStore((state) => state.setFilter)
  const undo = useTaskWorkspaceStore((state) => state.undo)
  const autoLayout = useTaskWorkspaceStore((state) => state.autoLayout)
  const assistantOpen = useTaskWorkspaceStore((state) => state.assistantOpen)
  const setAssistantOpen = useTaskWorkspaceStore((state) => state.setAssistantOpen)
  const cliBusy = useTaskWorkspaceStore((state) => state.cliBusy)
  const cliStatus = workspace?.cli.status ?? 'disconnected'

  if (!workspace) {
    return null
  }
  const progress = getProgressSummary(workspace.tasks)
  const groups = getGroupOptions(workspace.tasks)
  const hasFilter =
    workspace.filters.status !== null ||
    workspace.filters.groupId !== null ||
    workspace.filters.needsReview ||
    workspace.filters.unfinishedPrerequisites

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-border bg-surface px-3 py-2 lg:flex-row lg:items-center lg:gap-3 lg:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <span className="hidden items-center gap-1 text-[12px] font-medium text-foreground sm:inline-flex">
          Tasks
          <span className="font-mono text-[10px] text-foreground-muted">
            {workspace.tasks.length}
          </span>
        </span>
        <div
          role="tablist"
          aria-label="Task views"
          className="flex rounded-[8px] border border-border bg-surface-hover p-0.5"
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
                  'inline-flex h-[30px] items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] transition-colors',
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
        <div className="relative min-w-0 flex-1 lg:w-[220px] lg:flex-none">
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
            className="h-[34px] w-full rounded-[6px] border border-border bg-surface-elevated pr-7 pl-8 text-[12px] text-foreground outline-none placeholder:text-foreground-muted focus:border-accent"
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
              className: cn('gap-1.5', hasFilter && 'border-accent text-accent-text'),
            })}
          >
            <Filter className="size-3.5" aria-hidden="true" />
            Filter
            {hasFilter ? (
              <span className="rounded-full border border-accent/40 px-1 text-[9px] text-accent-text">
                On
              </span>
            ) : null}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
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
            <DropdownMenuSeparator />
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
      </div>

      <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" aria-label="Implementation progress">
          <span className="text-[11px] text-foreground-muted">Progress</span>
          <div className="h-1.5 w-[90px] overflow-hidden rounded-full bg-surface-hover">
            <div
              className="h-full rounded-full bg-success transition-[width] duration-200"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <span className="font-mono text-[11px] text-foreground-secondary">
            {progress.percent}%
          </span>
          <span className="font-mono text-[10px] text-foreground-muted">
            {progress.done}/{progress.total} done
          </span>
          {progress.needsReview > 0 ? (
            <span className="rounded-full border border-warning/30 bg-warning-subtle px-1.5 py-0.5 text-[10px] text-warning-text">
              {progress.needsReview} to review
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {workspace.activeView === 'canvas' ? (
            <>
              <IconButton
                label="Undo"
                size={34}
                tone="ghost"
                disabled={history.cursor === 0}
                onClick={undo}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
              </IconButton>
              <Button variant="secondary" size="sm" className="gap-1.5" onClick={autoLayout}>
                <Sparkles className="size-3.5" aria-hidden="true" />
                Auto layout
              </Button>
            </>
          ) : null}
          <Button variant="secondary" size="sm" className="gap-1.5" onClick={onAddTask}>
            <CirclePlus className="size-3.5" aria-hidden="true" />
            Add task
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              className={getButtonClassName({
                variant: 'secondary',
                size: 'sm',
                className: 'gap-1.5',
              })}
            >
              <Terminal className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Implementation</span>
              <ChevronDown className="size-3" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>CLI status · {cliStatus}</DropdownMenuLabel>
              <DropdownMenuItem disabled={cliBusy} onClick={() => onSimulateCli()}>
                Check for status updates
              </DropdownMenuItem>
              <DropdownMenuItem disabled={cliBusy} onClick={() => onSimulateCli('warning')}>
                Simulate Done with unfinished prerequisites
              </DropdownMenuItem>
              <DropdownMenuItem disabled={cliBusy} onClick={() => onSimulateCli('duplicate')}>
                Simulate duplicate event
              </DropdownMenuItem>
              <DropdownMenuItem disabled={cliBusy} onClick={() => onSimulateCli('obsolete')}>
                Simulate obsolete event
              </DropdownMenuItem>
              <DropdownMenuItem disabled={cliBusy} onClick={() => onSimulateCli('failure')}>
                Simulate stream failure
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant={assistantOpen ? 'primary' : 'secondary'}
            size="sm"
            className="gap-1.5"
            onClick={() => setAssistantOpen(!assistantOpen)}
          >
            <Bot className="size-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Task assistant</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
