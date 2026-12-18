import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectSitemapState, SitemapPage, SitemapSection } from './sitemap-schema'
import { getSitemapDescendantIds, validateSitemap } from './sitemap-validation'
import { computeSitemapLayoutPositions } from '../layout/sitemap-layout'
import { resolveRenderableSitemapPositions } from './sitemap-viewport'

function sortByOrder<T extends { order: number; id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

export function getOrderedSitemapPages(pages: readonly SitemapPage[]): SitemapPage[] {
  return sortByOrder(pages)
}

export function getOrderedSitemapChildren(
  pages: readonly SitemapPage[],
  parentPageId: string | null,
): SitemapPage[] {
  return sortByOrder(pages.filter((page) => page.parentPageId === parentPageId))
}

export function getOrderedSitemapSections(page: SitemapPage): SitemapSection[] {
  return sortByOrder(page.sections)
}

export function getSitemapRootPage(pages: readonly SitemapPage[]): SitemapPage | null {
  return (
    sortByOrder(pages.filter((page) => page.parentPageId === null))[0] ??
    sortByOrder(pages)[0] ??
    null
  )
}

export function getSitemapPageById(
  state: ProjectSitemapState | null | undefined,
  pageId: string | null | undefined,
): SitemapPage | null {
  if (!state || !pageId) {
    return null
  }
  return state.pages.find((page) => page.id === pageId) ?? null
}

export function getSitemapNodePosition(
  state: ProjectSitemapState,
  pageId: string,
): { x: number; y: number } | null {
  return state.positions[pageId] ?? null
}

/**
 * Positions for rendering: stored positions win (including manual moves);
 * missing or clearly stale/off-canvas coordinates fall back to the
 * deterministic layout so every page remains visible and readable.
 */
export function resolveSitemapPositions(
  state: ProjectSitemapState,
): Record<string, { x: number; y: number }> {
  const fallback = computeSitemapLayoutPositions(state.pages)
  return resolveRenderableSitemapPositions(state, fallback)
}

export interface SitemapCounts {
  pageCount: number
  sectionCount: number
}

export function computeSitemapCounts(pages: readonly SitemapPage[]): SitemapCounts {
  return {
    pageCount: pages.length,
    sectionCount: pages.reduce((sum, page) => sum + page.sections.length, 0),
  }
}

export function getSitemapRemovalIds(pages: readonly SitemapPage[], pageId: string): string[] {
  return [pageId, ...getSitemapDescendantIds(pages, pageId)]
}

export function getSitemapValidationSummary(pages: readonly SitemapPage[]) {
  return validateSitemap(pages)
}

/** Resolves display names for linked Scope features, flagging missing links. */
export interface SitemapLinkedFeatureInfo {
  id: string
  title: string
  available: boolean
}

export function resolveSitemapLinkedFeatures(
  featureIds: readonly string[],
  nodes: readonly FeatureHierarchyNode[],
): SitemapLinkedFeatureInfo[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  return featureIds.map((featureId) => {
    const node = byId.get(featureId)
    return {
      id: featureId,
      title: node?.title ?? featureId,
      available: Boolean(node),
    }
  })
}
