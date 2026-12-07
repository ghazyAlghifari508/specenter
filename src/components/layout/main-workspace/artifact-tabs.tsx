import { FileText, ListChecks, Workflow } from 'lucide-react'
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

interface ArtifactTabDefinition {
  id: WorkspaceArtifactId
  label: string
  shortLabel: string
  icon: typeof FileText
}

const ARTIFACT_TABS: readonly ArtifactTabDefinition[] = [
  { id: 'prd', label: 'PRD', shortLabel: 'PRD', icon: FileText },
  { id: 'ac', label: 'Acceptance Criteria', shortLabel: 'AC', icon: ListChecks },
  { id: 'tasks', label: 'Tasks', shortLabel: 'Tasks', icon: Workflow },
]

export function ArtifactTabs({
  activeArtifact,
  hasAc,
  acNeedsReview,
  hasTasks,
  tasksNeedsReview,
  onSelectArtifact,
  compact = false,
}: ArtifactTabsProps) {
  const tabs = ARTIFACT_TABS.map((tab) => {
    const available = tab.id === 'prd' ? true : tab.id === 'ac' ? hasAc : hasTasks
    const needsReview =
      tab.id === 'ac'
        ? hasAc && acNeedsReview
        : tab.id === 'tasks'
          ? hasTasks && tasksNeedsReview
          : false
    return { ...tab, available, needsReview }
  })

  return (
    <nav
      aria-label="Workspace artifacts"
      className={cn(
        'flex items-center rounded-[8px] bg-surface-subtle p-1',
        compact ? 'gap-0.5' : 'gap-1',
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon
        const isActive = activeArtifact === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            aria-label={tab.needsReview ? `${tab.label}, needs review` : undefined}
            title={tab.needsReview ? 'Needs review' : undefined}
            onClick={() => onSelectArtifact(tab.id)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[14px] leading-5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent',
              isActive
                ? 'bg-surface text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05)] dark:bg-surface-selected'
                : tab.available
                  ? 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground'
                  : 'text-foreground-muted hover:bg-surface-hover hover:text-foreground-secondary',
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {compact ? (
              <span>{tab.shortLabel}</span>
            ) : (
              <>
                <span className="hidden lg:inline">{tab.label}</span>
                <span className="lg:hidden">{tab.shortLabel}</span>
              </>
            )}
          </button>
        )
      })}
    </nav>
  )
}
