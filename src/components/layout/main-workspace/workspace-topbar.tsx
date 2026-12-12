import {
  ArrowRight,
  ChevronDown,
  ClipboardList,
  Download,
  FolderOpen,
  Layers,
  Loader2,
  LockKeyhole,
  PanelLeft,
  SlidersHorizontal,
  Terminal,
  Workflow,
} from 'lucide-react'
import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { SpecenterLogo } from '@/components/brand'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import { ArtifactTabs, type WorkspaceArtifactId } from './artifact-tabs'
import { resolveWorkspacePrimaryAction, WORKSPACE_PRIMARY_ACTION_LABELS } from './workspace-actions'

export type WorkspaceSaveState = 'saved' | 'saving' | 'error' | 'offline'

export interface WorkspaceTopbarProps {
  projectName: string
  activeArtifact: WorkspaceArtifactId
  hasAc: boolean
  acNeedsReview: boolean
  hasDesign?: boolean
  designNotApplicable?: boolean
  hasTasks: boolean
  tasksNeedsReview: boolean
  saveState: WorkspaceSaveState
  implementationAvailable?: boolean
  implementationEntitled?: boolean
  implementationAccessLoading?: boolean
  implementationTriggerRef?: RefObject<HTMLButtonElement | null>
  exportPending?: boolean
  showProjectContext?: boolean
  generationPending?: boolean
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
  hasDesign = false,
  designNotApplicable = false,
  hasTasks,
  tasksNeedsReview,
  saveState,
  implementationAvailable = false,
  implementationEntitled = true,
  implementationAccessLoading = false,
  implementationTriggerRef,
  exportPending = false,
  showProjectContext = true,
  generationPending = false,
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
  const [saveIndicatorState, setSaveIndicatorState] = useState<{
    state: WorkspaceSaveState
    prolonged: boolean
  }>({ state: saveState, prolonged: false })

  useEffect(() => {
    const prolonged = saveState === 'saving'
    const timer = window.setTimeout(
      () => setSaveIndicatorState({ state: saveState, prolonged }),
      prolonged ? 1200 : 0,
    )
    return () => window.clearTimeout(timer)
  }, [saveState])

  const showProlongedSaving =
    saveState === 'saving' && saveIndicatorState.state === 'saving' && saveIndicatorState.prolonged
  const showSaveStatus = saveState === 'error' || saveState === 'offline' || showProlongedSaving

  // Lifecycle-aware primary action from committed artifact availability.
  const primaryActionKind = resolveWorkspacePrimaryAction({
    activeArtifact,
    hasAc,
    hasDesign,
    designNotApplicable,
    hasTasks,
    generationPending,
  })
  const primaryActionLabel =
    primaryActionKind && primaryActionKind !== 'implementation'
      ? WORKSPACE_PRIMARY_ACTION_LABELS[primaryActionKind]
      : null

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
            <SpecenterLogo kind="lockup" size={84} decorative />
          </button>

          <span className="text-foreground-muted" aria-hidden="true">
            /
          </span>

          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Project menu for ${projectName}`}
              className="inline-flex h-8 max-w-[160px] items-center gap-1 rounded-[7px] px-1.5 text-[14px] leading-5 font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent sm:max-w-[220px]"
            >
              <span className="truncate">{projectName}</span>
              <ChevronDown className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="bottom" align="start" sideOffset={6} className="w-[232px]">
              {showProjectContext ? (
                <DropdownMenuItem
                  className="h-9 gap-2.5 px-2.5 text-[14px] leading-5"
                  onClick={onOpenProjectContext}
                >
                  <PanelLeft
                    className="size-4 shrink-0 text-foreground-secondary"
                    aria-hidden="true"
                  />
                  <span>Project context</span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                className="h-9 gap-2.5 px-2.5 text-[14px] leading-5"
                onClick={onNavigateFeatureCanvas}
              >
                <Workflow
                  className="size-4 shrink-0 text-foreground-secondary"
                  aria-hidden="true"
                />
                <span>Open Feature Canvas</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="h-9 gap-2.5 px-2.5 text-[14px] leading-5"
                onClick={onNavigateTechStack}
              >
                <Layers className="size-4 shrink-0 text-foreground-secondary" aria-hidden="true" />
                <span>Tech stack</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="h-9 gap-2.5 px-2.5 text-[14px] leading-5"
                onClick={onNavigateDiscovery}
              >
                <ClipboardList
                  className="size-4 shrink-0 text-foreground-secondary"
                  aria-hidden="true"
                />
                <span>Discovery summary</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="h-9 gap-2.5 px-2.5 text-[14px] leading-5"
                onClick={onBackToProjects}
              >
                <FolderOpen
                  className="size-4 shrink-0 text-foreground-secondary"
                  aria-hidden="true"
                />
                <span>All projects</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Center: Desktop/Tablet Artifact Tabs */}
        <div className="hidden md:flex">
          <ArtifactTabs
            activeArtifact={activeArtifact}
            hasAc={hasAc}
            acNeedsReview={acNeedsReview}
            hasDesign={hasDesign}
            hasTasks={hasTasks}
            tasksNeedsReview={tasksNeedsReview}
            onSelectArtifact={onSelectArtifact}
          />
        </div>

        {/* Right: Save Indicator + Export + Generate AC + Compact Mobile Menu */}
        <div className={cn('flex shrink-0 items-center gap-2', generationPending && 'hidden')}>
          {showSaveStatus ? (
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
          ) : null}

          {saveState === 'error' && onRetrySave ? (
            <button
              type="button"
              onClick={onRetrySave}
              className="hidden text-[12px] font-medium text-accent underline underline-offset-2 sm:inline"
            >
              Retry save
            </button>
          ) : null}

          {primaryActionKind === 'implementation' && onImplementWithAI ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                ref={implementationTriggerRef}
                aria-label="Implementation actions"
                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-border bg-surface px-2.5 text-[14px] leading-5 text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="hidden sm:inline">Implementation</span>
                <ChevronDown className="size-3 text-foreground-muted" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[224px]">
                <DropdownMenuItem
                  disabled={
                    implementationAccessLoading ||
                    (implementationEntitled && !implementationAvailable)
                  }
                  onClick={onImplementWithAI}
                  className="h-9 gap-2.5 px-2.5"
                >
                  <Terminal
                    className="size-4 shrink-0 text-foreground-secondary"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 text-[14px] leading-5">Implement with AI</span>
                  {!implementationEntitled && !implementationAccessLoading ? (
                    <LockKeyhole
                      className="size-3.5 shrink-0 text-foreground-muted"
                      aria-hidden="true"
                    />
                  ) : null}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={exportPending}
                  onClick={onOpenExport}
                  className="h-9 gap-2.5 px-2.5"
                >
                  {exportPending ? (
                    <Loader2
                      className="size-4 shrink-0 animate-spin text-foreground-secondary"
                      aria-hidden="true"
                    />
                  ) : (
                    <Download
                      className="size-4 shrink-0 text-foreground-secondary"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 text-[14px] leading-5">Export ZIP</span>
                  {exportPending ? (
                    <span className="sr-only" role="status">
                      Preparing export
                    </span>
                  ) : null}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}

          {primaryActionKind &&
          primaryActionKind !== 'implementation' &&
          onPrimaryAction &&
          primaryActionLabel ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={primaryActionDisabled}
              onClick={onPrimaryAction}
              className="hidden h-8 gap-1.5 px-3 text-[14px] leading-5 md:inline-flex"
            >
              {primaryActionLabel}
              {primaryActionKind === 'open-ac' || primaryActionKind === 'open-design' ? (
                <ArrowRight className="size-3.5" aria-hidden="true" />
              ) : null}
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
              {primaryActionKind === 'implementation' && onImplementWithAI ? (
                <>
                  <DropdownMenuItem
                    className="text-[14px] leading-5"
                    disabled={
                      implementationAccessLoading ||
                      (implementationEntitled && !implementationAvailable)
                    }
                    onClick={onImplementWithAI}
                  >
                    Implement with AI
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-[14px] leading-5"
                    disabled={exportPending}
                    onClick={onOpenExport}
                  >
                    Export ZIP
                  </DropdownMenuItem>
                </>
              ) : primaryActionKind &&
                primaryActionKind !== 'implementation' &&
                onPrimaryAction &&
                primaryActionLabel ? (
                <DropdownMenuItem
                  className="text-[14px] leading-5"
                  disabled={primaryActionDisabled}
                  onClick={onPrimaryAction}
                >
                  {primaryActionLabel}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              {onOpenHistory ? (
                <DropdownMenuItem className="text-[14px] leading-5" onClick={onOpenHistory}>
                  Version History
                </DropdownMenuItem>
              ) : null}
              {saveState === 'error' && onRetrySave ? (
                <DropdownMenuItem className="text-[14px] leading-5" onClick={onRetrySave}>
                  Retry save
                </DropdownMenuItem>
              ) : null}
              {showProjectContext ? (
                <DropdownMenuItem
                  className="h-9 gap-2.5 px-2.5 text-[14px] leading-5"
                  onClick={onOpenProjectContext}
                >
                  <PanelLeft
                    className="size-4 shrink-0 text-foreground-secondary"
                    aria-hidden="true"
                  />
                  <span>Project context</span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                className="h-9 gap-2.5 px-2.5 text-[14px] leading-5"
                onClick={onNavigateFeatureCanvas}
              >
                <Workflow
                  className="size-4 shrink-0 text-foreground-secondary"
                  aria-hidden="true"
                />
                <span>Open Feature Canvas</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="h-9 gap-2.5 px-2.5 text-[14px] leading-5"
                onClick={onBackToProjects}
              >
                <FolderOpen
                  className="size-4 shrink-0 text-foreground-secondary"
                  aria-hidden="true"
                />
                <span>Back to projects</span>
              </DropdownMenuItem>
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
          hasDesign={hasDesign}
          hasTasks={hasTasks}
          tasksNeedsReview={tasksNeedsReview}
          onSelectArtifact={onSelectArtifact}
          compact
        />
        {showSaveStatus && !generationPending ? (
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
        ) : null}
      </div>
    </header>
  )
}
