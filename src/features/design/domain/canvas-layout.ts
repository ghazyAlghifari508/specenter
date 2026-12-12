import type { DesignDevice, DesignScreen, DesignViewport } from '@/schemas/design'

/**
 * Pure canvas math for the Design workspace (R38.34). Adapted from the
 * EVVibe Studio canvas fit/track algorithms (`studio-canvas-fit.ts`) to
 * Specenter's 2D-positioned frames: fit/focus derive from the real bounds
 * of every frame (position + viewport + label header), never from a
 * hardcoded scale or a single-row track assumption.
 */

export const DESIGN_CANVAS_MIN_ZOOM = 0.25
export const DESIGN_CANVAS_MAX_ZOOM = 2

/** Label row rendered above every frame (name + device label). */
export const DESIGN_FRAME_HEADER_PX = 28
/** Clearance between neighbouring frames, including label space. */
export const DESIGN_FRAME_GAP_PX = 56
export const DESIGN_CANVAS_PADDING_PX = 96
/** Width of the initial-placement page; rows wrap inside it. */
export const DESIGN_INITIAL_PAGE_WIDTH_PX = 3456

export interface CanvasPoint {
  x: number
  y: number
}

export interface CanvasView {
  zoom: number
  pan: CanvasPoint
}

export interface FrameBounds {
  screenId: string
  x: number
  y: number
  width: number
  height: number
}

/** Baseline device viewports (p3 §19). */
export const DESIGN_DEVICE_VIEWPORTS: Record<DesignDevice, DesignViewport> = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
}

export const DESIGN_DEVICE_LABELS: Record<DesignDevice, string> = {
  desktop: 'Desktop',
  tablet: 'Tablet',
  mobile: 'Mobile',
}

/**
 * The viewport a frame actually renders at: the per-frame device preference
 * wins (p3 §19 — switching devices changes the live frame size), otherwise
 * the screen's canonical viewport stands.
 */
export function resolveScreenViewport(screen: DesignScreen): DesignViewport {
  return screen.device ? DESIGN_DEVICE_VIEWPORTS[screen.device] : screen.viewport
}

/** Device class matching a stored viewport, for labels/fallbacks. */
export function deviceForViewport(viewport: DesignViewport): DesignDevice {
  if (viewport.width <= 430) return 'mobile'
  if (viewport.width <= 900) return 'tablet'
  return 'desktop'
}

export function clampZoom(zoom: number): number {
  return Math.min(DESIGN_CANVAS_MAX_ZOOM, Math.max(DESIGN_CANVAS_MIN_ZOOM, zoom))
}

/**
 * Deterministic initial placement (§11): left-to-right in reading order,
 * wrapping into rows, sized from each frame's ACTUAL viewport plus the
 * label header and a consistent gap. Mixed sizes never overlap and never
 * inherit a fixed grid cell.
 */
export function computeInitialPositions(
  frames: readonly { id: string; width: number; height: number }[],
): Map<string, CanvasPoint> {
  const positions = new Map<string, CanvasPoint>()
  let cursorX = DESIGN_CANVAS_PADDING_PX
  let cursorY = DESIGN_CANVAS_PADDING_PX
  let rowHeight = 0

  for (const frame of frames) {
    const totalWidth = frame.width
    const totalHeight = DESIGN_FRAME_HEADER_PX + frame.height
    if (
      cursorX > DESIGN_CANVAS_PADDING_PX &&
      cursorX + totalWidth > DESIGN_CANVAS_PADDING_PX + DESIGN_INITIAL_PAGE_WIDTH_PX
    ) {
      cursorX = DESIGN_CANVAS_PADDING_PX
      cursorY += rowHeight + DESIGN_FRAME_GAP_PX
      rowHeight = 0
    }
    positions.set(frame.id, { x: cursorX, y: cursorY })
    cursorX += totalWidth + DESIGN_FRAME_GAP_PX
    rowHeight = Math.max(rowHeight, totalHeight)
  }

  return positions
}

/**
 * Frame bounds for rendering: stored positions always win (§11 — never
 * rearrange previously positioned frames); frames without a position get
 * their deterministic initial slot.
 */
export function resolveFrameBounds(screens: readonly DesignScreen[]): FrameBounds[] {
  const initial = computeInitialPositions(
    screens.map((screen) => {
      const viewport = resolveScreenViewport(screen)
      return { id: screen.id, width: viewport.width, height: viewport.height }
    }),
  )
  return screens.map((screen) => {
    const viewport = resolveScreenViewport(screen)
    const position = screen.position ?? initial.get(screen.id) ?? { x: 0, y: 0 }
    return {
      screenId: screen.id,
      x: position.x,
      y: position.y,
      width: viewport.width,
      height: DESIGN_FRAME_HEADER_PX + viewport.height,
    }
  })
}

export interface ContentBox {
  x: number
  y: number
  width: number
  height: number
}

/** Bounding box over all frame bounds (the padded content box). */
export function computeContentBox(bounds: readonly FrameBounds[]): ContentBox | null {
  if (bounds.length === 0) return null
  const minX = Math.min(...bounds.map((b) => b.x))
  const minY = Math.min(...bounds.map((b) => b.y))
  const maxX = Math.max(...bounds.map((b) => b.x + b.width))
  const maxY = Math.max(...bounds.map((b) => b.y + b.height))
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

function fitBoxToAvailable(
  box: ContentBox,
  available: { width: number; height: number },
  paddingPx: number,
  maxZoomCap: number,
): CanvasView {
  const usableWidth = Math.max(1, available.width - paddingPx * 2)
  const usableHeight = Math.max(1, available.height - paddingPx * 2)
  const zoom = Math.min(
    maxZoomCap,
    clampZoom(Math.min(usableWidth / box.width, usableHeight / box.height)),
  )
  return {
    zoom,
    pan: {
      x: (available.width - box.width * zoom) / 2 - box.x * zoom,
      y: (available.height - box.height * zoom) / 2 - box.y * zoom,
    },
  }
}

/**
 * Fit every frame into the visible canvas (§17): zoom and pan derive from
 * the actual content bounds, clamped to the canonical zoom limits.
 */
export function computeFitView(
  bounds: readonly FrameBounds[],
  available: { width: number; height: number },
): CanvasView {
  const box = computeContentBox(bounds)
  if (!box) return { zoom: 1, pan: { x: 0, y: 0 } }
  return fitBoxToAvailable(box, available, 48, DESIGN_CANVAS_MAX_ZOOM)
}

/**
 * Focus one frame (§21): centre it unclipped. The frame keeps its position;
 * only the viewport changes. Very large frames zoom out to fit; small
 * frames zoom in up to a readable cap instead of exploding to max zoom.
 */
export function computeFocusView(
  bound: FrameBounds,
  available: { width: number; height: number },
): CanvasView {
  return fitBoxToAvailable(bound, available, 64, 1.25)
}

/**
 * Zoom anchored at a canvas-relative pointer (§16): the content point under
 * the pointer stays under the pointer at the new zoom.
 */
export function zoomAtPoint(view: CanvasView, point: CanvasPoint, nextZoom: number): CanvasView {
  const zoom = clampZoom(nextZoom)
  if (view.zoom === zoom) return view
  const ratio = zoom / view.zoom
  return {
    zoom,
    pan: {
      x: point.x - (point.x - view.pan.x) * ratio,
      y: point.y - (point.y - view.pan.y) * ratio,
    },
  }
}

/** Screen-space delta → canvas-space delta (drag math at any zoom, §14). */
export function screenDeltaToCanvas(delta: CanvasPoint, zoom: number): CanvasPoint {
  const safeZoom = zoom === 0 ? 1 : zoom
  return { x: delta.x / safeZoom, y: delta.y / safeZoom }
}
