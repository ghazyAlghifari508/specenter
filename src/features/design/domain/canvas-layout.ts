import type { DesignDevice, DesignScreen, DesignViewport } from '@/schemas/design'

/**
 * Pure canvas math for the Design workspace (R38.34). Adapted from the
 * EVVibe Studio canvas fit/track algorithms (`studio-canvas-fit.ts`) to
 * Specenter's 2D-positioned frames: fit/focus derive from the real bounds
 * of every frame (position + viewport + label header), never from a
 * hardcoded scale or a single-row track assumption.
 */

/** Low enough for Fit to show the longest row: DESIGN_MAX_SCREENS desktop frames. */
export const DESIGN_CANVAS_MIN_ZOOM = 0.02
export const DESIGN_CANVAS_MAX_ZOOM = 2

/** Label row rendered above every frame (name + device label). */
export const DESIGN_FRAME_HEADER_PX = 28
/**
 * Horizontal clearance between related variants of one screen
 * (desktop/mobile pair sitting side by side, R38.36.2 §4:
 * 64–96 world-space px).
 */
export const DESIGN_FRAME_VARIANT_GAP_PX = 80
/**
 * Horizontal clearance between unrelated screens in the single
 * automatic row (R38.36.2 §3: 120–180 world-space px).
 */
export const DESIGN_FRAME_GROUP_GAP_PX = 144
export const DESIGN_CANVAS_PADDING_PX = 96
/**
 * Legacy automatic seed grid (pre-R38.34 generation): column step 480px,
 * row step 360px — frames sized 1440×900 necessarily overlapped on it.
 * Layouts matching this pattern exactly are treated as invalid automatic
 * layouts (R38.35.1 §7) and corrected without regenerating content.
 */
export const DESIGN_LEGACY_SEED_COLUMN_STEP_PX = 480
export const DESIGN_LEGACY_SEED_ROW_STEP_PX = 360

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
 * Validates a persisted camera view. Non-finite or non-positive values are
 * rejected so the canvas safely falls back to its comfortable initial focus
 * instead of applying a broken transform.
 */
export function parseStoredCanvasView(
  viewport: { zoom: number; pan: { x: number; y: number } } | null | undefined,
): CanvasView | null {
  if (!viewport) return null
  if (!Number.isFinite(viewport.zoom) || viewport.zoom <= 0) return null
  if (!Number.isFinite(viewport.pan.x) || !Number.isFinite(viewport.pan.y)) return null
  return { zoom: clampZoom(viewport.zoom), pan: { x: viewport.pan.x, y: viewport.pan.y } }
}

/**
 * Single-row arrangement (R38.36.2, Google Stitch-style infinite
 * canvas): every frame sits in ONE continuous horizontal row,
 * left-to-right in canonical order, all sharing the same top-edge Y.
 * X advances cumulatively by each frame's ACTUAL world-space width
 * plus spacing — never by zoom-scaled sizes, viewport width, screen
 * count, or frame height. There is no wrapping and no second row,
 * however many frames exist. Consecutive frames sharing a
 * `groupKey` (desktop/mobile variants of one screen) keep the
 * smaller variant gap; unrelated neighbours use the group gap.
 * Frame heights never influence placement.
 */
export function computeInitialPositions(
  frames: readonly { id: string; width: number; height: number; groupKey?: string }[],
): Map<string, CanvasPoint> {
  const positions = new Map<string, CanvasPoint>()
  let cursorX = DESIGN_CANVAS_PADDING_PX

  for (let index = 0; index < frames.length; index++) {
    const frame = frames[index]!
    positions.set(frame.id, { x: cursorX, y: DESIGN_CANVAS_PADDING_PX })
    const next = frames[index + 1]
    const isVariant =
      next !== undefined && next.groupKey !== undefined && next.groupKey === frame.groupKey
    cursorX += frame.width + (isVariant ? DESIGN_FRAME_VARIANT_GAP_PX : DESIGN_FRAME_GROUP_GAP_PX)
  }

  return positions
}

// Geometry of the superseded R38.35.1 wrapped flow layout (page width
// 3456px, 88px gaps, 160px row gap), kept ONLY to recognise stored
// layouts that exactly match that automatic placement so they can be
// corrected layout-only (R38.36.2 §6). Never used for new placement.
const OBSOLETE_WRAPPED_PAGE_WIDTH_PX = 3456
const OBSOLETE_WRAPPED_GAP_PX = 88
const OBSOLETE_WRAPPED_ROW_GAP_PX = 160

/**
 * True when every screen's stored position exactly matches the
 * superseded wrapped automatic layout recomputed from current
 * display sizes, AND that layout actually wrapped to a second row.
 * Such a layout is identifiable automatic placement, not manual
 * intent, so it may be corrected layout-only; any deviation (a
 * dragged frame, a device switch) makes this return false and the
 * placement is preserved until the user selects Arrange frames.
 */
export function isObsoleteWrappedLayout(
  screens: readonly DesignScreen[],
  displaySizes?: ReadonlyMap<string, { width: number; height: number }>,
): boolean {
  if (screens.length === 0) return false
  let cursorX = DESIGN_CANVAS_PADDING_PX
  let cursorY = DESIGN_CANVAS_PADDING_PX
  let rowHeight = 0
  let wrapped = false

  for (const screen of screens) {
    const size = displaySizes?.get(screen.id) ?? resolveScreenViewport(screen)
    if (
      cursorX > DESIGN_CANVAS_PADDING_PX &&
      cursorX + size.width > DESIGN_CANVAS_PADDING_PX + OBSOLETE_WRAPPED_PAGE_WIDTH_PX
    ) {
      cursorX = DESIGN_CANVAS_PADDING_PX
      cursorY += rowHeight + OBSOLETE_WRAPPED_ROW_GAP_PX
      rowHeight = 0
      wrapped = true
    }
    const position = screen.position
    if (!position || position.x !== cursorX || position.y !== cursorY) return false
    cursorX += size.width + OBSOLETE_WRAPPED_GAP_PX
    rowHeight = Math.max(rowHeight, DESIGN_FRAME_HEADER_PX + size.height)
  }

  return wrapped
}

/**
 * Frame bounds for rendering: stored positions always win (§11 — never
 * rearrange previously positioned frames on visit; R38.35.1 §7/§8 — manual
 * placement, including deliberate overlap, is preserved); frames without
 * a position get their deterministic arranged slot.
 *
 * `displaySizes` carries the actual rendered frame size per screen
 * (responsive width × full-page or viewport height, R38.35.1 Part B) when
 * known; without it the device viewport stands. Bounds height always
 * includes the label header row.
 */
export function resolveFrameBounds(
  screens: readonly DesignScreen[],
  displaySizes?: ReadonlyMap<string, { width: number; height: number }>,
  positionOverrides?: ReadonlyMap<string, CanvasPoint>,
): FrameBounds[] {
  const sizeOf = (screen: DesignScreen) =>
    displaySizes?.get(screen.id) ?? resolveScreenViewport(screen)
  const initial = computeInitialPositions(
    screens.map((screen) => {
      const size = sizeOf(screen)
      return { id: screen.id, width: size.width, height: size.height, groupKey: screen.name }
    }),
  )
  return screens.map((screen) => {
    const size = sizeOf(screen)
    const position = positionOverrides?.get(screen.id) ??
      screen.position ??
      initial.get(screen.id) ?? { x: 0, y: 0 }
    return {
      screenId: screen.id,
      x: position.x,
      y: position.y,
      width: size.width,
      height: DESIGN_FRAME_HEADER_PX + size.height,
    }
  })
}

/** True when any two frame rectangles intersect (shared edges do not count). */
export function hasOverlappingFrames(bounds: readonly FrameBounds[]): boolean {
  for (let i = 0; i < bounds.length; i++) {
    for (let j = i + 1; j < bounds.length; j++) {
      const a = bounds[i]
      const b = bounds[j]
      if (!a || !b) continue
      if (
        a.x < b.x + b.width &&
        b.x < a.x + a.width &&
        a.y < b.y + b.height &&
        b.y < a.y + a.height
      ) {
        return true
      }
    }
  }
  return false
}

/**
 * True when every screen carries exactly the pre-R38.34 automatic seed
 * position for its reading-order index. Such layouts are invalid
 * automatic layouts (R38.35.1 §7), not user customization, so they may be
 * corrected layout-only; anything else is treated as intentional manual
 * placement and left alone (the explicit Arrange frames action remains
 * available for it).
 */
export function isLegacySeedLayout(screens: readonly DesignScreen[]): boolean {
  if (screens.length === 0) return false
  return screens.every((screen, index) => {
    const position = screen.position
    return (
      position !== undefined &&
      position.x === (index % 3) * DESIGN_LEGACY_SEED_COLUMN_STEP_PX &&
      position.y === Math.floor(index / 3) * DESIGN_LEGACY_SEED_ROW_STEP_PX
    )
  })
}

/**
 * Frame labels counter-scale within the screen-space overlay but never
 * shrink below their world size and never exceed 3×, so names stay
 * readable at low zoom without exploding at minimum zoom (R38.35.1 §1).
 * The overlay itself is positioned in screen space (R38.36.3 §5), so
 * only the header text block needs this readability scaling — the
 * contextual toolbar keeps a constant screen-space size instead.
 */
export function labelScaleForZoom(zoom: number): number {
  const safeZoom = zoom > 0 ? zoom : 1
  return Math.min(3, Math.max(1, 1 / clampZoom(safeZoom)))
}

/**
 * Effective scale for the header block inside the SCREEN-SPACE overlay
 * (R38.36.3 §5). In the old in-layer layout the header's net screen
 * size was `world × labelScaleForZoom × zoom` (never above ~12px at
 * fit zoom). The overlay is not scaled by zoom, so applying
 * `labelScaleForZoom` alone would inflate header text up to 3× on
 * screen at low zoom. Multiplying the compensation by zoom restores
 * the exact previous net size: 1× below zoom 1, growing with zoom
 * above it, capped at 3×.
 */
export function headerScaleForZoom(zoom: number): number {
  const safeZoom = zoom > 0 ? zoom : 1
  return Math.min(3, Math.max(1, safeZoom * labelScaleForZoom(safeZoom)))
}

/** A frame's bounds projected into canvas-container screen space. */
export interface FrameScreenRect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Projects world-space frame bounds through the current view
 * (`screen = pan + world × zoom`, R38.36.3 §5). Screen-space overlays
 * (frame header, contextual toolbar) are positioned from this rect so
 * they follow pan, zoom, and drag exactly with their frame and are
 * culled when the rect leaves the viewport — overlays never float in
 * empty canvas space after their frame has moved offscreen.
 */
export function screenRectForFrame(bound: FrameBounds, view: CanvasView): FrameScreenRect {
  return {
    x: view.pan.x + bound.x * view.zoom,
    y: view.pan.y + bound.y * view.zoom,
    width: bound.width * view.zoom,
    height: bound.height * view.zoom,
  }
}

/**
 * Whether a screen-space rect intersects the viewport
 * `[0, width] × [0, height]` (partial overlap counts as visible).
 * A zero/unmeasured viewport is treated as intersecting so overlays
 * render before the container has been measured.
 */
export function screenRectIntersectsViewport(
  rect: FrameScreenRect,
  viewportSize: { width: number; height: number },
): boolean {
  if (viewportSize.width <= 0 || viewportSize.height <= 0) return true
  return (
    rect.x + rect.width > 0 &&
    rect.y + rect.height > 0 &&
    rect.x < viewportSize.width &&
    rect.y < viewportSize.height
  )
}

/**
 * The on-screen part of a frame, relative to the frame's own top-left corner.
 * It never gets smaller than `minimum` (or the frame itself), so what is placed
 * in it stays readable and leaves the screen together with the frame.
 */
export function visiblePartOfFrame(
  rect: FrameScreenRect,
  viewportSize: { width: number; height: number },
  minimum: { width: number; height: number },
): ContentBox {
  const along = (start: number, size: number, available: number, least: number) => {
    if (available <= 0) return { start: 0, size }
    const from = Math.max(0, -start)
    const visible = Math.min(size, available - start) - from
    const length = Math.min(size, Math.max(visible, least))
    // A sliver grows into the frame, away from the edge that cuts it off.
    return { start: Math.min(from, size - length), size: length }
  }
  const horizontal = along(rect.x, rect.width, viewportSize.width, minimum.width)
  const vertical = along(rect.y, rect.height, viewportSize.height, minimum.height)
  return {
    x: horizontal.start,
    y: vertical.start,
    width: horizontal.size,
    height: vertical.size,
  }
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
 * Viewport after Arrange frames (R38.37 §2), derived from the bounds
 * computed for the NEW arrangement — never from stale pre-arrangement
 * state. A selected frame stays visible (focused at a readable zoom);
 * without a selection the viewport anchors near the beginning of the
 * single horizontal row at zoom 1, mirroring the initial view. A large
 * collection is never shrunk into an unreadable strip just to fit.
 */
export function computeArrangeView(
  bounds: readonly FrameBounds[],
  available: { width: number; height: number },
  selectedScreenId?: string | null,
): CanvasView {
  if (bounds.length === 0) return { zoom: 1, pan: { x: 0, y: 0 } }
  const selected = selectedScreenId
    ? bounds.find((bound) => bound.screenId === selectedScreenId)
    : undefined
  if (selected && available.width > 0 && available.height > 0) {
    return computeFocusView(selected, available)
  }
  const anchor = selected ?? bounds[0]!
  return {
    zoom: 1,
    pan: {
      x: DESIGN_CANVAS_PADDING_PX - anchor.x,
      y: DESIGN_CANVAS_PADDING_PX - anchor.y,
    },
  }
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
