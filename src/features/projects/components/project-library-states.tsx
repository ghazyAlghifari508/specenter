import { Link } from '@tanstack/react-router'
import { AlertCircle, Plus } from 'lucide-react'
import { Button, getButtonClassName } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/loading'

export function EmptyProjectLibraryState() {
  return (
    <EmptyState
      className="min-h-[460px] py-10"
      title="No projects yet"
      description="Create a project to start planning your software."
      action={
        <Link to="/projects/new" className={getButtonClassName({ variant: 'primary', size: 'md' })}>
          <Plus className="size-4" aria-hidden="true" />
          <span>Create project</span>
        </Link>
      }
    />
  )
}

export function EmptyArchiveState() {
  return (
    <EmptyState
      className="min-h-[460px] py-10"
      title="No archived projects"
      description="Projects you archive will appear here."
    />
  )
}

export function NoSearchResultsState({ onClearSearch }: { onClearSearch: () => void }) {
  return (
    <EmptyState
      className="min-h-[460px] py-10"
      title="No matching projects"
      description="Try another search or clear your search."
      action={
        <Button type="button" variant="secondary" size="sm" onClick={onClearSearch}>
          Clear search
        </Button>
      }
    />
  )
}

export function ProjectLibraryErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex min-h-[460px] flex-col items-center justify-center gap-3 py-10 text-center"
    >
      <div className="flex size-10 items-center justify-center rounded-full bg-danger-subtle text-danger-text dark:bg-danger/15">
        <AlertCircle className="size-5" aria-hidden="true" />
      </div>
      <h2 className="text-[18px] font-medium tracking-[-0.01em] text-foreground">
        Couldn&apos;t load your projects
      </h2>
      <p className="text-[14px] text-foreground-secondary">Please try again.</p>
      <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}

export function ProjectSkeletonGrid() {
  return (
    <div
      aria-label="Loading projects"
      aria-busy="true"
      className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="flex flex-col gap-1.5 rounded-[12px] border border-border-subtle bg-surface p-2.5 dark:bg-[#1C1C1C]"
        >
          <div className="flex flex-col gap-2 rounded-[8px] bg-[#FAF9F7] p-2.5 dark:bg-[#181818]">
            <Skeleton className="h-[156px] w-full rounded-[8px]" />
            <div className="grid grid-cols-[1.13fr_1fr] gap-2">
              <Skeleton className="h-[76px] w-full rounded-[6px]" />
              <Skeleton className="h-[76px] w-full rounded-[6px]" />
            </div>
          </div>
          <div className="flex h-[44px] items-center justify-between gap-3 rounded-[8px] border border-border-subtle bg-surface px-3 dark:bg-[#1C1C1C]">
            <Skeleton className="h-3 w-[104px] rounded-[4px]" />
            <Skeleton className="h-2.5 w-[64px] rounded-[4px]" />
          </div>
        </div>
      ))}
    </div>
  )
}
