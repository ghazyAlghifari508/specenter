import { memo, type ReactNode } from 'react'
import { AlertTriangle, Monitor, Smartphone, Tablet } from 'lucide-react'
import type { DesignScreen } from '@/schemas/design'
import {
  DESIGN_DEVICE_LABELS,
  DESIGN_FRAME_HEADER_PX,
  deviceForViewport,
  resolveScreenViewport,
  type FrameBounds,
} from '../domain/canvas-layout'

const DEVICE_ICONS = {
  desktop: Monitor,
  tablet: Tablet,
  mobile: Smartphone,
} as const

export interface DesignFrameProps {
  screen: DesignScreen
  bounds: FrameBounds
  /** Canonical document for this frame (stored HTML or deterministic build). */
  html: string
  selected: boolean
  dragging: boolean
  panMode: boolean
  /** Label counter-scale for current zoom (R38.35.1 §1): ≥1, capped. */
  labelScale: number
  onSelectRequest: () => void
  toolbar?: ReactNode
}

/**
 * One design frame on the canvas (p3 §12/§24): a label row outside the
 * frame (canonical screen name + device label) above a live HTML surface.
 *
 * The document renders in a fully sandboxed iframe (`sandbox=""` — no
 * allow-scripts, no allow-same-origin) so frame markup can never reach the
 * app DOM, storage, or network (§8). In canvas mode the iframe takes no
 * pointer events; an overlay owns selection/drag/pan gestures instead
 * (§23). The component is memoised on stable inputs so selection, pan,
 * zoom, and sidebar changes never reload the document (§31).
 */
export const DesignFrame = memo(function DesignFrame({
  screen,
  bounds,
  html,
  selected,
  dragging,
  panMode,
  labelScale,
  onSelectRequest,
  toolbar,
}: DesignFrameProps) {
  const viewport = resolveScreenViewport(screen)
  const device = screen.device ?? deviceForViewport(viewport)
  const DeviceIcon = DEVICE_ICONS[device]
  const hasDocument = html.trim().length > 0
  // Actual rendered content size (R38.35.1 Part B): bounds height includes
  // the label header; the rest is the frame surface (full-page or viewport).
  const contentHeight = bounds.height - DESIGN_FRAME_HEADER_PX

  return (
    <article
      data-testid="design-frame"
      data-frame-id={screen.id}
      data-screen-id={screen.id}
      aria-label={`Frame ${screen.name}`}
      className="absolute flex flex-col select-none"
      style={{
        left: bounds.x,
        top: bounds.y,
        width: bounds.width,
        zIndex: dragging ? 40 : selected ? 30 : 10,
      }}
    >
      {selected ? toolbar : null}

      <div
        className="flex h-7 items-center justify-between gap-2 px-0.5"
        style={{ transform: `scale(${labelScale})`, transformOrigin: '0 100%' }}
      >
        <button
          type="button"
          data-canvas-gesture-surface=""
          title={screen.name}
          aria-label={`Select frame ${screen.name}`}
          aria-pressed={selected}
          onClick={() => {
            if (!panMode) onSelectRequest()
          }}
          className="flex min-w-0 items-center gap-1.5 text-left text-[12px] font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <DeviceIcon className="size-3.5 shrink-0 text-foreground-secondary" aria-hidden="true" />
          <span className="truncate">{screen.name}</span>
        </button>
        <span className="shrink-0 text-[11px] text-foreground-secondary">
          {DESIGN_DEVICE_LABELS[device]} · {bounds.width}×{contentHeight}
        </span>
      </div>

      <div
        className={`relative overflow-hidden rounded-[10px] border bg-white ${
          selected ? 'border-accent outline-2 outline-offset-2 outline-accent' : 'border-border'
        }`}
        style={{ width: bounds.width, height: contentHeight }}
      >
        {hasDocument ? (
          <iframe
            title={screen.name}
            sandbox=""
            srcDoc={html}
            data-testid="design-frame-iframe"
            className="pointer-events-none absolute inset-0 block border-0 bg-white"
            style={{ width: bounds.width, height: contentHeight }}
          />
        ) : (
          // One failed frame never takes the canvas down (§28): concise,
          // local recovery copy inside the frame bounds.
          <div
            className="flex size-full flex-col items-center justify-center gap-2 bg-background px-6 text-center"
            role="status"
          >
            <AlertTriangle className="size-5 text-warning" aria-hidden="true" />
            <p className="text-[13px] font-semibold text-foreground">Preview unavailable</p>
            <p className="max-w-[320px] text-[12px] text-foreground-secondary">
              HTML for “{screen.name}” is missing, so this frame cannot be rendered yet.
            </p>
          </div>
        )}

        {/* Gesture overlay: owns select/drag/pan hits in canvas mode (§23). */}
        <div
          className={`absolute inset-0 ${panMode ? 'cursor-grab' : 'cursor-default'}`}
          data-frame-hit-area={screen.id}
        />
      </div>
    </article>
  )
})
