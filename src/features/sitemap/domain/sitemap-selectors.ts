import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectSitemapState, SitemapPage, SitemapSection } from './sitemap-schema'
import { getSitemapDescendantIds, validateSitemap } from './sitemap-validation'
import { computeSitemapLayoutPositions } from '../layout/sitemap-layout'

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

export interface SitemapFeatureLinkIssue {
  pageId: string
  sectionId: string | null
  featureId: string
}

export function getSitemapFeatureLinkIssues(
  state: ProjectSitemapState | null | undefined,
  nodes: readonly FeatureHierarchyNode[],
): SitemapFeatureLinkIssue[] {
  if (!state) {
    return []
  }
  const activeIds = new Set(nodes.filter((node) => node.kind !== 'project').map((node) => node.id))
  const issues: SitemapFeatureLinkIssue[] = []
  for (const page of state.pages) {
    for (const featureId of page.linkedFeatureIds) {
      if (!activeIds.has(featureId)) {
        issues.push({ pageId: page.id, sectionId: null, featureId })
      }
    }
    for (const section of page.sections) {
      for (const featureId of section.linkedFeatureIds) {
        if (!activeIds.has(featureId)) {
          issues.push({ pageId: page.id, sectionId: section.id, featureId })
        }
      }
    }
  }
  return issues
}

export interface SitemapSourceStatus {
  inSync: boolean
  scopeChanged: boolean
  hasReferenceIssues: boolean
  missingFeatureIds: string[]
  missingLinkCount: number
}

export function getSitemapSourceStatus(
  state: ProjectSitemapState | null | undefined,
  nodes: readonly FeatureHierarchyNode[],
  hierarchyRevision: string | null | undefined,
): SitemapSourceStatus {
  if (!state) {
    return {
      inSync: false,
      scopeChanged: false,
      hasReferenceIssues: false,
      missingFeatureIds: [],
      missingLinkCount: 0,
    }
  }
  const issues = getSitemapFeatureLinkIssues(state, nodes)
  const missingFeatureIds = Array.from(new Set(issues.map((issue) => issue.featureId)))
  const scopeChanged = Boolean(
    hierarchyRevision && state.sourceHierarchyRevision !== hierarchyRevision,
  )
  return {
    inSync: !scopeChanged && issues.length === 0,
    scopeChanged,
    hasReferenceIssues: issues.length > 0,
    missingFeatureIds,
    missingLinkCount: issues.length,
  }
}

export function getSitemapNodePosition(
  state: ProjectSitemapState,
  pageId: string,
): { x: number; y: number } | null {
  return state.positions[pageId] ?? null
}

/**
 * Positions for rendering: stored positions win (including manual moves);
 * missing positions fall back to deterministic layout so every page renders.
 */
export function resolveSitemapPositions(
  state: ProjectSitemapState,
): Record<string, { x: number; y: number }> {
  const fallback = computeSitemapLayoutPositions(state.pages)
  const result: Record<string, { x: number; y: number }> = {}
  for (const page of state.pages) {
    result[page.id] = state.positions[page.id] ?? fallback[page.id] ?? { x: 0, y: 0 }
  }
  return result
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
