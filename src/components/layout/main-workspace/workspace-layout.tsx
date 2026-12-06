import { MessageSquare } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import type { WorkspaceArtifactId } from './artifact-tabs'
import { WorkspaceRail, type WorkspacePanelId } from './workspace-rail'
import { type WorkspaceSaveState, WorkspaceTopbar } from './workspace-topbar'

export interface WorkspaceLayoutProps {
  projectName: string
  activeArtifact: WorkspaceArtifactId
  hasAc: boolean
  acNeedsReview: boolean
  hasTasks: boolean
  tasksNeedsReview: boolean
  saveState: WorkspaceSaveState
  implementationAvailable?: boolean
  implementationEntitled?: boolean
  implementationAccessLoading?: boolean
  implementationTriggerRef?: RefObject<HTMLButtonElement | null>
  exportPending?: boolean
  showProjectContext?: boolean
  generationContent?: ReactNode
  activePanel: WorkspacePanelId
  tocOpen: boolean
  primaryActionLabel?: string
  primaryActionDisabled?: boolean
  secondaryPanelContent?: ReactNode
  tocContent?: ReactNode
  onTogglePanel: (panel: Exclude<WorkspacePanelId, null>) => void
  onClosePanel: () => void
  onSelectArtifact: (artifact: WorkspaceArtifactId) => void
  onNavigateFeatureCanvas: () => void
  onNavigateTechStack: () => void
  onNavigateDiscovery: () => void
  onBackToProjects: () => void
  onOpenExport: () => void
  onImplementWithAI?: () => void
  onPrimaryAction?: () => void
  onRetrySave?: () => void
  children: ReactNode
}

export function WorkspaceLayout({
  projectName,
  activeArtifact,
  hasAc,
  acNeedsReview,
  hasTasks,
  tasksNeedsReview,
  saveState,
  implementationAvailable,
  implementationEntitled,
  implementationAccessLoading,
  implementationTriggerRef,
  exportPending,
  showProjectContext = true,
  generationContent,
  activePanel,
  tocOpen,
  primaryActionLabel,
  primaryActionDisabled,
  secondaryPanelContent,
  tocContent,
  onTogglePanel,
  onClosePanel,
  onSelectArtifact,
  onNavigateFeatureCanvas,
  onNavigateTechStack,
  onNavigateDiscovery,
  onBackToProjects,
  onOpenExport,
  onPrimaryAction,
  onImplementWithAI,
  onRetrySave,
  children,
}: WorkspaceLayoutProps) {
  const hasGenerationContent = generationContent !== undefined

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background text-foreground">
      <WorkspaceTopbar
        projectName={projectName}
        activeArtifact={activeArtifact}
        hasAc={hasAc}
        acNeedsReview={acNeedsReview}
        hasTasks={hasTasks}
        tasksNeedsReview={tasksNeedsReview}
        saveState={saveState}
        implementationAvailable={implementationAvailable}
        implementationEntitled={implementationEntitled}
        implementationAccessLoading={implementationAccessLoading}
        implementationTriggerRef={implementationTriggerRef}
        exportPending={exportPending}
        showProjectContext={showProjectContext && !hasGenerationContent}
        generationPending={hasGenerationContent}
        primaryActionLabel={primaryActionLabel}
        primaryActionDisabled={primaryActionDisabled}
        onSelectArtifact={onSelectArtifact}
        onOpenProjectContext={() => onTogglePanel('context')}
        onNavigateFeatureCanvas={onNavigateFeatureCanvas}
        onNavigateTechStack={onNavigateTechStack}
        onNavigateDiscovery={onNavigateDiscovery}
        onBackToProjects={onBackToProjects}
        onOpenExport={onOpenExport}
        onImplementWithAI={onImplementWithAI}
        onPrimaryAction={onPrimaryAction}
        onRetrySave={onRetrySave}
        onOpenHistory={() => onTogglePanel('history')}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {hasGenerationContent ? (
          <main className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
            {generationContent}
          </main>
        ) : (
          <>
            <WorkspaceRail
              activePanel={activePanel}
              onTogglePanel={onTogglePanel}
              onBackToProjects={onBackToProjects}
              showProjectContext={showProjectContext}
            />

            {/* Secondary Panel: Desktop docked 300px, Tablet/Mobile responsive drawer/full-height */}
            {activePanel && secondaryPanelContent ? (
              <aside
                aria-label="Workspace secondary panel"
                className={cn(
                  'fixed inset-0 z-40 flex flex-col bg-surface md:inset-y-[50px] md:left-[50px] md:right-auto md:w-[300px] md:border-r md:border-border lg:static lg:inset-auto lg:z-auto lg:h-full lg:w-[300px] lg:shrink-0',
                )}
              >
                {secondaryPanelContent}
              </aside>
            ) : null}

            {/* The outline sits beside the document inside the same content area. */}
            <div className="relative mx-auto flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface xl:w-full xl:max-w-[1180px] xl:flex-row">
              <div className="relative order-2 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface xl:order-1">
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
              </div>
              {tocOpen && tocContent ? (
                <div
                  data-testid="workspace-inline-outline"
                  className="order-1 shrink-0 px-4 py-2 xl:order-2 xl:w-[220px] xl:overflow-y-auto xl:px-0 xl:py-8"
                >
                  <div className="xl:border-l xl:border-border xl:pl-4">{tocContent}</div>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* Tablet / Mobile Secondary Backdrop when overlay drawer open */}
      {!hasGenerationContent && activePanel ? (
        <div
          aria-hidden="true"
          onClick={onClosePanel}
          className="fixed inset-0 z-30 bg-black/25 md:top-[50px] lg:hidden"
        />
      ) : null}

      {/* Mobile Bottom Action Bar: AI assistant | More */}
      {!hasGenerationContent ? (
        <footer className="flex h-12 shrink-0 items-center justify-around border-t border-border bg-surface px-2 md:hidden">
          <button
            type="button"
            onClick={() => onTogglePanel('ai')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-[12px] font-medium transition-colors',
              activePanel === 'ai'
                ? 'bg-accent-soft text-accent'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <MessageSquare className="size-3.5" aria-hidden="true" />
            <span>AI assistant</span>
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="More workspace tools"
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-[12px] font-medium text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
            >
              <span>More</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" sideOffset={8} className="w-[200px]">
              <DropdownMenuItem onClick={() => onTogglePanel('context')}>
                Project context
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onTogglePanel('history')}>
                Version History
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onOpenExport}>Export (.md)</DropdownMenuItem>
              {onPrimaryAction ? (
                <DropdownMenuItem disabled={primaryActionDisabled} onClick={onPrimaryAction}>
                  {primaryActionLabel}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onBackToProjects}>Back to projects</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </footer>
      ) : null}
    </div>
  )
}
