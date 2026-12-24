import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type {
  ProjectWireframeState,
  WireframePage,
  WireframeSectionLayout,
} from './wireframe-schema'
import {
  buildWireframeSnapshotFromPages,
  createWireframeId,
  normalizeWireframeSlug,
  type WireframePageMetadataSource,
  type WireframeSourceContext,
} from './wireframe-source'
import {
  computeWireframeFrameSize,
  createWireframePage,
  generateSectionLayout,
} from './wireframe-composer'
import { computeWireframeRevision, sortWireframeSections } from './wireframe-revision'

export interface SyncWireframeWithScopeInput {
  wireframe: ProjectWireframeState | null
  beforeCanvas: ProjectFeatureCanvasState
  afterCanvas: ProjectFeatureCanvasState
  confirmedDiscovery: ConfirmedDiscoveryContext | null
  nowIso: string
}

function byOrder(a: FeatureHierarchyNode, b: FeatureHierarchyNode): number {
  return a.order - b.order || a.id.localeCompare(b.id)
}

function uniqueSlug(taken: Set<string>, base: string): string {
  const normalized = normalizeWireframeSlug(base)
  if (!taken.has(normalized)) {
    taken.add(normalized)
    return normalized
  }
  let counter = 2
  while (taken.has(`${normalized}-${counter}`)) counter += 1
  const next = `${normalized}-${counter}`
  taken.add(next)
  return next
}

function pageMetadataFromPage(page: WireframePage): WireframePageMetadataSource {
  return {
    pageId: page.pageId,
    parentPageId: page.parentPageId ?? null,
    name: page.name ?? page.pageId,
    slug: page.slug ?? '/',
    title: page.title ?? page.name ?? page.pageId,
    description: page.description ?? '',
    order: page.order ?? 0,
    linkedFeatureIds: [...page.linkedFeatureIds],
    sections: sortWireframeSections(page.sectionLayouts).map((section, index) => ({
      id: section.sectionId,
      title: section.title ?? section.sectionId,
      order: index,
      linkedFeatureIds: [...section.linkedFeatureIds],
    })),
  }
}

/**
 * Reconciles a generated Wireframe with an approved scope change.
 *
 * Unchanged screens keep their identity, layout, placeholder copy and manual
 * edit flags. Removed capabilities drop their screens/sections; added
 * capabilities receive deterministic screen structure; modified titles update
 * non-manual page/section titles. The result is still validated and persisted
 * atomically by the canonical scope-proposal transaction.
 */
export function syncWireframeWithScope(
  input: SyncWireframeWithScopeInput,
): ProjectWireframeState | null {
  const { wireframe, beforeCanvas, afterCanvas, confirmedDiscovery, nowIso } = input
  if (!wireframe || wireframe.applicability === 'not-applicable') return wireframe

  const beforeById = new Map(beforeCanvas.nodes.map((node) => [node.id, node]))
  const afterById = new Map(afterCanvas.nodes.map((node) => [node.id, node]))
  const titleChanged = new Map<string, { before: string; after: string }>()
  for (const [id, before] of beforeById) {
    const after = afterById.get(id)
    if (after && after.title !== before.title) {
      titleChanged.set(id, { before: before.title, after: after.title })
    }
  }
  const addedFeatures = afterCanvas.nodes
    .filter((node) => node.kind === 'feature' && !beforeById.has(node.id))
    .sort(byOrder)
  const addedSubfeatures = afterCanvas.nodes
    .filter((node) => node.kind === 'subfeature' && !beforeById.has(node.id))
    .sort(byOrder)

  const takenPageIds = new Set(wireframe.pages.map((page) => page.pageId))
  const takenSlugs = new Set(
    wireframe.pages.map((page) => page.slug ?? normalizeWireframeSlug(page.name ?? page.pageId)),
  )
  const takenSectionIds = new Set(
    wireframe.pages.flatMap((page) => page.sectionLayouts.map((section) => section.sectionId)),
  )

  const rootPage = [...wireframe.pages]
    .filter((page) => !page.parentPageId)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.pageId.localeCompare(b.pageId))[0]

  const pageMetadata: WireframePageMetadataSource[] = []
  const existingPageIds = new Set<string>()
  let nextOrder = Math.max(0, ...wireframe.pages.map((page) => page.order ?? 0)) + 1

  for (const page of wireframe.pages) {
    const oldLinks = page.linkedFeatureIds
    const newLinks = oldLinks.filter((id) => afterById.has(id))
    if (oldLinks.length > 0 && newLinks.length === 0) continue
    existingPageIds.add(page.pageId)

    const metadata = pageMetadataFromPage(page)
    metadata.linkedFeatureIds = newLinks

    // Update non-manual page identity when its single owning capability is renamed.
    if (!page.manuallyEdited && oldLinks.length === 1) {
      const change = titleChanged.get(oldLinks[0]!)
      if (change) {
        if (metadata.name === change.before) metadata.name = change.after
        if (metadata.title === change.before) metadata.title = change.after
      }
    }

    const sectionMetadata = metadata.sections.filter((section) => {
      const sectionLinks = section.linkedFeatureIds.filter((id) => afterById.has(id))
      if (section.linkedFeatureIds.length > 0 && sectionLinks.length === 0) return false
      section.linkedFeatureIds = sectionLinks
      if (!page.manuallyEdited && sectionLinks.length === 1) {
        const change = titleChanged.get(sectionLinks[0]!)
        if (change && section.title === change.before) section.title = change.after
      }
      return true
    })

    for (const subfeature of addedSubfeatures) {
      if (!subfeature.parentId || !newLinks.includes(subfeature.parentId)) continue
      const sectionId = createWireframeId('section', subfeature.id, Array.from(takenSectionIds))
      takenSectionIds.add(sectionId)
      sectionMetadata.push({
        id: sectionId,
        title: subfeature.title,
        order: sectionMetadata.length,
        linkedFeatureIds: [subfeature.id],
      })
    }
    metadata.sections = sectionMetadata.map((section, index) => ({ ...section, order: index }))
    pageMetadata.push(metadata)
  }

  const newPageMetadata: WireframePageMetadataSource[] = []
  for (const feature of addedFeatures) {
    const pageId = createWireframeId('page', feature.id, Array.from(takenPageIds))
    takenPageIds.add(pageId)
    const subfeatures = afterCanvas.nodes
      .filter((node) => node.kind === 'subfeature' && node.parentId === feature.id)
      .sort(byOrder)
    const sections = subfeatures.map((subfeature, index) => {
      const sectionId = createWireframeId('section', subfeature.id, Array.from(takenSectionIds))
      takenSectionIds.add(sectionId)
      return {
        id: sectionId,
        title: subfeature.title,
        order: index,
        linkedFeatureIds: [subfeature.id],
      }
    })
    const metadata: WireframePageMetadataSource = {
      pageId,
      parentPageId: rootPage?.pageId ?? null,
      name: feature.title,
      slug: uniqueSlug(takenSlugs, feature.title),
      title: feature.title,
      description: feature.description,
      order: nextOrder,
      linkedFeatureIds: [feature.id],
      sections:
        sections.length > 0
          ? sections
          : [
              {
                id: (() => {
                  const id = createWireframeId('section', feature.id, Array.from(takenSectionIds))
                  takenSectionIds.add(id)
                  return id
                })(),
                title: feature.title,
                order: 0,
                linkedFeatureIds: [feature.id],
              },
            ],
    }
    nextOrder += 1
    newPageMetadata.push(metadata)
    pageMetadata.push(metadata)
  }

  const sourceContext: WireframeSourceContext = {
    confirmedDiscovery,
    featureNodes: afterCanvas.nodes,
    sourceHierarchyRevision: afterCanvas.hierarchyRevision,
  }
  const snapshot = buildWireframeSnapshotFromPages(
    {
      projectId: wireframe.projectId,
      sourceRevision: afterCanvas.hierarchyRevision,
      applicability: wireframe.applicability,
      notApplicableReason: wireframe.notApplicableReason,
      pages: pageMetadata,
    },
    sourceContext,
  )

  const newPageIdSet = new Set(newPageMetadata.map((page) => page.pageId))
  const existingPages = wireframe.pages
    .filter((page) => existingPageIds.has(page.pageId))
    .map((page) => {
      const metadata = pageMetadata.find((candidate) => candidate.pageId === page.pageId)!
      const previousSections = new Map(
        page.sectionLayouts.map((section) => [section.sectionId, section]),
      )
      const pageSource = snapshot.pages.find((candidate) => candidate.pageId === page.pageId)
      const sectionLayouts: WireframeSectionLayout[] = metadata.sections.map((section, index) => {
        const previous = previousSections.get(section.id)
        if (previous) {
          return {
            ...previous,
            title: section.title,
            linkedFeatureIds: [...section.linkedFeatureIds],
            order: index,
          }
        }
        const sectionSource = pageSource?.sections.find((candidate) => candidate.id === section.id)
        if (pageSource && sectionSource) {
          return generateSectionLayout(snapshot, pageSource, sectionSource, index)
        }
        return {
          sectionId: section.id,
          title: section.title,
          linkedFeatureIds: [...section.linkedFeatureIds],
          layoutType: 'generic' as const,
          content: { description: '', placeholder: {} },
          order: index,
          manuallyEdited: false,
        }
      })
      return {
        ...page,
        sourceRevision: afterCanvas.hierarchyRevision,
        name: metadata.name,
        slug: metadata.slug,
        title: metadata.title,
        description: metadata.description,
        parentPageId:
          metadata.parentPageId && existingPageIds.has(metadata.parentPageId)
            ? metadata.parentPageId
            : null,
        order: metadata.order,
        linkedFeatureIds: [...metadata.linkedFeatureIds],
        sectionLayouts,
        updatedAt: nowIso,
      }
    })

  const addedPages = newPageMetadata.map((metadata) => {
    const pageSource = snapshot.pages.find((candidate) => candidate.pageId === metadata.pageId)
    if (!pageSource) return null
    return createWireframePage(snapshot, pageSource, nowIso)
  })
  const pages = [
    ...existingPages,
    ...addedPages.filter((page): page is WireframePage => Boolean(page)),
  ].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.pageId.localeCompare(b.pageId))
  pages.forEach((page, index) => {
    page.order = index
  })

  const positions: ProjectWireframeState['positions'] = {}
  for (const page of pages) {
    if (!newPageIdSet.has(page.pageId) && wireframe.positions[page.pageId]) {
      positions[page.pageId] = wireframe.positions[page.pageId]!
    }
  }
  let cursorX = 96
  for (const page of pages) {
    const position = positions[page.pageId]
    if (!position) continue
    const size = computeWireframeFrameSize(page.device, page.layout)
    cursorX = Math.max(cursorX, position.x + size.width + 96)
  }
  for (const page of pages) {
    if (positions[page.pageId]) continue
    const size = computeWireframeFrameSize(page.device, page.layout)
    positions[page.pageId] = { x: cursorX, y: 96 }
    cursorX += size.width + 96
  }

  const selectedPageId = wireframe.canvasState.selectedPageId
  const nextBase = {
    ...wireframe,
    sourceRevision: afterCanvas.hierarchyRevision,
    pages,
    positions,
    canvasState: {
      ...wireframe.canvasState,
      selectedPageId:
        selectedPageId && pages.some((page) => page.pageId === selectedPageId)
          ? selectedPageId
          : (pages[0]?.pageId ?? null),
    },
    conflicts: [],
    updatedAt: nowIso,
    layoutRevision: wireframe.layoutRevision + 1,
  }
  return {
    ...nextBase,
    revision: computeWireframeRevision(nextBase),
  }
}
