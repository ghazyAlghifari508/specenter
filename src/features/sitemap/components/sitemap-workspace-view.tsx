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
  const { state, settingsPageId } = workspace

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
            <Button type="button" variant="secondary" size="sm" onClick={onOpenMap}>
              Open Features
            </Button>
          }
        />
      </div>
    )
  }

  const settingsPage = settingsPageId
    ? (state.pages.find((page) => page.id === settingsPageId) ?? null)
    : null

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
