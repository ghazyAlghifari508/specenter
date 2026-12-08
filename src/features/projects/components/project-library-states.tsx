import { Link } from '@tanstack/react-router'
import { AlertCircle, Plus } from 'lucide-react'
import { Button, getButtonClassName } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'
import { ProjectEmptyArtwork } from './project-empty-artwork'

export function EmptyStateIllustration() {
  return (
    <div aria-hidden="true" className="relative h-[148px] w-[260px] shrink-0 select-none">
      <svg
        viewBox="0 0 260 148"
        fill="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <path
          d="M126 42 H154 M154 42 V108 M126 108 H154"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-accent/45"
        />
        <circle cx="126" cy="42" r="2.5" className="fill-accent" />
        <circle cx="154" cy="42" r="2.5" className="fill-accent" />
        <circle cx="154" cy="108" r="2.5" className="fill-accent" />
      </svg>

      {/* Mini PRD */}
      <div className="absolute top-[14px] left-[10px] flex h-[120px] w-[116px] flex-col gap-[7px] rounded-[8px] border border-border bg-surface p-3 dark:bg-[#1C1C1C]">
        <div className="h-[6px] w-[42px] rounded-[2px] bg-accent" />
        <div className="h-[5px] w-[84px] rounded-[2px] bg-foreground/80" />
        <div className="h-[4px] w-[72px] rounded-[2px] bg-foreground/15" />
        <div className="h-[4px] w-[88px] rounded-[2px] bg-foreground/15" />
        <div className="h-[4px] w-[64px] rounded-[2px] bg-foreground/15" />
        <div className="h-[4px] w-[78px] rounded-[2px] bg-foreground/10" />
      </div>

      {/* Mini AC */}
      <div className="absolute top-[14px] right-[10px] flex h-[54px] w-[96px] flex-col justify-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 py-2 dark:bg-[#1C1C1C]">
        <div className="flex items-center gap-1.5">
          <span className="size-2 shrink-0 rounded-[2px] bg-accent" />
          <span className="h-[4px] w-[56px] rounded-[2px] bg-foreground/20" />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="size-2 shrink-0 rounded-[2px] bg-surface-selected dark:bg-[#2A2A2A]" />
          <span className="h-[4px] w-[56px] rounded-[2px] bg-foreground/20" />
        </div>
      </div>

      {/* Mini Task Graph */}
      <div className="absolute right-[10px] bottom-[14px] flex h-[54px] w-[96px] flex-col items-center justify-between rounded-[8px] border border-border bg-surface px-2.5 py-2 dark:bg-[#1C1C1C]">
        <span className="h-[9px] w-[30px] rounded-[2px] border border-accent bg-[#E2F3F8] dark:bg-[#0D2C36]" />
        <div className="flex w-full justify-between px-1">
          <span className="h-[9px] w-[28px] rounded-[2px] border border-border bg-surface-subtle dark:bg-[#242424]" />
          <span className="h-[9px] w-[28px] rounded-[2px] border border-border bg-surface-subtle dark:bg-[#242424]" />
        </div>
      </div>
    </div>
  )
}

export function EmptyProjectLibraryState() {
  return (
    <div className="flex min-h-[460px] flex-col items-center justify-center gap-3.5 py-10 text-center">
      <ProjectEmptyArtwork />
      <h2 className="text-[18px] font-medium tracking-[-0.01em] text-foreground">
        No projects yet
      </h2>
      <p className="text-[14px] text-foreground-secondary">
        Create a project to start planning your software.
      </p>
      <Link to="/projects/new" className={getButtonClassName({ variant: 'primary', size: 'md' })}>
        <Plus className="size-4" aria-hidden="true" />
        <span>Create project</span>
      </Link>
    </div>
  )
}

export function EmptyArchiveState() {
  return (
    <div className="flex min-h-[460px] flex-col items-center justify-center gap-3.5 py-10 text-center">
      <EmptyStateIllustration />
      <h2 className="text-[18px] font-medium tracking-[-0.01em] text-foreground">
        No archived projects
      </h2>
      <p className="text-[14px] text-foreground-secondary">
        Projects you archive will appear here.
      </p>
    </div>
  )
}

export function NoSearchResultsState({ onClearSearch }: { onClearSearch: () => void }) {
  return (
    <div className="flex min-h-[460px] flex-col items-center justify-center gap-3.5 py-10 text-center">
      <EmptyStateIllustration />
      <h2 className="text-[18px] font-medium tracking-[-0.01em] text-foreground">
        No matching projects
      </h2>
      <p className="text-[14px] text-foreground-secondary">
        Try another search or clear your search.
      </p>
      <Button type="button" variant="secondary" size="sm" onClick={onClearSearch}>
        Clear search
      </Button>
    </div>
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
