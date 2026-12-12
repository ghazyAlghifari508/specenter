import { Check, Code, Eye, Focus, Monitor, Smartphone, Tablet } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DESIGN_DEVICE_LABELS, toolbarScaleForZoom } from '../domain/canvas-layout'
import type { DesignDevice } from '@/schemas/design'

export const DESIGN_DEVICES: readonly DesignDevice[] = ['desktop', 'tablet', 'mobile']

const DEVICE_ICONS: Record<DesignDevice, typeof Monitor> = {
  desktop: Monitor,
  tablet: Tablet,
  mobile: Smartphone,
}

export interface FrameToolbarProps {
  screenName: string
  device: DesignDevice
  /** Current canvas zoom; the toolbar counter-scales to a constant screen size. */
  zoom: number
  onPreview: () => void
  onDeviceChange: (device: DesignDevice) => void
  onCode: () => void
  onFocus: () => void
}

const toolbarButtonClass =
  'inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent'

/**
 * Contextual toolbar for the selected frame (p3 §18): Preview, Device,
 * Code, Focus — nothing else. It lives inside the transformed canvas so it
 * stays attached to the frame through pan/zoom, floats in the inter-frame
 * gap above the label row (never over an unrelated frame), counter-scales
 * to a constant screen size (R38.35.1 §1 — readable at fit zoom instead
 * of shrinking with the world), and swallows its own pointer presses so
 * canvas gestures never start from it.
 */
export function FrameToolbar({
  screenName,
  device,
  zoom,
  onPreview,
  onDeviceChange,
  onCode,
  onFocus,
}: FrameToolbarProps) {
  const DeviceIcon = DEVICE_ICONS[device]

  return (
    <div
      data-testid="frame-toolbar"
      role="toolbar"
      aria-label={`Frame actions for ${screenName}`}
      className="absolute -top-10 left-0 z-40 flex items-center gap-0.5 rounded-[10px] border border-border bg-canvas-surface p-1 shadow-[var(--shadow-composer)]"
      style={{
        transform: `scale(${toolbarScaleForZoom(zoom)})`,
        transformOrigin: 'left bottom',
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        aria-label={`Preview ${screenName}`}
        title="Preview"
        onClick={onPreview}
        className={toolbarButtonClass}
      >
        <Eye className="size-3.5" aria-hidden="true" />
        <span className="hidden xl:inline">Preview</span>
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Device viewport for ${screenName}: ${DESIGN_DEVICE_LABELS[device]}`}
          title="Device viewport"
          className={toolbarButtonClass}
        >
          <DeviceIcon className="size-3.5" aria-hidden="true" />
          <span className="hidden xl:inline">{DESIGN_DEVICE_LABELS[device]}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="start" sideOffset={6}>
          {DESIGN_DEVICES.map((option) => {
            const OptionIcon = DEVICE_ICONS[option]
            const active = option === device
            return (
              <DropdownMenuItem
                key={option}
                aria-checked={active}
                onClick={() => onDeviceChange(option)}
              >
                <OptionIcon className="size-3.5" aria-hidden="true" />
                <span>{DESIGN_DEVICE_LABELS[option]}</span>
                {active ? <Check className="ml-auto size-3.5" aria-hidden="true" /> : null}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        type="button"
        aria-label={`View HTML code for ${screenName}`}
        title="Code"
        onClick={onCode}
        className={toolbarButtonClass}
      >
        <Code className="size-3.5" aria-hidden="true" />
        <span className="hidden xl:inline">Code</span>
      </button>

      <button
        type="button"
        aria-label={`Focus ${screenName}`}
        title="Focus frame"
        onClick={onFocus}
        className={toolbarButtonClass}
      >
        <Focus className="size-3.5" aria-hidden="true" />
        <span className="hidden xl:inline">Focus</span>
      </button>
    </div>
  )
}
