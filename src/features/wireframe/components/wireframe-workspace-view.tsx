import type { ReactNode } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { AdaptiveGridBackground } from '@/features/feature-canvas/components/adaptive-grid-background'
import { CanvasInlineError } from '@/features/feature-canvas/components/canvas-inline-error'
import type { WireframeWorkspace } from '../hooks/use-wireframe-workspace'
import type { WireframeDevice } from '../domain/wireframe-schema'
import { WireframeCanvas } from './wireframe-canvas'
import { WireframeSkeletonCanvas } from './wireframe-skeleton'

export interface WireframeWorkspaceViewProps {
  workspace: WireframeWorkspace
  device: WireframeDevice
  featuresReady: boolean
  featuresFailed: boolean
  onRetryFeatures: () => void
  onOpenMap: () => void
  onError: (message: string) => void
  readOnly?: boolean
}

function CanvasErrorSurface({ children }: { children: ReactNode }) {
  return (
    <div className="wireframe-canvas-surface relative h-full w-full overflow-hidden">
      <AdaptiveGridBackground viewport={null} />
      <div className="absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
        {children}
      </div>
    </div>
  )
}

export function WireframeWorkspaceView({
  workspace,
  device,
  featuresReady,
  featuresFailed,
  onRetryFeatures,
  onOpenMap,
  onError,
  readOnly = false,
}: WireframeWorkspaceViewProps) {
  const state = workspace.state

  if (featuresFailed) {
    return (
      <CanvasErrorSurface>
        <CanvasInlineError
          message="Couldn't generate features."
          actionLabel="Retry"
          onAction={onRetryFeatures}
        />
      </CanvasErrorSurface>
    )
  }

  // Before the accepted hierarchy exists (or while it is being generated),
  // Wireframe presents its own artifact-specific skeleton. Backend
  // dependencies never block opening the tab.
  if (!featuresReady) {
    return <WireframeSkeletonCanvas device={device} />
  }

  if (workspace.generationStatus === 'skeleton' || workspace.generationStatus === 'idle') {
    return <WireframeSkeletonCanvas device={device} />
  }

  if (workspace.generationStatus === 'error') {
    return (
      <CanvasErrorSurface>
        <CanvasInlineError
          message={workspace.generationError ?? "Couldn't generate wireframe."}
          actionLabel="Retry"
          onAction={workspace.retryGeneration}
        />
      </CanvasErrorSurface>
    )
  }

  if (workspace.generationStatus === 'dependency') {
    return (
      <CanvasErrorSurface>
        <CanvasInlineError
          message="Couldn't generate features."
          actionLabel="Retry"
          onAction={onRetryFeatures}
        />
      </CanvasErrorSurface>
    )
  }

  if (workspace.saveStatus === 'error') {
    return (
      <CanvasErrorSurface>
        <CanvasInlineError
          message="Couldn't save wireframe."
          actionLabel="Retry"
          onAction={() => {
            void workspace.persistNow()
          }}
        />
      </CanvasErrorSurface>
    )
  }

  if (!workspace.snapshot || !state) {
    // A missing artifact during recovery/acceptance is transitional, not a
    // missing-prerequisite error.
    return <WireframeSkeletonCanvas device={device} />
  }

  if (state.applicability === 'not-applicable') {
    return (
      <div className="wireframe-canvas-surface flex h-full w-full items-center justify-center p-6">
        <EmptyState
          size="compact"
          title="Wireframe is not applicable"
          description={
            state.notApplicableReason ||
            'This project has no user-facing pages or screens, so no wireframes apply.'
          }
        />
      </div>
    )
  }

  if (state.pages.length === 0) {
    return (
      <div className="wireframe-canvas-surface flex h-full w-full items-center justify-center p-6">
        <EmptyState
          size="compact"
          title="Wireframe needs confirmed screens"
          description="Confirm product capabilities in the Features Map to derive screen structures."
          action={
            <Button type="button" variant="secondary" size="sm" onClick={onOpenMap}>
              Open Features Map
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="relative h-full w-full">
      <WireframeCanvas
        state={state}
        snapshot={workspace.snapshot}
        selectedPageId={workspace.selectedPageId}
        selectedSectionId={workspace.selectedSectionId}
        toolMode={workspace.toolMode}
        fitViewNonce={workspace.fitViewNonce}
        allowDeviceChange={!readOnly}
        onSelectPage={workspace.selectPage}
        onSelectSection={workspace.selectSection}
        onClearSelection={() => workspace.selectPage(null)}
        onViewportChange={workspace.setViewport}
        onToolModeChange={workspace.setToolMode}
        onDeviceChange={(deviceChange) => {
          if (!workspace.selectedPageId) return
          const error = workspace.setPageDevice(workspace.selectedPageId, deviceChange)
          if (error) onError(error)
        }}
      />
    </div>
  )
}
