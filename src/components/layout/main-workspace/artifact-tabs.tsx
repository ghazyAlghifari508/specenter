import { cn } from '@/lib/cn'

export type WorkspaceArtifactId = 'prd' | 'ac' | 'tasks'

export interface ArtifactTabsProps {
  activeArtifact: WorkspaceArtifactId
  hasAc: boolean
  acNeedsReview: boolean
  hasTasks: boolean
  tasksNeedsReview: boolean
  onSelectArtifact: (artifact: WorkspaceArtifactId) => void
  compact?: boolean
}

export function ArtifactTabs({
  activeArtifact,
  hasAc,
  acNeedsReview,
  hasTasks,
  tasksNeedsReview,
  onSelectArtifact,
  compact = false,
}: ArtifactTabsProps) {
  const tabs: Array<{
    id: WorkspaceArtifactId
    label: string
    shortLabel: string
    available: boolean
    needsReview: boolean
  }> = [
    { id: 'prd', label: 'PRD', shortLabel: 'PRD', available: true, needsReview: false },
    {
      id: 'ac',
      label: 'Acceptance Criteria',
      shortLabel: 'AC',
      available: hasAc,
      needsReview: hasAc && acNeedsReview,
    },
    {
      id: 'tasks',
      label: 'Tasks',
      shortLabel: 'Tasks',
      available: hasTasks,
      needsReview: hasTasks && tasksNeedsReview,
    },
  ]

  return (
    <nav aria-label="Workspace artifacts" className="flex items-center gap-1">
      {tabs.map((tab) => {
        const isActive = activeArtifact === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelectArtifact(tab.id)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent',
              isActive
                ? 'bg-surface-selected text-foreground'
                : tab.available
                  ? 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground'
                  : 'text-foreground-muted hover:bg-surface-hover hover:text-foreground-secondary',
            )}
          >
            <span className={compact ? '' : 'hidden lg:inline'}>{tab.label}</span>
            {!compact ? <span className="lg:hidden">{tab.shortLabel}</span> : null}
            {tab.needsReview ? (
              <span
                title="Needs review"
                className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-600 dark:text-amber-300"
              >
                Review
              </span>
            ) : null}
          </button>
        )
      })}
    </nav>
  )
}
