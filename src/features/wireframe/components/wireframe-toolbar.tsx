import { Hand, Monitor, MousePointer2, Smartphone, Tablet } from 'lucide-react'
import { cn } from '@/lib/cn'
import { CanvasZoomControls } from '@/features/feature-canvas/components/canvas-zoom-controls'
import type { CanvasToolMode } from '@/features/feature-canvas/store/feature-canvas-store'
import type { WireframeDevice } from '../domain/wireframe-schema'

const DEVICE_OPTIONS: readonly {
  device: WireframeDevice
  label: string
  Icon: typeof Monitor
}[] = [
  { device: 'desktop', label: 'Desktop preview', Icon: Monitor },
  { device: 'tablet', label: 'Tablet preview', Icon: Tablet },
  { device: 'mobile', label: 'Mobile preview', Icon: Smartphone },
]

export interface WireframeToolbarProps {
  toolMode: CanvasToolMode
  onToolModeChange: (mode: CanvasToolMode) => void
  zoom: number
  minZoom: number
  maxZoom: number
  hasSelection: boolean
  selectedDevice: WireframeDevice | null
  editable: boolean
  onDeviceChange: (device: WireframeDevice) => void
  onZoomIn: () => void
  onZoomOut: () => void
  onSelectZoomPreset: (zoom: number) => void
  onFitToView: () => void
  onZoomToSelection: () => void
}

export function WireframeToolbar({
  toolMode,
  onToolModeChange,
  zoom,
  minZoom,
  maxZoom,
  hasSelection,
  selectedDevice,
  editable,
  onDeviceChange,
  onZoomIn,
  onZoomOut,
  onSelectZoomPreset,
  onFitToView,
  onZoomToSelection,
}: WireframeToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Wireframe canvas tools"
      className="nodrag nopan nowheel flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-[10px] border border-border bg-canvas-surface p-1 shadow-[var(--shadow-composer)]"
    >
      <div role="group" aria-label="Canvas interaction tools" className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label="Select tool"
          title="Select (V)"
          aria-pressed={toolMode === 'select'}
          onClick={() => onToolModeChange('select')}
          className={cn(
            'inline-flex size-8 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
            toolMode === 'select'
              ? 'bg-accent-soft text-accent'
              : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
          )}
        >
          <MousePointer2 className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Hand tool"
          title="Hand (H)"
          aria-pressed={toolMode === 'pan'}
          onClick={() => onToolModeChange('pan')}
          className={cn(
            'inline-flex size-8 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
            toolMode === 'pan'
              ? 'bg-accent-soft text-accent'
              : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
          )}
        >
          <Hand className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />

      <CanvasZoomControls
        chrome={false}
        zoom={zoom}
        minZoom={minZoom}
        maxZoom={maxZoom}
        hasSelection={hasSelection}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onSelectZoomPreset={onSelectZoomPreset}
        onFitToView={onFitToView}
        onZoomToSelection={onZoomToSelection}
      />

      {editable ? (
        <>
          <div className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />
          <div role="group" aria-label="Device preview" className="flex items-center gap-0.5">
            {DEVICE_OPTIONS.map(({ device, label, Icon }) => {
              const active = selectedDevice === device
              return (
                <button
                  key={device}
                  type="button"
                  aria-label={label}
                  title={hasSelection ? label : 'Select a frame to change its device'}
                  aria-pressed={active}
                  disabled={!hasSelection}
                  onClick={() => onDeviceChange(device)}
                  className={cn(
                    'inline-flex size-8 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-40',
                    active
                      ? 'bg-accent-soft text-accent'
                      : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </>
      ) : null}
    </div>
  )
}
