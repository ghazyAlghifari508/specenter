import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  createSitemapId,
  normalizeSitemapSlug,
  type ProjectSitemapState,
  type SitemapPage,
  type SitemapSection,
} from './sitemap-schema'
import { computeSitemapRevision } from './sitemap-commands'
import { computeSitemapLayoutPositions } from '../layout/sitemap-layout'
import { generateSitemapFromScope, type SitemapGenerationResult } from './sitemap-generator'

export interface ReconcileSitemapInput {
  projectId: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  featureCanvas: ProjectFeatureCanvasState
  existing: ProjectSitemapState
}

function uniqueSlug(pages: readonly SitemapPage[], desired: string): string {
  const taken = new Set(pages.map((page) => page.slug))
  if (!taken.has(desired)) {
    return desired
  }
  let counter = 2
  while (taken.has(`${desired}-${counter}`)) {
    counter += 1
  }
  return `${desired}-${counter}`
}

/**
 * Explicit, conservative reconciliation. Existing page identity, names,
 * slugs, sections, hierarchy and manual positions are preserved; stale
 * feature references are pruned and features added to Scope since the last
 * sitemap revision receive new pages without rewriting edited pages.
 */
export function reconcileSitemapWithScope(input: ReconcileSitemapInput): SitemapGenerationResult {
  const { existing, featureCanvas, confirmedDiscovery } = input
  if (!existing || existing.pages.length === 0) {
    return generateSitemapFromScope({
      projectId: input.projectId,
      confirmedDiscovery,
      featureCanvas,
      existing: existing ?? null,
    })
  }

  const fresh = generateSitemapFromScope({
    projectId: input.projectId,
    confirmedDiscovery,
    featureCanvas,
    existing: null,
  })
  if (fresh.status === 'not-applicable') {
    return fresh
  }

  const activeIds = new Set(
    featureCanvas.nodes.filter((node) => node.kind !== 'project').map((node) => node.id),
  )
  const pages: SitemapPage[] = existing.pages.map((page) => ({
    ...page,
    linkedFeatureIds: page.linkedFeatureIds.filter((id) => activeIds.has(id)),
    sections: page.sections.map((section) => ({
      ...section,
      linkedFeatureIds: section.linkedFeatureIds.filter((id) => activeIds.has(id)),
    })),
  }))

  const referencedIds = new Set<string>()
  for (const page of pages) {
    for (const id of page.linkedFeatureIds) {
      referencedIds.add(id)
    }
    for (const section of page.sections) {
      for (const id of section.linkedFeatureIds) {
        referencedIds.add(id)
      }
    }
  }

  const rootPage = pages.find((page) => page.parentPageId === null) ?? pages[0] ?? null
  const allIds = new Set(pages.flatMap((page) => [page.id, ...page.sections.map((s) => s.id)]))
  const features = featureCanvas.nodes
    .filter((node) => node.kind === 'feature')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  for (const feature of features) {
    if (referencedIds.has(feature.id)) {
      continue
    }
    const pageName = feature.title
    const pageId = createSitemapId('page', feature.title, Array.from(allIds))
    allIds.add(pageId)
    pages.push({
      id: pageId,
      parentPageId: rootPage?.id ?? null,
      name: pageName,
      slug: uniqueSlug(pages, normalizeSitemapSlug(pageName)),
      title: pageName,
      description: feature.description,
      sections: buildFeatureSections(feature, featureCanvas.nodes, allIds),
      linkedFeatureIds: [feature.id],
      order: pages.filter((page) => page.parentPageId === (rootPage?.id ?? null)).length,
    })
    referencedIds.add(feature.id)
  }

  const layout = computeSitemapLayoutPositions(pages)
  const positions = { ...existing.positions }
  for (const page of pages) {
    if (!positions[page.id] && layout[page.id]) {
      positions[page.id] = layout[page.id]!
    }
  }

  return {
    status: 'ready',
    state: {
      ...existing,
      projectId: input.projectId,
      revision: computeSitemapRevision(pages),
      sourceHierarchyRevision: featureCanvas.hierarchyRevision,
      applicability: 'applicable',
      notApplicableReason: '',
      pages,
      positions,
      hasInitialLayout: true,
      updatedAt: new Date().toISOString(),
    },
  }
}

function buildFeatureSections(
  feature: FeatureHierarchyNode,
  nodes: readonly FeatureHierarchyNode[],
  usedIds: Set<string>,
): SitemapSection[] {
  const subfeatures = nodes
    .filter((node) => node.kind === 'subfeature' && node.parentId === feature.id)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const source = subfeatures.length > 0 ? subfeatures : [feature]
  return source.map((node, index) => {
    const idSeed = `${feature.id}-${node.title}`
    const existingIds = new Set(usedIds)
    const id = createSitemapId('section', idSeed, Array.from(existingIds))
    usedIds.add(id)
    return {
      id,
      title: node.title,
      order: index,
      linkedFeatureIds: [node.id],
    }
  })
}
