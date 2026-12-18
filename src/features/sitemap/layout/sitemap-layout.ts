import type { SitemapNodePosition, SitemapPage } from '../domain/sitemap-schema'

export const SITEMAP_NODE_WIDTH = 236
export const SITEMAP_NODE_HEADER_HEIGHT = 34
export const SITEMAP_SECTION_ROW_HEIGHT = 30
/** Vertical border contribution (top + bottom) of the page node shell. */
export const SITEMAP_NODE_BOTTOM_PADDING = 2
export const SITEMAP_NODE_EMPTY_HEIGHT =
  SITEMAP_NODE_HEADER_HEIGHT + SITEMAP_SECTION_ROW_HEIGHT + SITEMAP_NODE_BOTTOM_PADDING

const SITEMAP_COLUMN_GAP = 36
const SITEMAP_ROW_GAP = 64
const SITEMAP_ORIGIN_X = 40
const SITEMAP_ORIGIN_Y = 40

export function measureSitemapNodeHeight(page: Pick<SitemapPage, 'sections'>): number {
  return (
    SITEMAP_NODE_HEADER_HEIGHT +
    Math.max(1, page.sections.length) * SITEMAP_SECTION_ROW_HEIGHT +
    SITEMAP_NODE_BOTTOM_PADDING
  )
}

/**
 * Top-to-bottom hierarchical layout (Relume-style). Children are arranged
 * horizontally beneath their parent in stable sibling order; parents are
 * centred over their subtree without leaving large horizontal gaps. Each
 * depth level sits below the tallest node of the previous level, so nodes
 * never overlap.
 */
export function computeSitemapLayoutPositions(
  pages: readonly SitemapPage[],
): Record<string, SitemapNodePosition> {
  if (pages.length === 0) {
    return {}
  }
  const pageIds = new Set(pages.map((page) => page.id))
  const childrenByParent = new Map<string, SitemapPage[]>()
  for (const page of pages) {
    if (!page.parentPageId || !pageIds.has(page.parentPageId)) {
      continue
    }
    const list = childrenByParent.get(page.parentPageId) ?? []
    list.push(page)
    childrenByParent.set(page.parentPageId, list)
  }
  for (const list of childrenByParent.values()) {
    list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  }
  const roots = pages
    .filter((page) => !page.parentPageId || !pageIds.has(page.parentPageId))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))

  const heightById = new Map(pages.map((page) => [page.id, measureSitemapNodeHeight(page)]))
  const depthById = new Map<string, number>()
  const placed = new Set<string>()

  const assignDepth = (page: SitemapPage, depth: number, lineage: Set<string>): void => {
    if (lineage.has(page.id)) {
      return
    }
    lineage.add(page.id)
    depthById.set(page.id, depth)
    placed.add(page.id)
    for (const child of childrenByParent.get(page.id) ?? []) {
      if (!lineage.has(child.id)) {
        assignDepth(child, depth + 1, new Set(lineage))
      }
    }
  }
  for (const root of roots) {
    assignDepth(root, 0, new Set())
  }
  for (const page of pages) {
    if (!placed.has(page.id) && !depthById.has(page.id)) {
      assignDepth(page, 0, new Set())
    }
  }

  const maxHeightByDepth = new Map<number, number>()
  for (const [id, depth] of depthById) {
    const height = heightById.get(id) ?? SITEMAP_NODE_EMPTY_HEIGHT
    maxHeightByDepth.set(depth, Math.max(maxHeightByDepth.get(depth) ?? 0, height))
  }
  const maxDepth = Math.max(0, ...Array.from(depthById.values()))
  const yByDepth = new Map<number, number>()
  let cursorY = SITEMAP_ORIGIN_Y
  for (let depth = 0; depth <= maxDepth; depth += 1) {
    yByDepth.set(depth, cursorY)
    cursorY += (maxHeightByDepth.get(depth) ?? SITEMAP_NODE_EMPTY_HEIGHT) + SITEMAP_ROW_GAP
  }

  const subtreeWidthById = new Map<string, number>()
  const measureSubtree = (page: SitemapPage, lineage: Set<string>): number => {
    const cached = subtreeWidthById.get(page.id)
    if (cached !== undefined) {
      return cached
    }
    if (lineage.has(page.id)) {
      return SITEMAP_NODE_WIDTH
    }
    lineage.add(page.id)
    const children = (childrenByParent.get(page.id) ?? []).filter((child) => !lineage.has(child.id))
    if (children.length === 0) {
      subtreeWidthById.set(page.id, SITEMAP_NODE_WIDTH)
      return SITEMAP_NODE_WIDTH
    }
    const childrenWidth =
      children.reduce((sum, child) => sum + measureSubtree(child, new Set(lineage)), 0) +
      SITEMAP_COLUMN_GAP * (children.length - 1)
    const width = Math.max(SITEMAP_NODE_WIDTH, childrenWidth)
    subtreeWidthById.set(page.id, width)
    return width
  }
  for (const root of roots) {
    measureSubtree(root, new Set())
  }
  for (const page of pages) {
    if (!subtreeWidthById.has(page.id)) {
      measureSubtree(page, new Set())
    }
  }

  const positions: Record<string, SitemapNodePosition> = {}
  const positioned = new Set<string>()
  const placeSubtree = (page: SitemapPage, left: number, lineage: Set<string>): void => {
    if (positioned.has(page.id) || lineage.has(page.id)) {
      return
    }
    lineage.add(page.id)
    const width = subtreeWidthById.get(page.id) ?? SITEMAP_NODE_WIDTH
    const depth = depthById.get(page.id) ?? 0
    const y = yByDepth.get(depth) ?? SITEMAP_ORIGIN_Y
    positions[page.id] = {
      x: Math.round(left + (width - SITEMAP_NODE_WIDTH) / 2),
      y,
    }
    positioned.add(page.id)
    const children = (childrenByParent.get(page.id) ?? []).filter(
      (child) => !lineage.has(child.id) && !positioned.has(child.id),
    )
    if (children.length === 0) {
      return
    }
    const childrenWidth =
      children.reduce(
        (sum, child) => sum + (subtreeWidthById.get(child.id) ?? SITEMAP_NODE_WIDTH),
        0,
      ) +
      SITEMAP_COLUMN_GAP * (children.length - 1)
    let childLeft = left + (width - childrenWidth) / 2
    for (const child of children) {
      placeSubtree(child, childLeft, new Set(lineage))
      childLeft += (subtreeWidthById.get(child.id) ?? SITEMAP_NODE_WIDTH) + SITEMAP_COLUMN_GAP
    }
  }

  let cursorX = SITEMAP_ORIGIN_X
  for (const root of roots) {
    placeSubtree(root, cursorX, new Set())
    cursorX += (subtreeWidthById.get(root.id) ?? SITEMAP_NODE_WIDTH) + SITEMAP_COLUMN_GAP
  }

  // Park orphaned/cyclic pages on a final row instead of dropping them.
  const orphans = pages.filter((page) => !positioned.has(page.id))
  if (orphans.length > 0) {
    let orphanX = SITEMAP_ORIGIN_X
    const orphanY =
      Math.max(...Array.from(yByDepth.values()), SITEMAP_ORIGIN_Y) +
      SITEMAP_ROW_GAP +
      (maxHeightByDepth.get(maxDepth) ?? SITEMAP_NODE_EMPTY_HEIGHT)
    for (const orphan of orphans) {
      positions[orphan.id] = { x: orphanX, y: orphanY }
      orphanX += SITEMAP_NODE_WIDTH + SITEMAP_COLUMN_GAP
    }
  }

  return positions
}
