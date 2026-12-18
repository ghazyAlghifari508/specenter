import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import type { ProjectSitemapState } from '@/features/sitemap/domain/sitemap-schema'
import type { WireframeWorkspace } from '../hooks/use-wireframe-workspace'
import { WireframeCanvas } from './wireframe-canvas'

export interface WireframeWorkspaceViewProps {
  workspace: WireframeWorkspace
  sitemapState: ProjectSitemapState | null
  sitemapInsufficientReason: string | null
  editable: boolean
  onOpenMap: () => void
  onOpenSitemap: () => void
  onError: (message: string) => void
}

export function WireframeWorkspaceView({
  workspace,
  sitemapState,
  sitemapInsufficientReason,
  editable,
  onOpenMap,
  onOpenSitemap,
  onError,
}: WireframeWorkspaceViewProps) {
  const state = workspace.state

  if (!sitemapState || !workspace.snapshot) {
    const description =
      sitemapInsufficientReason ??
      'Confirm the project Scope and finish Sitemap setup before wireframes can be generated.'
    return (
      <div className="wireframe-canvas-surface flex h-full w-full items-center justify-center p-6">
        <EmptyState
          size="compact"
          title="Wireframe needs a Sitemap"
          description={description}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onOpenMap}>
                Open Map
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={onOpenSitemap}>
                Open Sitemap
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  if (
    sitemapState.applicability === 'not-applicable' ||
    state?.applicability === 'not-applicable'
  ) {
    return (
      <div className="wireframe-canvas-surface flex h-full w-full items-center justify-center p-6">
        <EmptyState
          size="compact"
          title="Wireframe is not applicable"
          description={
            sitemapState.notApplicableReason ||
            state?.notApplicableReason ||
            'This project has no user-facing pages or screens, so no wireframes apply.'
          }
          action={
            <Button type="button" variant="secondary" size="sm" onClick={onOpenSitemap}>
              Open Sitemap
            </Button>
          }
        />
      </div>
    )
  }

  if (!state) {
    return (
      <div
        data-testid="wireframe-canvas-pending"
        className="wireframe-canvas-surface h-full w-full"
      />
    )
  }

  if (state.pages.length === 0) {
    return (
      <div className="wireframe-canvas-surface flex h-full w-full items-center justify-center p-6">
        <EmptyState
          size="compact"
          title="Wireframe needs Sitemap pages"
          description="Add or restore a page in Sitemap to render its wireframe frame."
          action={
            <Button type="button" variant="secondary" size="sm" onClick={onOpenSitemap}>
              Open Sitemap
            </Button>
          }
        />
      </div>
    )
  }

  const conflicts = state.conflicts

  return (
    <div className="relative h-full w-full">
      <WireframeCanvas
        state={state}
        snapshot={workspace.snapshot}
        selectedPageId={workspace.selectedPageId}
        selectedSectionId={workspace.selectedSectionId}
        toolMode={workspace.toolMode}
        fitViewNonce={workspace.fitViewNonce}
        editable={editable}
        onSelectPage={workspace.selectPage}
        onSelectSection={workspace.selectSection}
        onClearSelection={() => workspace.selectPage(null)}
        onViewportChange={workspace.setViewport}
        onToolModeChange={workspace.setToolMode}
        onDeviceChange={(device) => {
          if (!workspace.selectedPageId) return
          const error = workspace.setPageDevice(workspace.selectedPageId, device)
          if (error) onError(error)
        }}
      />

      {conflicts.length > 0 ? (
        <div
          role="status"
          data-testid="wireframe-recovery-banner"
          className="pointer-events-auto absolute top-14 left-1/2 z-30 flex max-w-[min(560px,calc(100%-32px))] -translate-x-1/2 items-start gap-2 rounded-[8px] border border-amber-500/35 bg-surface/95 px-3 py-2 text-[12px] text-foreground shadow-[var(--shadow-composer)] backdrop-blur-sm"
        >
          <div className="min-w-0 flex-1">
            <p className="font-medium">Wireframe reconciled with Sitemap changes</p>
            <p className="mt-0.5 text-[11px] leading-4 text-foreground-secondary">
              {conflicts[0]?.message}
              {conflicts.length > 1 ? ` (+${conflicts.length - 1} more)` : ''}
            </p>
          </div>
          {editable ? (
            <button
              type="button"
              onClick={workspace.dismissConflicts}
              className="shrink-0 rounded-[5px] px-2 py-1 text-[11px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              Dismiss
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
