import { MessageSquare } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import { useState } from 'react'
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
import { resolveWorkspacePrimaryAction, WORKSPACE_PRIMARY_ACTION_LABELS } from './workspace-actions'

export interface WorkspaceLayoutProps {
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
  generationContent?: ReactNode
  /** Full-bleed canvas workspaces (Design/Tasks) skip the centered document column cap so the canvas surface spans the entire main area (R38.36.4 §5). Document workspaces (Spec/AC) keep the cap. */
  canvasSurface?: boolean
  activePanel: WorkspacePanelId
  primaryActionDisabled?: boolean
  secondaryPanelContent?: ReactNode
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
  hasDesign = false,
  designNotApplicable = false,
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
  canvasSurface,
  activePanel,
  primaryActionDisabled,
  secondaryPanelContent,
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

  // Keep the most recent panel content mounted while the sidebar collapses so the
  // conversation, drafts, and local panel state survive the transition. The snapshot
  // only changes when a different panel is selected, so open panels render live props.
  const [retainedPanelContent, setRetainedPanelContent] = useState<ReactNode>(null)
  const [retainedPanelId, setRetainedPanelId] = useState<WorkspacePanelId>(null)
  if (activePanel && secondaryPanelContent && activePanel !== retainedPanelId) {
    setRetainedPanelId(activePanel)
    setRetainedPanelContent(secondaryPanelContent)
  }
  const panelContent = secondaryPanelContent ?? retainedPanelContent
  const panelOpen = Boolean(activePanel && secondaryPanelContent)

  // Same lifecycle-aware action resolution as the topbar, for the mobile menu.
  const primaryActionKind = resolveWorkspacePrimaryAction({
    activeArtifact,
    hasAc,
    hasDesign,
    designNotApplicable,
    hasTasks,
  })
  const primaryActionLabel =
    primaryActionKind && primaryActionKind !== 'implementation'
      ? WORKSPACE_PRIMARY_ACTION_LABELS[primaryActionKind]
      : null

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background text-foreground">
      <WorkspaceTopbar
        projectName={projectName}
        activeArtifact={activeArtifact}
        hasAc={hasAc}
        acNeedsReview={acNeedsReview}
        hasDesign={hasDesign}
        designNotApplicable={designNotApplicable}
        hasTasks={hasTasks}
        tasksNeedsReview={tasksNeedsReview}
        saveState={saveState}
        implementationEntitled={implementationEntitled}
        implementationAccessLoading={implementationAccessLoading}
        implementationTriggerRef={implementationTriggerRef}
        exportPending={exportPending}
        showProjectContext={showProjectContext && !hasGenerationContent}
        generationPending={hasGenerationContent}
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

      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-surface">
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

            {/* Secondary Panel: desktop docked with an animated width, tablet/mobile responsive drawer */}
            {panelContent ? (
              <aside
                aria-label="Workspace secondary panel"
                aria-hidden={panelOpen ? undefined : true}
                inert={!panelOpen}
                className={cn(
                  'fixed inset-0 z-40 flex flex-col bg-surface md:inset-y-[50px] md:left-[50px] md:right-auto md:w-[300px] md:border-r md:border-border',
                  'lg:static lg:inset-auto lg:z-auto lg:h-full lg:shrink-0 lg:overflow-hidden',
                  'motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-out',
                  panelOpen
                    ? 'lg:w-[300px] lg:border-r lg:border-border'
                    : 'lg:w-0 lg:border-r-0 max-lg:hidden',
                )}
              >
                {/* Stable-width viewport: the sidebar clips this content while the layout width animates */}
                <div
                  className={cn(
                    'flex h-full w-full min-w-0 flex-col lg:min-w-[300px]',
                    'motion-safe:transition-opacity motion-safe:duration-200',
                    panelOpen ? 'lg:opacity-100' : 'lg:opacity-0',
                  )}
                >
                  {panelContent}
                </div>
              </aside>
            ) : null}

            {/* Single authoritative workspace surface; width constraints position content only. */}
            <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface">
              <div
                className={cn(
                  'relative flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden xl:flex-row',
                  !canvasSurface && 'mx-auto xl:max-w-[1180px]',
                )}
              >
                <div className="relative order-2 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden xl:order-1">
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
                </div>
              </div>
            </main>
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
              'inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-[14px] leading-5 font-medium transition-colors',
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
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-[14px] leading-5 font-medium text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
            >
              <span>More</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" sideOffset={8} className="w-[200px]">
              <DropdownMenuItem
                className="text-[14px] leading-5"
                onClick={() => onTogglePanel('context')}
              >
                Project context
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-[14px] leading-5"
                onClick={() => onTogglePanel('history')}
              >
                Version History
              </DropdownMenuItem>
              <DropdownMenuSeparator />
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
              <DropdownMenuItem className="text-[14px] leading-5" onClick={onBackToProjects}>
                Back to projects
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </footer>
      ) : null}
    </div>
  )
}
