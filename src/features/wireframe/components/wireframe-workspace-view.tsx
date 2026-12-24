import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import type { WireframeWorkspace } from '../hooks/use-wireframe-workspace'
import { WireframeCanvas } from './wireframe-canvas'

export interface WireframeWorkspaceViewProps {
  workspace: WireframeWorkspace
  onOpenMap: () => void
  onError: (message: string) => void
  readOnly?: boolean
}

export function WireframeWorkspaceView({
  workspace,
  onOpenMap,
  onError,
  readOnly = false,
}: WireframeWorkspaceViewProps) {
  const state = workspace.state

  if (!workspace.snapshot || !state) {
    const description =
      workspace.insufficientReason ?? 'Confirm the project Scope before wireframes can be derived.'
    return (
      <div className="wireframe-canvas-surface flex h-full w-full items-center justify-center p-6">
        <EmptyState
          size="compact"
          title="Wireframe needs a confirmed Scope"
          description={description}
          action={
            <Button type="button" variant="secondary" size="sm" onClick={onOpenMap}>
              Open Features Map
            </Button>
          }
        />
      </div>
    )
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
        onDeviceChange={(device) => {
          if (!workspace.selectedPageId) return
          const error = workspace.setPageDevice(workspace.selectedPageId, device)
          if (error) onError(error)
        }}
      />
    </div>
  )
}
