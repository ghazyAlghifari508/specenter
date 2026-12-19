import type {
  ProjectWireframeState,
  WireframePage,
  WireframeSectionLayout,
} from './wireframe-schema'

function hashPayload(payload: string): string {
  let hash = 2166136261
  for (let index = 0; index < payload.length; index += 1) {
    hash ^= payload.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `wire_${(hash >>> 0).toString(36)}`
}

export function sortWireframeSections(
  sectionLayouts: readonly WireframeSectionLayout[],
): WireframeSectionLayout[] {
  return [...sectionLayouts].sort(
    (a, b) => a.order - b.order || a.sectionId.localeCompare(b.sectionId),
  )
}

export function sortWireframePages(pages: readonly WireframePage[]): WireframePage[] {
  return [...pages].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.pageId.localeCompare(b.pageId),
  )
}

/**
 * Content revision: derived from wireframe-owned screen/section structure,
 * layout types, and placeholder content. Viewport, positions, and device
 * preferences are layout state and deliberately excluded.
 */
export function computeWireframeRevision(
  state: Omit<ProjectWireframeState, 'revision' | 'updatedAt'>,
): string {
  const payload = JSON.stringify({
    projectId: state.projectId,
    sourceSitemapRevision: state.sourceSitemapRevision,
    applicability: state.applicability,
    notApplicableReason: state.notApplicableReason,
    pages: sortWireframePages(state.pages).map((page) => ({
      pageId: page.pageId,
      sourceSitemapRevision: page.sourceSitemapRevision,
      name: page.name ?? null,
      slug: page.slug ?? null,
      title: page.title ?? null,
      description: page.description ?? null,
      parentPageId: page.parentPageId ?? null,
      order: page.order ?? null,
      linkedFeatureIds: [...page.linkedFeatureIds].sort(),
      layout: page.layout,
      manuallyEdited: page.manuallyEdited,
      sectionLayouts: sortWireframeSections(page.sectionLayouts).map((section) => ({
        sectionId: section.sectionId,
        title: section.title ?? null,
        linkedFeatureIds: [...section.linkedFeatureIds].sort(),
        layoutType: section.layoutType,
        content: section.content,
        order: section.order,
      })),
    })),
  })
  return hashPayload(payload)
}
