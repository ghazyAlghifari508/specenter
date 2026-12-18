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
export const SITEMAP_FOCUS_PADDING_RATIO = 0.08
/** Below this on-screen width, page titles and section rows stop being readable. */
export const SITEMAP_MIN_READABLE_NODE_WIDTH = 120
const SITEMAP_VIEWPORT_SIZE_TOLERANCE_RATIO = 0.28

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

export function getSitemapReadableZoom(): number {
  return clampSitemapZoom(SITEMAP_MIN_READABLE_NODE_WIDTH / SITEMAP_NODE_WIDTH)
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
 * A saved camera is reusable whenever it has finite coordinates inside the
 * shared zoom limits. Exploring an empty part of the canvas is valid user
 * intent, so content intersection must not invalidate it.
 */
export function isSitemapViewportValid(
  viewport: SitemapViewportState | null | undefined,
): viewport is SitemapViewportState {
  if (!viewport) {
    return false
  }
  return (
    Number.isFinite(viewport.x) &&
    Number.isFinite(viewport.y) &&
    Number.isFinite(viewport.zoom) &&
    viewport.zoom >= MIN_CANVAS_ZOOM - 0.001 &&
    viewport.zoom <= MAX_CANVAS_ZOOM + 0.001
  )
}

export function hasVisibleSitemapPage(options: {
  viewport: SitemapViewportState
  pages: readonly SitemapPage[]
  positions: Readonly<Record<string, SitemapNodePosition>>
  canvasWidth: number
  canvasHeight: number
}): boolean {
  const { viewport, pages, positions, canvasWidth, canvasHeight } = options
  if (!isSitemapViewportValid(viewport) || canvasWidth <= 0 || canvasHeight <= 0) {
    return false
  }
  for (const page of pages) {
    const position = positions[page.id]
    if (!position) {
      continue
    }
    const screenWidth = SITEMAP_NODE_WIDTH * viewport.zoom
    const screenHeight = measureSitemapNodeHeight(page) * viewport.zoom
    const left = position.x * viewport.zoom + viewport.x
    const top = position.y * viewport.zoom + viewport.y
    const visibleWidth = Math.min(canvasWidth, left + screenWidth) - Math.max(0, left)
    const visibleHeight = Math.min(canvasHeight, top + screenHeight) - Math.max(0, top)
    if (
      visibleWidth >= Math.min(80, screenWidth * 0.4) &&
      visibleHeight >= Math.min(60, screenHeight * 0.4)
    ) {
      return true
    }
  }
  return false
}

/**
 * Selects the camera used on first open. Wide canvases frame the complete
 * hierarchy when it is still readable. Narrow canvases focus on the root and
 * its nearest pages instead of shrinking the graph to the minimum zoom.
 */
export function computeSitemapInitialViewport(options: {
  pages: readonly SitemapPage[]
  positions: Readonly<Record<string, SitemapNodePosition>>
  canvasWidth: number
  canvasHeight: number
}): SitemapViewportState | null {
  const { pages, positions, canvasWidth, canvasHeight } = options
  const fullBounds = computeSitemapBounds(pages, positions)
  if (!fullBounds) {
    return null
  }
  const fullFit = computeSitemapFitViewport({
    bounds: fullBounds,
    canvasWidth,
    canvasHeight,
  })
  const readableZoom = getSitemapReadableZoom()
  if (fullFit.zoom >= readableZoom) {
    return { ...fullFit, canvasWidth, canvasHeight }
  }

  const root = pages.find((page) => page.parentPageId === null) ?? pages[0]
  if (!root) {
    return { ...fullFit, canvasWidth, canvasHeight }
  }
  const includedIds = new Set<string>([root.id])
  const rootPosition = positions[root.id]
  if (!rootPosition) {
    return { ...fullFit, canvasWidth, canvasHeight }
  }
  const rootCenterX = rootPosition.x + SITEMAP_NODE_WIDTH / 2
  const childrenByParent = new Map<string, SitemapPage[]>()
  for (const page of pages) {
    if (!page.parentPageId) {
      continue
    }
    const list = childrenByParent.get(page.parentPageId) ?? []
    list.push(page)
    childrenByParent.set(page.parentPageId, list)
  }
  const depthById = new Map<string, number>([[root.id, 0]])
  const depthQueue = [root.id]
  while (depthQueue.length > 0) {
    const parentId = depthQueue.shift()
    if (!parentId) {
      continue
    }
    for (const child of childrenByParent.get(parentId) ?? []) {
      if (depthById.has(child.id)) {
        continue
      }
      depthById.set(child.id, (depthById.get(parentId) ?? 0) + 1)
      depthQueue.push(child.id)
    }
  }

  while (true) {
    let nearest: SitemapPage | null = null
    let nearestDepth = Number.POSITIVE_INFINITY
    let nearestDistance = Number.POSITIVE_INFINITY
    for (const page of pages) {
      if (includedIds.has(page.id) || !page.parentPageId || !includedIds.has(page.parentPageId)) {
        continue
      }
      const position = positions[page.id]
      if (!position) {
        continue
      }
      const depth = depthById.get(page.id) ?? Number.POSITIVE_INFINITY
      const distance = Math.abs(position.x + SITEMAP_NODE_WIDTH / 2 - rootCenterX)
      if (depth < nearestDepth || (depth === nearestDepth && distance < nearestDistance)) {
        nearest = page
        nearestDepth = depth
        nearestDistance = distance
      }
    }
    if (!nearest) {
      break
    }
    const candidateIds = new Set(includedIds)
    candidateIds.add(nearest.id)
    const candidateBounds = computeSitemapBounds(
      pages.filter((page) => candidateIds.has(page.id)),
      positions,
    )
    if (!candidateBounds) {
      break
    }
    const candidateFit = computeSitemapFitViewport({
      bounds: candidateBounds,
      canvasWidth,
      canvasHeight,
      padding: SITEMAP_FOCUS_PADDING_RATIO,
    })
    if (candidateFit.zoom < readableZoom) {
      break
    }
    includedIds.add(nearest.id)
  }

  const focusBounds = computeSitemapBounds(
    pages.filter((page) => includedIds.has(page.id)),
    positions,
  )
  if (!focusBounds) {
    return { ...fullFit, canvasWidth, canvasHeight }
  }
  const focusFit = computeSitemapFitViewport({
    bounds: focusBounds,
    canvasWidth,
    canvasHeight,
    padding: SITEMAP_FOCUS_PADDING_RATIO,
  })
  return {
    ...focusFit,
    canvasWidth,
    canvasHeight,
  }
}

/**
 * A saved camera is restored when it still matches the canvas it was captured
 * on. Legacy viewports without dimensions must show meaningful content and
 * stay readable on narrow screens. A significantly resized canvas reframes
 * instead of restoring a camera that is no longer usable.
 */
export function isSitemapViewportRestorable(options: {
  viewport: SitemapViewportState | null | undefined
  pages: readonly SitemapPage[]
  positions: Readonly<Record<string, SitemapNodePosition>>
  canvasWidth: number
  canvasHeight: number
}): boolean {
  const { viewport, pages, positions, canvasWidth, canvasHeight } = options
  if (!isSitemapViewportValid(viewport)) {
    return false
  }
  const savedWidth = viewport.canvasWidth
  const savedHeight = viewport.canvasHeight
  if (savedWidth && savedHeight && canvasWidth > 0 && canvasHeight > 0) {
    const widthRatio = canvasWidth / savedWidth
    const heightRatio = canvasHeight / savedHeight
    const tolerance = SITEMAP_VIEWPORT_SIZE_TOLERANCE_RATIO
    if (
      widthRatio < 1 - tolerance ||
      widthRatio > 1 + tolerance ||
      heightRatio < 1 - tolerance ||
      heightRatio > 1 + tolerance
    ) {
      return false
    }
    return true
  }
  if (!hasVisibleSitemapPage({ viewport, pages, positions, canvasWidth, canvasHeight })) {
    return false
  }
  if (canvasWidth > 0 && canvasWidth < 768 && viewport.zoom < getSitemapReadableZoom()) {
    return false
  }
  return true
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
