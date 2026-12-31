import { memo, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { AlertTriangle, Monitor, Smartphone, Tablet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DesignScreen } from '@/schemas/design'
import {
  DESIGN_FRAME_HEADER_PX,
  deviceForViewport,
  resolveScreenViewport,
  screenRectForFrame,
  screenRectIntersectsViewport,
  visiblePartOfFrame,
  type CanvasView,
  type FrameBounds,
} from '../domain/canvas-layout'
import { prepareFrameHtmlForDisplay } from '../domain/frame-document'
import type {
  DesignFrameFailure,
  DesignFrameStatus,
  DesignPlannedFrame,
} from '../domain/generation/provisional-design'

const DEVICE_ICONS = {
  desktop: Monitor,
  tablet: Tablet,
  mobile: Smartphone,
} as const

const FRAME_STATUS_LABELS: Partial<Record<DesignFrameStatus, string>> = {
  queued: 'Queued',
  generating: 'Generating',
  validating: 'Checking',
}

const FRAME_FAILURE_MESSAGES: Partial<Record<DesignFrameFailure, string>> = {
  timeout: 'This frame took too long to generate.',
}

export interface DesignFrameProps {
  screen: DesignScreen
  /** World-space bounds; height includes the screen-space header zone. */
  bounds: FrameBounds
  /** Canonical document for this frame (stored HTML or deterministic build). */
  html: string
  /** State of a planned frame whose content does not exist yet. */
  generation?: DesignFrameStatus
  selected: boolean
  dragging: boolean
  panMode: boolean
  /** Edit-tool surface: scripts are enabled ONLY for the trusted bridge. */
  editing?: boolean
  editingHtml?: string
  onIframeRef?: (screenId: string, iframe: HTMLIFrameElement | null) => void
}

/** Bounds are recomputed per render; equal geometry must not re-render a frame. */
function sameFrameProps(previous: DesignFrameProps, next: DesignFrameProps): boolean {
  return (
    previous.screen.id === next.screen.id &&
    previous.screen.name === next.screen.name &&
    previous.bounds.x === next.bounds.x &&
    previous.bounds.y === next.bounds.y &&
    previous.bounds.width === next.bounds.width &&
    previous.bounds.height === next.bounds.height &&
    previous.html === next.html &&
    previous.generation === next.generation &&
    previous.selected === next.selected &&
    previous.dragging === next.dragging &&
    previous.panMode === next.panMode &&
    previous.editing === next.editing &&
    previous.editingHtml === next.editingHtml &&
    previous.onIframeRef === next.onIframeRef
  )
}

/**
 * One design frame surface on the canvas (p3 §12/§24): the live HTML
 * surface only. The frame header (device icon + screen name) and the
 * contextual toolbar are NOT rendered here — they live in
 * {@link DesignFrameScreenOverlay}, a true screen-space layer
 * (R38.36.3 §5), so no overlay text can detach from its frame while
 * panning or zooming, and offscreen frames leave no orphaned labels.
 * Dimension labels are not shown on the canvas at all (§4); device
 * dimensions remain available in the Preview dialog.
 *
 * The document renders in a fully sandboxed iframe (`sandbox=""` — no
 * allow-scripts, no allow-same-origin) so frame markup can never reach
 * the app DOM, storage, or network (§8). In canvas mode the iframe takes no
 * pointer events; an overlay owns selection/drag/pan gestures instead
 * (§23). The component is memoised on stable inputs so selection, pan,
 * zoom, and sidebar changes never reload the document (§31).
 */
export const DesignFrame = memo(function DesignFrame({
  screen,
  bounds,
  html,
  generation,
  selected,
  dragging,
  panMode,
  editing = false,
  editingHtml,
  onIframeRef,
}: DesignFrameProps) {
  const hasDocument = html.trim().length > 0
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  useEffect(() => {
    onIframeRef?.(screen.id, iframeRef.current)
    return () => onIframeRef?.(screen.id, null)
  }, [onIframeRef, screen.id, hasDocument])
  // Actual rendered content size (R38.35.1 Part B): bounds height includes
  // the header zone reserved above the surface; the rest is the frame
  // surface (full-page or viewport height, floored by the device viewport
  // per R38.36.3 §1 via resolveFrameDisplaySize). The app background of
  // the document fills this surface because the iframe is exactly this
  // size and the display preparation keeps html/body at min-height 100%.
  const contentHeight = bounds.height - DESIGN_FRAME_HEADER_PX
  const displayHtml = useMemo(() => prepareFrameHtmlForDisplay(html), [html])
  const interactive = editing && !panMode
  const editSurface = editing
  const renderedHtml = editSurface ? (editingHtml ?? '') : displayHtml
  const working = generation === 'generating' || generation === 'validating'

  return (
    <article
      data-testid="design-frame"
      data-frame-id={screen.id}
      data-screen-id={screen.id}
      data-frame-status={generation}
      aria-label={`Frame ${screen.name}`}
      aria-busy={working || undefined}
      className="absolute select-none"
      style={{
        left: bounds.x,
        top: bounds.y,
        width: bounds.width,
        zIndex: dragging ? 40 : selected ? 30 : 10,
      }}
    >
      <div
        className={`relative overflow-hidden rounded-[10px] border ${
          generation && !hasDocument ? 'bg-surface' : 'bg-white'
        } ${
          selected ? 'border-accent outline-2 outline-offset-2 outline-accent' : 'border-border'
        }`}
        style={{
          width: bounds.width,
          height: contentHeight,
          marginTop: DESIGN_FRAME_HEADER_PX,
        }}
      >
        {hasDocument ? (
          <iframe
            ref={iframeRef}
            title={screen.name}
            sandbox={editSurface ? 'allow-scripts' : ''}
            srcDoc={renderedHtml}
            data-testid="design-frame-iframe"
            data-editing={interactive ? 'true' : 'false'}
            className={`absolute inset-0 block border-0 bg-white ${
              interactive ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            style={{ width: bounds.width, height: contentHeight }}
          />
        ) : generation ? (
          // The layout is unknown until it is generated, so the surface only
          // shows the frame and whether it is being worked on.
          <div
            data-testid="design-frame-placeholder"
            className={`absolute inset-0 ${working ? 'design-frame-shimmer' : ''}`}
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

        {/* Gesture overlay: owns select/drag/pan hits in canvas mode (§23).
            In active Edit mode the iframe itself owns pointer events so real
            elements can be selected; pan mode restores the overlay. */}
        {!interactive ? (
          <div
            className={`absolute inset-0 ${panMode ? 'cursor-grab' : 'cursor-default'}`}
            data-frame-hit-area={screen.id}
          />
        ) : null}
      </div>
    </article>
  )
}, sameFrameProps)

/** Room the message and its action need, in screen pixels. */
const RECOVERY_MIN_SIZE = { width: 160, height: 96 }

/**
 * Explains, inside the frame, why it has no content and offers to generate only
 * this frame again.
 */
function FrameRecovery({
  frame,
  blocked,
  onRetry,
}: {
  frame: DesignPlannedFrame
  /** Another generation of this design is still running. */
  blocked: boolean
  onRetry: () => void
}) {
  const failed = frame.status === 'failed'
  const message = failed
    ? ((frame.failure && FRAME_FAILURE_MESSAGES[frame.failure]) ?? "Couldn't generate this frame.")
    : "This frame wasn't generated."
  // A configuration failure repeats until the service itself is fixed.
  const retryable = frame.failure !== 'configuration'
  return (
    <div
      data-testid="design-frame-recovery"
      className="flex max-w-full flex-col items-center gap-2 px-3 text-center"
    >
      <p
        role={failed ? 'alert' : undefined}
        className="text-[13px] leading-[18px] font-medium text-foreground"
      >
        {message}
      </p>
      {retryable ? (
        <Button
          variant="secondary"
          size="sm"
          className="pointer-events-auto h-7 px-2.5"
          disabled={blocked}
          title={blocked ? 'Available when the current generation ends' : undefined}
          aria-label={`Retry frame ${frame.name}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onRetry}
        >
          Retry frame
        </Button>
      ) : null}
    </div>
  )
}

export interface DesignFrameScreenOverlayProps {
  screen: DesignScreen
  /** Rendered world-space bounds (drag position applied by the canvas). */
  bound: FrameBounds
  view: CanvasView
  /** Measured canvas container size; zero means not yet measured. */
  viewportSize: { width: number; height: number }
  selected: boolean
  panMode: boolean
  /** Effective header scale in screen space (`headerScaleForZoom`): ≥1, capped. */
  headerScale: number
  onSelectRequest: () => void
  /** Contextual toolbar for the selected frame; rendered only when selected. */
  toolbar?: ReactNode
  /** Planned frame without content; undefined once the frame is ready. */
  planned?: DesignPlannedFrame
  retryBlocked?: boolean
  onRetryFrame?: (frameId: string) => void
}

/**
 * Screen-space overlay for one frame (R38.36.3 §5): the header (device
 * icon + screen name ONLY — no canvas dimension labels, §4) and the
 * selected frame's contextual toolbar, positioned from the frame's
 * projected screen rect so every part follows pan, zoom, and drag
 * exactly with the frame surface. Frames fully outside the viewport
 * render nothing — no floating labels or orphaned toolbars in empty
 * canvas space. The toolbar keeps a constant readable screen-space
 * size; the header uses the zoom-compensated `headerScale` so its net
 * screen size matches the previous in-layer rendering exactly (no
 * inflation at fit zoom).
 */
export function DesignFrameScreenOverlay({
  screen,
  bound,
  view,
  viewportSize,
  selected,
  panMode,
  headerScale,
  onSelectRequest,
  toolbar,
  planned,
  retryBlocked = false,
  onRetryFrame,
}: DesignFrameScreenOverlayProps) {
  const rect = screenRectForFrame(bound, view)
  if (!screenRectIntersectsViewport(rect, viewportSize)) return null

  const device = screen.device ?? deviceForViewport(resolveScreenViewport(screen))
  const DeviceIcon = DEVICE_ICONS[device]
  const headerVisualHeight = DESIGN_FRAME_HEADER_PX * headerScale
  const surfaceTop = rect.y + DESIGN_FRAME_HEADER_PX * view.zoom
  const statusLabel = planned ? FRAME_STATUS_LABELS[planned.status] : undefined
  const unfinished = planned?.status === 'failed' || planned?.status === 'cancelled'
  const recoveryArea = visiblePartOfFrame(
    { ...rect, y: surfaceTop, height: rect.height - DESIGN_FRAME_HEADER_PX * view.zoom },
    viewportSize,
    RECOVERY_MIN_SIZE,
  )

  return (
    <div
      data-frame-overlay={screen.id}
      data-frame-id={screen.id}
      className="pointer-events-none absolute"
      style={{ left: rect.x, top: surfaceTop, width: rect.width, height: 0 }}
    >
      <div
        data-frame-header={screen.id}
        className="@container absolute bottom-0 left-0 flex h-7 items-center gap-2 px-0.5"
        style={{
          width: rect.width / headerScale,
          transform: `scale(${headerScale})`,
          transformOrigin: '0 100%',
        }}
      >
        <button
          type="button"
          data-canvas-gesture-surface=""
          title={screen.name}
          aria-label={`Select frame ${screen.name}`}
          aria-pressed={selected}
          onPointerDown={(event) => {
            // In selection/edit mode the title is a selectable control; keep
            // its click from being swallowed by canvas pointer capture. In pan
            // mode the header stays part of the pannable surface.
            if (!panMode) event.stopPropagation()
          }}
          onClick={() => {
            if (!panMode) onSelectRequest()
          }}
          className="pointer-events-auto flex min-w-0 items-center gap-1.5 text-left text-[12px] font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <DeviceIcon className="size-3.5 shrink-0 text-foreground-secondary" aria-hidden="true" />
          <span className="truncate">{screen.name}</span>
        </button>
        {statusLabel ? (
          // Zoomed out, the frame name matters more than its status.
          <span className="min-w-0 shrink-[1000] truncate text-[12px] text-foreground-muted @max-[11rem]:hidden">
            {statusLabel}
          </span>
        ) : null}
      </div>
      {planned && unfinished && onRetryFrame ? (
        // Screen-space, inside the part of the frame that is on screen, so the
        // message and its action stay readable at any zoom and screen size.
        <div
          className="absolute flex items-center justify-center overflow-hidden"
          style={{
            left: recoveryArea.x,
            top: recoveryArea.y,
            width: recoveryArea.width,
            height: recoveryArea.height,
          }}
        >
          <FrameRecovery
            frame={planned}
            blocked={retryBlocked}
            onRetry={() => onRetryFrame(planned.id)}
          />
        </div>
      ) : null}
      {selected && toolbar ? (
        <div
          className="pointer-events-auto absolute left-0"
          style={{ bottom: headerVisualHeight + 4 }}
        >
          {toolbar}
        </div>
      ) : null}
    </div>
  )
}
