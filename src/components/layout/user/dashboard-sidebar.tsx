import { Link, useRouterState } from '@tanstack/react-router'
import { Archive, LayoutGrid, Plus, Search, X } from 'lucide-react'
import { useState } from 'react'
import { Separator } from '@/components/ui/separator'
import { ProjectLimitDialog } from '@/features/projects/components/project-limit-dialog'
import { useProjectCreationLimit } from '@/features/projects/hooks/use-project-creation-limit'
import { useProjectsQuery } from '@/features/projects/hooks/use-projects'
import { cn } from '@/lib/cn'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'
import { AccountDropdown } from './account-dropdown'
import { useDashboardState } from './dashboard-context'

interface DashboardSidebarBodyProps {
  onNavigate?: () => void
  projectService?: ProjectService
}

export function DashboardSidebarBody({ onNavigate, projectService }: DashboardSidebarBodyProps) {
  const user = useSessionStore((state) => state.user)
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const { searchQuery, setSearchQuery, clearSearch } = useDashboardState()
  const projectsQuery = useProjectsQuery(user?.id, projectService)
  const { projectLimit, isLimitReached } = useProjectCreationLimit(user?.id, projectService)
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)

  const activeCount = projectsQuery.data
    ? projectsQuery.data.filter((item) => item.lifecycle === 'active').length
    : null

  const isArchivedRoute = pathname === '/app/archived' || pathname.startsWith('/app/archived/')
  const isAllProjectsRoute = !isArchivedRoute

  return (
    <div className="flex flex-1 flex-col justify-between gap-4 px-3.5 pt-4 pb-3.5">
      <div className="flex flex-col gap-2.5">
        <div
          className={cn(
            'flex h-[34px] items-center gap-2 rounded-[8px] border bg-surface px-2.5 transition-colors dark:bg-[#1C1C1C]',
            searchQuery.trim().length > 0
              ? 'border-accent'
              : 'border-border focus-within:border-accent',
          )}
        >
          <Search className="size-4 shrink-0 text-foreground-muted" aria-hidden="true" />
          <input
            type="search"
            name="project-search"
            aria-label="Search projects"
            placeholder="Search projects"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[13px] text-foreground placeholder:text-foreground-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery.length > 0 ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={clearSearch}
              className="inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {isLimitReached && projectLimit ? (
          <button
            type="button"
            aria-disabled="true"
            onClick={() => {
              onNavigate?.()
              setLimitDialogOpen(true)
            }}
            className="flex h-[34px] w-full cursor-not-allowed items-center gap-2 rounded-[8px] px-2 text-left text-[13px] font-medium text-foreground-muted opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Plus className="size-4 shrink-0 text-foreground-muted" aria-hidden="true" />
            <span>Create project</span>
          </button>
        ) : (
          <Link
            to="/projects/new"
            onClick={onNavigate}
            className="flex h-[34px] items-center gap-2 rounded-[8px] px-2 text-[13px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Plus className="size-4 shrink-0 text-foreground-secondary" aria-hidden="true" />
            <span>Create project</span>
          </Link>
        )}

        <Separator className="my-0.5" />

        <nav aria-label="Project library" className="flex flex-col gap-1">
          <Link
            to="/app"
            aria-current={isAllProjectsRoute ? 'page' : undefined}
            onClick={onNavigate}
            className={cn(
              'flex h-[34px] items-center justify-between gap-2 rounded-[8px] px-2 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
              isAllProjectsRoute
                ? 'bg-[#E2F3F8] font-medium text-foreground dark:bg-[#0D2C36]'
                : 'font-normal text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <span className="flex items-center gap-2">
              <LayoutGrid
                className={cn(
                  'size-4 shrink-0',
                  isAllProjectsRoute ? 'text-foreground' : 'text-foreground-secondary',
                )}
                aria-hidden="true"
              />
              <span>All projects</span>
            </span>
            <span
              aria-label={
                activeCount !== null
                  ? `${activeCount} active ${activeCount === 1 ? 'project' : 'projects'}`
                  : 'Loading project count'
              }
              className={cn(
                'text-[12px] tabular-nums',
                isAllProjectsRoute ? 'text-foreground-secondary' : 'text-foreground-muted',
              )}
            >
              {activeCount !== null ? activeCount : '—'}
            </span>
          </Link>

          <Link
            to="/app/archived"
            aria-current={isArchivedRoute ? 'page' : undefined}
            onClick={onNavigate}
            className={cn(
              'flex h-[34px] items-center gap-2 rounded-[8px] px-2 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
              isArchivedRoute
                ? 'bg-[#E2F3F8] font-medium text-foreground dark:bg-[#0D2C36]'
                : 'font-normal text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <Archive
              className={cn(
                'size-4 shrink-0',
                isArchivedRoute ? 'text-foreground' : 'text-foreground-secondary',
              )}
              aria-hidden="true"
            />
            <span>Archived</span>
          </Link>
        </nav>
      </div>

      <div className="flex flex-col gap-2.5">
        <Separator className="my-0" />
        <AccountDropdown onNavigate={onNavigate} />
      </div>

      {projectLimit ? (
        <ProjectLimitDialog
          limit={projectLimit}
          open={limitDialogOpen && isLimitReached}
          onOpenChange={setLimitDialogOpen}
        />
      ) : null}
    </div>
  )
}

export function DashboardSidebar({ projectService }: { projectService?: ProjectService }) {
  return (
    <aside
      aria-label="Dashboard sidebar"
      className="hidden w-[256px] shrink-0 flex-col border-r border-border bg-background lg:sticky lg:top-[52px] lg:flex lg:h-[calc(100vh-52px)]"
    >
      <DashboardSidebarBody projectService={projectService} />
    </aside>
  )
}
