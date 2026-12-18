import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import type { SitemapWorkspace } from '../hooks/use-sitemap-workspace'
import { SitemapCanvas } from './sitemap-canvas'
import { SitemapPageSettingsDialog } from './sitemap-settings-dialog'

export interface SitemapWorkspaceViewProps {
  workspace: SitemapWorkspace
  editable: boolean
  onOpenMap: () => void
  onError: (message: string) => void
}

export function SitemapWorkspaceView({
  workspace,
  editable,
  onOpenMap,
  onError,
}: SitemapWorkspaceViewProps) {
  const { state, sourceStatus, settingsPageId } = workspace

  if (state?.applicability === 'not-applicable') {
    return (
      <div className="sitemap-canvas-surface flex h-full w-full items-center justify-center p-6">
        <EmptyState
          size="compact"
          title="Sitemap is not applicable"
          description={
            state.notApplicableReason || 'This project has no user-facing pages or screens.'
          }
        />
      </div>
    )
  }

  if (!state || state.pages.length === 0) {
    const description =
      workspace.insufficientReason ??
      'Create a page to start mapping the screens this product needs.'
    return (
      <div className="sitemap-canvas-surface flex h-full w-full items-center justify-center p-6">
        <EmptyState
          size="compact"
          title="Sitemap needs a confirmed Scope"
          description={description}
          action={
            <div className="flex items-center gap-2">
              {editable ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const error = workspace.createFirstPage()
                    if (error) onError(error)
                  }}
                >
                  Create page
                </Button>
              ) : null}
              <Button type="button" variant="secondary" size="sm" onClick={onOpenMap}>
                Open Features
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  const settingsPage = settingsPageId
    ? (state.pages.find((page) => page.id === settingsPageId) ?? null)
    : null
  const showSourceBanner = !sourceStatus.inSync
  const bannerDescription = sourceStatus.scopeChanged
    ? sourceStatus.hasReferenceIssues
      ? `Scope changed since this sitemap was derived, and ${sourceStatus.missingLinkCount} linked reference${sourceStatus.missingLinkCount === 1 ? '' : 's'} no longer exist in Scope.`
      : 'Scope changed since this sitemap was derived.'
    : sourceStatus.hasReferenceIssues
      ? `${sourceStatus.missingLinkCount} linked reference${sourceStatus.missingLinkCount === 1 ? '' : 's'} no longer exist in Scope.`
      : ''

  return (
    <div className="relative h-full w-full">
      <SitemapCanvas
        state={state}
        selectedPageId={workspace.selectedPageId}
        editable={editable}
        toolMode={workspace.toolMode}
        fitViewNonce={workspace.fitViewNonce}
        onToolModeChange={workspace.setToolMode}
        onSelectPage={workspace.setSelectedPageId}
        onRenamePage={workspace.renamePage}
        onRenameSection={workspace.renameSection}
        onAddPage={workspace.addPage}
        onAddSection={workspace.addSection}
        onReorderPage={workspace.reorderPage}
        onReorderSection={workspace.reorderSection}
        onOpenPageSettings={(pageId) => workspace.setSettingsPageId(pageId)}
        onDeletePage={workspace.deletePage}
        onDeleteSection={workspace.deleteSection}
        onMovePagePosition={workspace.movePagePosition}
        onViewportChange={workspace.setViewport}
        onArrange={workspace.arrange}
        onError={onError}
      />

      {showSourceBanner ? (
        <div
          role="status"
          className="pointer-events-none absolute top-14 left-1/2 z-20 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-[9px] border border-border bg-surface/95 px-3 py-1.5 text-[12px] text-foreground shadow-[var(--shadow-composer)] backdrop-blur-sm"
        >
          <RefreshCw className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span className="min-w-0">{bannerDescription}</span>
          {editable ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="pointer-events-auto h-7 shrink-0 px-2.5 text-[12px]"
              onClick={() => {
                const error = workspace.reconcile()
                if (error) onError(error)
              }}
            >
              Reconcile with Scope
            </Button>
          ) : null}
        </div>
      ) : null}

      {settingsPage ? (
        <SitemapPageSettingsDialog
          key={settingsPage.id}
          page={settingsPage}
          pages={state.pages}
          onClose={() => workspace.setSettingsPageId(null)}
          onReparent={(pageId, targetParentId) => workspace.reparentPage(pageId, targetParentId)}
          onReorder={(pageId, direction) => workspace.reorderPage(pageId, direction)}
          onDelete={(pageId) => workspace.deletePage(pageId)}
        />
      ) : null}
    </div>
  )
}
