import type { CanvasPoint, CanvasView } from '@/features/design/domain/canvas-layout'
import type { WireframeViewportState } from './wireframe-schema'

export interface WireframeFocusBounds {
  x: number
  y: number
  width: number
  height: number
}

export const WIREFRAME_MIN_ZOOM = 0.15
export const WIREFRAME_MAX_ZOOM = 2

export function clampWireframeZoom(zoom: number): number {
  return Math.min(WIREFRAME_MAX_ZOOM, Math.max(WIREFRAME_MIN_ZOOM, zoom))
}

export function zoomWireframeViewAtPoint(
  view: CanvasView,
  point: CanvasPoint,
  nextZoom: number,
): CanvasView {
  const zoom = clampWireframeZoom(nextZoom)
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

export function isFiniteWireframeViewport(
  viewport: WireframeViewportState | null | undefined,
): viewport is WireframeViewportState {
  if (!viewport) return false
  if (!Number.isFinite(viewport.x) || !Number.isFinite(viewport.y)) return false
  if (!Number.isFinite(viewport.zoom) || viewport.zoom <= 0) return false
  if (
    viewport.canvasWidth !== undefined &&
    (!Number.isFinite(viewport.canvasWidth) || viewport.canvasWidth <= 0)
  ) {
    return false
  }
  if (
    viewport.canvasHeight !== undefined &&
    (!Number.isFinite(viewport.canvasHeight) || viewport.canvasHeight <= 0)
  ) {
    return false
  }
  return true
}

/**
 * A saved viewport is compatible when it is finite and the canvas dimensions
 * it was captured at are plausibly close to the current measured box. Normal
 * window/panel resizes remain compatible; a viewport captured for a radically
 * different canvas safely falls back to the computed initial focus.
 */
export function isWireframeViewportCompatible(
  viewport: WireframeViewportState | null | undefined,
  available: { width: number; height: number },
): viewport is WireframeViewportState {
  if (!isFiniteWireframeViewport(viewport)) return false
  if (available.width <= 0 || available.height <= 0) return true
  const checkAxis = (saved: number | undefined, current: number) => {
    if (saved === undefined) return true
    const larger = Math.max(saved, current)
    if (larger <= 0) return true
    return Math.abs(saved - current) / larger <= 0.5
  }
  return (
    checkAxis(viewport.canvasWidth, available.width) &&
    checkAxis(viewport.canvasHeight, available.height)
  )
}

export function computeWireframeFocusView(
  bound: WireframeFocusBounds,
  available: { width: number; height: number },
): CanvasView {
  const padding = 64
  const usableWidth = Math.max(1, available.width - padding * 2)
  const usableHeight = Math.max(1, available.height - padding * 2)
  const zoom = clampWireframeZoom(
    Math.min(
      1.25,
      usableWidth / Math.max(1, bound.width),
      usableHeight / Math.max(1, bound.height),
    ),
  )
  return {
    zoom,
    pan: {
      x: (available.width - bound.width * zoom) / 2 - bound.x * zoom,
      y: (available.height - bound.height * zoom) / 2 - bound.y * zoom,
    },
  }
}

function combineBounds(a: WireframeFocusBounds, b: WireframeFocusBounds): WireframeFocusBounds {
  const minX = Math.min(a.x, b.x)
  const minY = Math.min(a.y, b.y)
  const maxX = Math.max(a.x + a.width, b.x + b.width)
  const maxY = Math.max(a.y + a.height, b.y + b.height)
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/**
 * Comfortable initial framing computed from the real frame dimensions and
 * canvas box: focuses the primary/first relevant screen, and includes the
 * next screen only when both still fit at a readable zoom. Never equivalent
 * to Fit All for long rows.
 */
export function computeWireframeInitialFocusView(
  bounds: readonly WireframeFocusBounds[],
  available: { width: number; height: number },
): CanvasView {
  const first = bounds[0]
  if (!first) {
    return { zoom: 1, pan: { x: 0, y: 0 } }
  }
  if (available.width <= 0 || available.height <= 0) {
    return { zoom: 1, pan: { x: 0, y: 0 } }
  }
  const single = computeWireframeFocusView(first, available)
  const second = bounds[1]
  if (!second) return single
  const combined = computeWireframeFocusView(combineBounds(first, second), available)
  const readableFloor = Math.max(0.5, single.zoom * 0.75)
  return combined.zoom >= readableFloor ? combined : single
}
