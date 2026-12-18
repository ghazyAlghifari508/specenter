import {
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
} from '@/features/feature-canvas/components/canvas-zoom-controls'
import { measureSitemapNodeHeight, SITEMAP_NODE_WIDTH } from '../layout/sitemap-layout'
import type { SitemapNodePosition, SitemapPage, SitemapViewportState } from './sitemap-schema'

export interface SitemapBounds {
  x: number
  y: number
  width: number
  height: number
}

export const SITEMAP_FIT_PADDING_RATIO = 0.16
export const SITEMAP_FIT_MAX_ZOOM = 1

export function computeSitemapBounds(
  pages: readonly SitemapPage[],
  positions: Readonly<Record<string, SitemapNodePosition>>,
): SitemapBounds | null {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const page of pages) {
    const position = positions[page.id]
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
      continue
    }
    minX = Math.min(minX, position.x)
    minY = Math.min(minY, position.y)
    maxX = Math.max(maxX, position.x + SITEMAP_NODE_WIDTH)
    maxY = Math.max(maxY, position.y + measureSitemapNodeHeight(page))
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  }
}

export function clampSitemapZoom(zoom: number): number {
  return Math.max(MIN_CANVAS_ZOOM, Math.min(MAX_CANVAS_ZOOM, zoom))
}

/**
 * Computes a readable, centered viewport for the complete sitemap bounds.
 * The camera never zooms beyond 100% for small content and never goes below
 * the shared canvas minimum, even if old coordinates are unusually spread.
 */
export function computeSitemapFitViewport(options: {
  bounds: SitemapBounds
  canvasWidth: number
  canvasHeight: number
  padding?: number
  maxZoom?: number
}): SitemapViewportState {
  const { bounds, canvasWidth, canvasHeight } = options
  const padding = options.padding ?? SITEMAP_FIT_PADDING_RATIO
  const maxZoom = options.maxZoom ?? SITEMAP_FIT_MAX_ZOOM
  const safeWidth = Math.max(1, canvasWidth)
  const safeHeight = Math.max(1, canvasHeight)
  const usableWidth = Math.max(1, safeWidth * (1 - padding * 2))
  const usableHeight = Math.max(1, safeHeight * (1 - padding * 2))
  const contentWidth = Math.max(1, bounds.width)
  const contentHeight = Math.max(1, bounds.height)
  const rawZoom = Math.min(usableWidth / contentWidth, usableHeight / contentHeight)
  const zoom = Math.max(
    MIN_CANVAS_ZOOM,
    Math.min(Math.min(maxZoom, MAX_CANVAS_ZOOM), Number(rawZoom.toFixed(4))),
  )
  const centerX = bounds.x + bounds.width / 2
  const centerY = bounds.y + bounds.height / 2
  return {
    x: Math.round(safeWidth / 2 - centerX * zoom),
    y: Math.round(safeHeight / 2 - centerY * zoom),
    zoom,
  }
}

/**
 * A saved viewport is reusable only when it uses finite values inside the
 * shared zoom limits and still intersects a meaningful part of the current
 * sitemap bounds on the measured canvas. Stale/off-canvas cameras fall back
 * to a fresh fit instead of restoring an arbitrary position.
 */
export function isSitemapViewportValid(options: {
  viewport: SitemapViewportState | null | undefined
  bounds: SitemapBounds | null
  canvasWidth: number
  canvasHeight: number
}): boolean {
  const { viewport, bounds, canvasWidth, canvasHeight } = options
  if (!viewport) {
    return false
  }
  if (
    !Number.isFinite(viewport.x) ||
    !Number.isFinite(viewport.y) ||
    !Number.isFinite(viewport.zoom)
  ) {
    return false
  }
  if (viewport.zoom < MIN_CANVAS_ZOOM - 0.001 || viewport.zoom > MAX_CANVAS_ZOOM + 0.001) {
    return false
  }
  if (!bounds) {
    return true
  }
  if (canvasWidth <= 0 || canvasHeight <= 0) {
    return true
  }
  const left = bounds.x * viewport.zoom + viewport.x
  const top = bounds.y * viewport.zoom + viewport.y
  const right = (bounds.x + bounds.width) * viewport.zoom + viewport.x
  const bottom = (bounds.y + bounds.height) * viewport.zoom + viewport.y
  const visibleWidth = Math.min(canvasWidth, right) - Math.max(0, left)
  const visibleHeight = Math.min(canvasHeight, bottom) - Math.max(0, top)
  const minVisibleWidth = Math.min(32, Math.max(1, bounds.width * viewport.zoom * 0.1))
  const minVisibleHeight = Math.min(32, Math.max(1, bounds.height * viewport.zoom * 0.1))
  return visibleWidth > minVisibleWidth && visibleHeight > minVisibleHeight
}

/**
 * Keeps manually placed nodes while rejecting stale/off-canvas coordinates
 * far outside the deterministic layout bounds. This prevents old coordinates
 * from forcing an unusable extreme fit while preserving normal drag edits.
 */
export function resolveRenderableSitemapPositions(
  state: {
    pages: readonly SitemapPage[]
    positions: Readonly<Record<string, SitemapNodePosition>>
  },
  layoutPositions: Readonly<Record<string, SitemapNodePosition>>,
): Record<string, SitemapNodePosition> {
  const result: Record<string, SitemapNodePosition> = {}
  const layoutBounds = computeSitemapBounds(state.pages, layoutPositions)
  const marginX = Math.max(2400, (layoutBounds?.width ?? 0) * 2)
  const marginY = Math.max(2400, (layoutBounds?.height ?? 0) * 2)
  for (const page of state.pages) {
    const stored = state.positions[page.id]
    const fallback = layoutPositions[page.id] ?? { x: 0, y: 0 }
    if (
      stored &&
      Number.isFinite(stored.x) &&
      Number.isFinite(stored.y) &&
      (!layoutBounds ||
        (stored.x >= layoutBounds.x - marginX &&
          stored.x <= layoutBounds.x + layoutBounds.width + marginX &&
          stored.y >= layoutBounds.y - marginY &&
          stored.y <= layoutBounds.y + layoutBounds.height + marginY))
    ) {
      result[page.id] = stored
    } else {
      result[page.id] = fallback
    }
  }
  return result
}
