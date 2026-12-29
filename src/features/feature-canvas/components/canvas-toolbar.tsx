import { Hand, LayoutGrid, Monitor, MousePointer2, PenLine, Smartphone, Tablet } from 'lucide-react'
import { cn } from '@/lib/cn'
import { CanvasZoomControls } from './canvas-zoom-controls'
import type { CanvasToolMode } from '../store/feature-canvas-store'

export type CanvasToolbarDevice = 'desktop' | 'tablet' | 'mobile'

const DEVICE_OPTIONS: readonly {
  device: CanvasToolbarDevice
  label: string
  Icon: typeof Monitor
}[] = [
  { device: 'desktop', label: 'Desktop preview', Icon: Monitor },
  { device: 'tablet', label: 'Tablet preview', Icon: Tablet },
  { device: 'mobile', label: 'Mobile preview', Icon: Smartphone },
]

export interface CanvasToolbarProps {
  ariaLabel: string
  toolMode: CanvasToolMode
  onToolModeChange: (mode: CanvasToolMode) => void
  editActive?: boolean
  onEditTool?: () => void
  /** Why elements cannot be edited yet; keeps the tool visible but disabled. */
  editDisabledReason?: string
  onArrangeFrames?: () => void
  zoom: number
  minZoom: number
  maxZoom: number
  hasSelection: boolean
  deviceControls?: boolean
  selectedDevice: CanvasToolbarDevice | null
  onDeviceChange?: (device: CanvasToolbarDevice) => void
  /** Why the frame device cannot change yet; keeps the controls disabled. */
  deviceDisabledReason?: string
  onZoomIn: () => void
  onZoomOut: () => void
  onSelectZoomPreset: (zoom: number) => void
  onFitToView: () => void
  onZoomToSelection: () => void
}

const TOOL_BUTTON_CLASS =
  'inline-flex size-8 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent'

/**
 * Shared floating canvas toolbar used by the Features Map and Design: tool modes
 * (Select/Hand plus optional Edit/Arrange), zoom controls and device preview
 * controls share one compact visual language and positioning.
 */
export function CanvasToolbar({
  ariaLabel,
  toolMode,
  onToolModeChange,
  editActive = false,
  onEditTool,
  editDisabledReason,
  onArrangeFrames,
  zoom,
  minZoom,
  maxZoom,
  hasSelection,
  deviceControls = false,
  selectedDevice,
  onDeviceChange,
  deviceDisabledReason,
  onZoomIn,
  onZoomOut,
  onSelectZoomPreset,
  onFitToView,
  onZoomToSelection,
}: CanvasToolbarProps) {
  const selectActive = toolMode === 'select' && !editActive
  const panActive = toolMode === 'pan' && !editActive
  return (
    <div
      role="toolbar"
      aria-label={ariaLabel}
      className="nodrag nopan nowheel flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-[10px] border border-border bg-canvas-surface p-1 shadow-[var(--shadow-composer)]"
    >
      <div role="group" aria-label="Canvas interaction tools" className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label="Select tool"
          title="Select (V)"
          aria-pressed={selectActive}
          onClick={() => onToolModeChange('select')}
          className={cn(
            TOOL_BUTTON_CLASS,
            selectActive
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
          aria-pressed={panActive}
          onClick={() => onToolModeChange('pan')}
          className={cn(
            TOOL_BUTTON_CLASS,
            panActive
              ? 'bg-accent-soft text-accent'
              : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
          )}
        >
          <Hand className="size-4" aria-hidden="true" />
        </button>
        {onEditTool ? (
          <button
            type="button"
            aria-label="Edit tool"
            title={editDisabledReason ?? 'Edit elements (E)'}
            aria-pressed={editActive}
            disabled={editDisabledReason !== undefined}
            onClick={onEditTool}
            data-testid="design-edit-tool"
            className={cn(
              TOOL_BUTTON_CLASS,
              'disabled:pointer-events-none disabled:opacity-40',
              editActive
                ? 'bg-accent-soft text-accent'
                : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <PenLine className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        {onArrangeFrames ? (
          <button
            type="button"
            aria-label="Arrange frames"
            title="Arrange frames"
            onClick={onArrangeFrames}
            className={cn(
              TOOL_BUTTON_CLASS,
              'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            <LayoutGrid className="size-4" aria-hidden="true" />
          </button>
        ) : null}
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

      {deviceControls && onDeviceChange ? (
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
                  title={
                    deviceDisabledReason ??
                    (hasSelection ? label : 'Select a frame to change its device')
                  }
                  aria-pressed={active}
                  disabled={!hasSelection || deviceDisabledReason !== undefined}
                  onClick={() => onDeviceChange(device)}
                  className={cn(
                    TOOL_BUTTON_CLASS,
                    'disabled:pointer-events-none disabled:opacity-40',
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
