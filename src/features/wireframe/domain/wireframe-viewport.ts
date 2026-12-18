import type { CanvasPoint, CanvasView } from '@/features/design/domain/canvas-layout'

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
