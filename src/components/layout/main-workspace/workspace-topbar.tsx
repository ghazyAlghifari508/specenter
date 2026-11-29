import { ChevronDown, SlidersHorizontal, Sparkles } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import { ArtifactTabs, type WorkspaceArtifactId } from './artifact-tabs'

export type WorkspaceSaveState = 'saved' | 'saving' | 'error' | 'offline'

export interface WorkspaceTopbarProps {
  projectName: string
  activeArtifact: WorkspaceArtifactId
  hasAc: boolean
  acNeedsReview: boolean
  hasTasks: boolean
  tasksNeedsReview: boolean
  saveState: WorkspaceSaveState
  implementationAvailable?: boolean
  implementationReasons?: string[]
  primaryActionLabel?: string
  primaryActionDisabled?: boolean
  onSelectArtifact: (artifact: WorkspaceArtifactId) => void
  onOpenProjectContext: () => void
  onNavigateFeatureCanvas: () => void
  onNavigateTechStack: () => void
  onNavigateDiscovery: () => void
  onBackToProjects: () => void
  onOpenExport: () => void
  onImplementWithAI?: () => void
  onRetrySave?: () => void
  onPrimaryAction?: () => void
  onOpenHistory?: () => void
}

function getSaveIndicatorText(state: WorkspaceSaveState): string {
  switch (state) {
    case 'saving':
      return 'Saving...'
    case 'error':
      return "Couldn't save."
    case 'offline':
      return 'Offline.'
    default:
      return 'Saved.'
  }
}

export function WorkspaceTopbar({
  projectName,
  activeArtifact,
  hasAc,
  acNeedsReview,
  hasTasks,
  tasksNeedsReview,
  saveState,
  implementationAvailable = false,
  implementationReasons = [],
  primaryActionLabel = 'Generate AC',
  primaryActionDisabled = false,
  onSelectArtifact,
  onOpenProjectContext,
  onNavigateFeatureCanvas,
  onNavigateTechStack,
  onNavigateDiscovery,
  onBackToProjects,
  onOpenExport,
  onImplementWithAI,
  onPrimaryAction,
  onRetrySave,
  onOpenHistory,
}: WorkspaceTopbarProps) {
  return (
    <header className="shrink-0 border-b border-border bg-surface">
      <div className="flex h-[50px] items-center justify-between gap-2 px-3 sm:px-4">
        {/* Left: Brand + / + Project dropdown */}
        <div className="flex min-w-0 items-center gap-2 text-[14px]">
          <button
            type="button"
            aria-label="Back to projects"
            onClick={onBackToProjects}
            className="inline-flex shrink-0 items-center gap-2 font-medium text-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <BrandMark size={22} />
            <span className="hidden sm:inline">Specenter</span>
          </button>

          <span className="text-foreground-muted" aria-hidden="true">
            /
          </span>

          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Project menu for ${projectName}`}
              className="inline-flex h-8 max-w-[160px] items-center gap-1 rounded-[7px] px-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent sm:max-w-[220px]"
            >
              <span className="truncate">{projectName}</span>
              <ChevronDown className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="bottom" align="start" sideOffset={6} className="w-[216px]">
              <DropdownMenuItem onClick={onOpenProjectContext}>Project context</DropdownMenuItem>
              <DropdownMenuItem onClick={onNavigateFeatureCanvas}>
                Open Feature Canvas
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onNavigateTechStack}>Tech stack</DropdownMenuItem>
              <DropdownMenuItem onClick={onNavigateDiscovery}>Discovery summary</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onBackToProjects}>All projects</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Center: Desktop/Tablet Artifact Tabs */}
        <div className="hidden md:flex">
          <ArtifactTabs
            activeArtifact={activeArtifact}
            hasAc={hasAc}
            acNeedsReview={acNeedsReview}
            hasTasks={hasTasks}
            tasksNeedsReview={tasksNeedsReview}
            onSelectArtifact={onSelectArtifact}
          />
        </div>

        {/* Right: Save Indicator + Export + Generate AC + Compact Mobile Menu */}
        <div className="flex shrink-0 items-center gap-2">
          <span
            data-testid="workspace-save-indicator"
            className={cn(
              'hidden text-[12px] sm:inline',
              saveState === 'error'
                ? 'font-medium text-danger-text'
                : saveState === 'offline'
                  ? 'font-medium text-amber-600 dark:text-amber-300'
                  : 'text-foreground-secondary',
            )}
          >
            {getSaveIndicatorText(saveState)}
          </span>

          {saveState === 'error' && onRetrySave ? (
            <button
              type="button"
              onClick={onRetrySave}
              className="hidden text-[12px] font-medium text-accent underline underline-offset-2 sm:inline"
            >
              Retry save
            </button>
          ) : null}

          {onImplementWithAI ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Implementation actions"
                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-border bg-surface px-2.5 text-[12px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Implementation</span>
                <ChevronDown className="size-3 text-foreground-muted" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[280px]">
                {!implementationAvailable && implementationReasons.length > 0 ? (
                  <DropdownMenuLabel className="normal-case tracking-normal text-warning">
                    Complete task plan before copying project prompt.
                  </DropdownMenuLabel>
                ) : null}
                <DropdownMenuItem
                  disabled={!implementationAvailable}
                  onClick={onImplementWithAI}
                  className="h-auto py-1.5"
                >
                  <span className="flex flex-col">
                    <span className="text-[13px] font-medium">Implement with AI</span>
                    <span className="text-[11px] text-foreground-muted">
                      Set up CLI and copy the project prompt.
                    </span>
                  </span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onOpenExport} className="h-auto py-1.5">
                  <span className="flex flex-col">
                    <span className="text-[13px] font-medium">Export project</span>
                    <span className="text-[11px] text-foreground-muted">
                      Download planning files.
                    </span>
                  </span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenExport}
            className="hidden h-8 px-2.5 text-[12px] md:inline-flex"
          >
            Export
          </Button>

          {onPrimaryAction ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={primaryActionDisabled}
              onClick={onPrimaryAction}
              className="hidden h-8 px-3 text-[12px] md:inline-flex"
            >
              {primaryActionLabel}
            </Button>
          ) : null}

          {/* Mobile compact action menu (ZERO DOTS: explicit Actions icon, no ...) */}
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Workspace actions"
              className="inline-flex size-8 items-center justify-center rounded-[7px] border border-border bg-surface text-foreground-secondary hover:bg-surface-hover hover:text-foreground md:hidden"
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="bottom" align="end" sideOffset={6} className="w-[208px]">
              <DropdownMenuItem onClick={onOpenExport}>
                {activeArtifact === 'tasks' ? 'Export project' : 'Export PRD (.md)'}
              </DropdownMenuItem>
              {onImplementWithAI ? (
                <DropdownMenuItem disabled={!implementationAvailable} onClick={onImplementWithAI}>
                  Implement with AI
                </DropdownMenuItem>
              ) : null}
              {onPrimaryAction ? (
                <DropdownMenuItem disabled={primaryActionDisabled} onClick={onPrimaryAction}>
                  {primaryActionLabel}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              {onOpenHistory ? (
                <DropdownMenuItem onClick={onOpenHistory}>Version History</DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onClick={onOpenProjectContext}>Project context</DropdownMenuItem>
              <DropdownMenuItem onClick={onNavigateFeatureCanvas}>
                Open Feature Canvas
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onBackToProjects}>Back to projects</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Mobile Artifact Tab Row (<md) matching 38758 */}
      <div className="flex items-center justify-between border-t border-border-subtle px-3 py-1.5 md:hidden">
        <ArtifactTabs
          activeArtifact={activeArtifact}
          hasAc={hasAc}
          acNeedsReview={acNeedsReview}
          hasTasks={hasTasks}
          tasksNeedsReview={tasksNeedsReview}
          onSelectArtifact={onSelectArtifact}
          compact
        />
        <span
          className={cn(
            'text-[11px]',
            saveState === 'error'
              ? 'font-medium text-danger-text'
              : saveState === 'offline'
                ? 'font-medium text-amber-600 dark:text-amber-300'
                : 'text-foreground-secondary',
          )}
        >
          {getSaveIndicatorText(saveState)}
        </span>
      </div>
    </header>
  )
}
