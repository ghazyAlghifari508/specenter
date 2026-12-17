import {
  createSitemapId,
  normalizeSitemapSlug,
  type ProjectSitemapState,
  type SitemapNodePosition,
  type SitemapPage,
  type SitemapSection,
  type SitemapViewportState,
} from './sitemap-schema'
import { getSitemapDescendantIds, validateReparentPage } from './sitemap-validation'

export interface SitemapCommandResult {
  ok: boolean
  error?: string
  nextState?: ProjectSitemapState
}

function hashSitemapPayload(payload: string): string {
  let hash = 2166136261
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `map_${(hash >>> 0).toString(36)}`
}

/**
 * Content revision: derived only from pages + sections. Viewport and node
 * positions are layout state and deliberately excluded so panning/zooming
 * never counts as a content revision.
 */
export function computeSitemapRevision(pages: readonly SitemapPage[]): string {
  const canonical = [...pages]
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((page) => ({
      id: page.id,
      parentPageId: page.parentPageId,
      name: page.name,
      slug: page.slug,
      title: page.title,
      description: page.description,
      order: page.order,
      linkedFeatureIds: [...page.linkedFeatureIds].sort(),
      sections: [...page.sections]
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
        .map((section) => ({
          id: section.id,
          title: section.title,
          order: section.order,
          linkedFeatureIds: [...section.linkedFeatureIds].sort(),
        })),
    }))
  return hashSitemapPayload(JSON.stringify(canonical))
}

function finalize(
  prev: ProjectSitemapState,
  pages: SitemapPage[],
  extra?: Partial<ProjectSitemapState>,
): SitemapCommandResult {
  const slugOwners = new Map<string, string>()
  for (const page of pages) {
    if (slugOwners.has(page.slug)) {
      return { ok: false, error: `Slug "${page.slug}" is already used by another page.` }
    }
    slugOwners.set(page.slug, page.id)
  }
  return {
    ok: true,
    nextState: {
      ...prev,
      pages,
      revision: computeSitemapRevision(pages),
      updatedAt: new Date().toISOString(),
      ...extra,
    },
  }
}

function allIdsInUse(pages: readonly SitemapPage[]): string[] {
  return pages.flatMap((page) => [page.id, ...page.sections.map((section) => section.id)])
}

function ensureUniqueSlug(
  pages: readonly SitemapPage[],
  desired: string,
  ignorePageId?: string,
): string {
  const taken = new Set(pages.filter((page) => page.id !== ignorePageId).map((page) => page.slug))
  if (!taken.has(desired)) {
    return desired
  }
  let counter = 2
  let candidate = `${desired}-${counter}`
  while (taken.has(candidate)) {
    counter += 1
    candidate = `${desired}-${counter}`
  }
  return candidate
}

function nextSiblingOrder(pages: readonly SitemapPage[], parentPageId: string | null): number {
  const orders = pages
    .filter((page) => page.parentPageId === parentPageId)
    .map((page) => page.order)
  return orders.length === 0 ? 0 : Math.max(...orders) + 1
}

export function commandAddPage(
  state: ProjectSitemapState,
  payload: {
    name: string
    parentPageId: string | null
    slug?: string
    title?: string
    description?: string
    linkedFeatureIds?: readonly string[]
  },
): SitemapCommandResult & { createdPageId?: string } {
  const name = payload.name.trim()
  if (name.length === 0) {
    return { ok: false, error: 'Page name is required.' }
  }
  if (payload.parentPageId !== null) {
    const parent = state.pages.find((page) => page.id === payload.parentPageId)
    if (!parent) {
      return { ok: false, error: 'Selected parent page no longer exists.' }
    }
  }
  const id = createSitemapId('page', name, allIdsInUse(state.pages))
  const baseSlug = normalizeSitemapSlug(payload.slug?.trim() || name)
  const slug = ensureUniqueSlug(state.pages, baseSlug)
  const order = nextSiblingOrder(state.pages, payload.parentPageId)
  const parentPos = payload.parentPageId ? state.positions[payload.parentPageId] : undefined
  const page: SitemapPage = {
    id,
    parentPageId: payload.parentPageId,
    name,
    slug,
    title: payload.title?.trim() ?? '',
    description: payload.description?.trim() ?? '',
    sections: [],
    linkedFeatureIds: Array.from(new Set(payload.linkedFeatureIds ?? [])),
    order,
  }
  const nextPages = [...state.pages, page]
  const nextPositions = { ...state.positions }
  nextPositions[id] = parentPos
    ? {
        x: parentPos.x + order * 268,
        y: parentPos.y + 150,
      }
    : { x: 40, y: 40 }
  const result = finalize(state, nextPages, { positions: nextPositions })
  return result.ok ? { ...result, createdPageId: id } : result
}

export function commandUpdatePageMeta(
  state: ProjectSitemapState,
  payload: {
    pageId: string
    name?: string
    slug?: string
    title?: string
    description?: string
  },
): SitemapCommandResult {
  const target = state.pages.find((page) => page.id === payload.pageId)
  if (!target) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  const nextName = payload.name !== undefined ? payload.name.trim() : target.name
  if (nextName.length === 0) {
    return { ok: false, error: 'Page name is required.' }
  }
  let nextSlug = target.slug
  if (payload.slug !== undefined) {
    nextSlug = normalizeSitemapSlug(payload.slug)
    if (nextSlug === '/') {
      return { ok: false, error: 'Slug is required.' }
    }
    const conflict = state.pages.find((page) => page.id !== target.id && page.slug === nextSlug)
    if (conflict) {
      return { ok: false, error: `Slug "${nextSlug}" is already used by ${conflict.name}.` }
    }
  }
  const nextPages = state.pages.map((page) =>
    page.id === target.id
      ? {
          ...page,
          name: nextName,
          slug: nextSlug,
          title: payload.title !== undefined ? payload.title.trim() : page.title,
          description:
            payload.description !== undefined ? payload.description.trim() : page.description,
        }
      : page,
  )
  return finalize(state, nextPages)
}

export function commandDeletePage(
  state: ProjectSitemapState,
  pageId: string,
): SitemapCommandResult {
  const target = state.pages.find((page) => page.id === pageId)
  if (!target) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  if (target.parentPageId === null) {
    return { ok: false, error: 'The root page cannot be deleted.' }
  }
  const removed = new Set([pageId, ...getSitemapDescendantIds(state.pages, pageId)])
  const nextPages = state.pages.filter((page) => !removed.has(page.id)).map((page) => page)
  // Renumber remaining siblings so orders stay contiguous and unique.
  const nextPositions: Record<string, SitemapNodePosition> = {}
  for (const [id, pos] of Object.entries(state.positions)) {
    if (!removed.has(id)) {
      nextPositions[id] = pos
    }
  }
  return finalize(state, renumberSiblings(nextPages), { positions: nextPositions })
}

export function commandReorderPage(
  state: ProjectSitemapState,
  pageId: string,
  direction: 'up' | 'down',
): SitemapCommandResult {
  const target = state.pages.find((page) => page.id === pageId)
  if (!target) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  const siblings = state.pages
    .filter((page) => page.parentPageId === target.parentPageId)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const index = siblings.findIndex((page) => page.id === pageId)
  const swapIndex = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || swapIndex < 0 || swapIndex >= siblings.length) {
    return { ok: false, error: 'The selected page is already at that edge.' }
  }
  const reordered = [...siblings]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(swapIndex, 0, moved!)
  const orderById = new Map(reordered.map((page, position) => [page.id, position]))
  const nextPages = state.pages.map((page) =>
    orderById.has(page.id) ? { ...page, order: orderById.get(page.id)! } : page,
  )
  return finalize(state, nextPages)
}

export function commandReparentPage(
  state: ProjectSitemapState,
  pageId: string,
  targetParentPageId: string,
): SitemapCommandResult {
  const check = validateReparentPage(state.pages, pageId, targetParentPageId)
  if (!check.valid) {
    return { ok: false, error: check.reason ?? 'Invalid destination page.' }
  }
  const target = state.pages.find((page) => page.id === pageId)!
  if (target.parentPageId === targetParentPageId) {
    // Move to the end of the same sibling list when the parent is unchanged.
    const siblings = state.pages
      .filter((page) => page.parentPageId === targetParentPageId && page.id !== pageId)
      .sort((a, b) => a.order - b.order)
    const orderById = new Map(siblings.map((page, position) => [page.id, position]))
    orderById.set(pageId, siblings.length)
    const nextPages = state.pages.map((page) =>
      orderById.has(page.id) ? { ...page, order: orderById.get(page.id)! } : page,
    )
    return finalize(state, nextPages)
  }
  const siblingCount = state.pages.filter((page) => page.parentPageId === targetParentPageId).length
  const nextPages = renumberSiblings(
    state.pages.map((page) =>
      page.id === pageId
        ? { ...page, parentPageId: targetParentPageId, order: siblingCount }
        : page,
    ),
  )
  return finalize(state, nextPages)
}

function renumberSiblings(pages: readonly SitemapPage[]): SitemapPage[] {
  const grouped = new Map<string | null, SitemapPage[]>()
  for (const page of pages) {
    const list = grouped.get(page.parentPageId) ?? []
    list.push(page)
    grouped.set(page.parentPageId, list)
  }
  const orderById = new Map<string, number>()
  for (const list of grouped.values()) {
    list
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
      .forEach((page, position) => orderById.set(page.id, position))
  }
  return pages.map((page) => ({ ...page, order: orderById.get(page.id) ?? page.order }))
}

export function commandAddSection(
  state: ProjectSitemapState,
  payload: { pageId: string; title: string; linkedFeatureIds?: readonly string[] },
): SitemapCommandResult & { createdSectionId?: string } {
  const title = payload.title.trim()
  if (title.length === 0) {
    return { ok: false, error: 'Section title is required.' }
  }
  const page = state.pages.find((candidate) => candidate.id === payload.pageId)
  if (!page) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  const id = createSitemapId('section', title, allIdsInUse(state.pages))
  const section: SitemapSection = {
    id,
    title,
    linkedFeatureIds: Array.from(new Set(payload.linkedFeatureIds ?? [])),
    order: page.sections.length === 0 ? 0 : Math.max(...page.sections.map((s) => s.order)) + 1,
  }
  const nextPages = state.pages.map((candidate) =>
    candidate.id === page.id
      ? { ...candidate, sections: [...candidate.sections, section] }
      : candidate,
  )
  const result = finalize(state, nextPages)
  return result.ok ? { ...result, createdSectionId: id } : result
}

export function commandRenameSection(
  state: ProjectSitemapState,
  payload: { pageId: string; sectionId: string; title: string },
): SitemapCommandResult {
  const title = payload.title.trim()
  if (title.length === 0) {
    return { ok: false, error: 'Section title is required.' }
  }
  const page = state.pages.find((candidate) => candidate.id === payload.pageId)
  if (!page || !page.sections.some((section) => section.id === payload.sectionId)) {
    return { ok: false, error: 'Selected section no longer exists.' }
  }
  const nextPages = state.pages.map((candidate) =>
    candidate.id === page.id
      ? {
          ...candidate,
          sections: candidate.sections.map((section) =>
            section.id === payload.sectionId ? { ...section, title } : section,
          ),
        }
      : candidate,
  )
  return finalize(state, nextPages)
}

export function commandReorderSection(
  state: ProjectSitemapState,
  payload: { pageId: string; sectionId: string; direction: 'up' | 'down' },
): SitemapCommandResult {
  const page = state.pages.find((candidate) => candidate.id === payload.pageId)
  if (!page) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  const ordered = [...page.sections].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const index = ordered.findIndex((section) => section.id === payload.sectionId)
  const swapIndex = payload.direction === 'up' ? index - 1 : index + 1
  if (index < 0 || swapIndex < 0 || swapIndex >= ordered.length) {
    return { ok: false, error: 'The selected section is already at that edge.' }
  }
  const reordered = [...ordered]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(swapIndex, 0, moved!)
  const orderById = new Map(reordered.map((section, position) => [section.id, position]))
  const nextPages = state.pages.map((candidate) =>
    candidate.id === page.id
      ? {
          ...candidate,
          sections: candidate.sections.map((section) => ({
            ...section,
            order: orderById.get(section.id) ?? section.order,
          })),
        }
      : candidate,
  )
  return finalize(state, nextPages)
}

export function commandDeleteSection(
  state: ProjectSitemapState,
  payload: { pageId: string; sectionId: string },
): SitemapCommandResult {
  const page = state.pages.find((candidate) => candidate.id === payload.pageId)
  if (!page || !page.sections.some((section) => section.id === payload.sectionId)) {
    return { ok: false, error: 'Selected section no longer exists.' }
  }
  const remaining = page.sections
    .filter((section) => section.id !== payload.sectionId)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((section, position) => ({ ...section, order: position }))
  const nextPages = state.pages.map((candidate) =>
    candidate.id === page.id ? { ...candidate, sections: remaining } : candidate,
  )
  return finalize(state, nextPages)
}

export function commandLinkPageFeatures(
  state: ProjectSitemapState,
  payload: { pageId: string; featureIds: readonly string[] },
): SitemapCommandResult {
  const page = state.pages.find((candidate) => candidate.id === payload.pageId)
  if (!page) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  const linked = Array.from(new Set(payload.featureIds))
  const nextPages = state.pages.map((candidate) =>
    candidate.id === page.id ? { ...candidate, linkedFeatureIds: linked } : candidate,
  )
  return finalize(state, nextPages)
}

/**
 * Commits layout positions / camera state without changing the content
 * revision or the canonical page collection.
 */
export function commandCommitSitemapLayout(
  state: ProjectSitemapState,
  positions: Record<string, SitemapNodePosition>,
): ProjectSitemapState {
  return {
    ...state,
    positions: { ...state.positions, ...positions },
    hasInitialLayout: true,
    updatedAt: new Date().toISOString(),
  }
}

export function commandSetSitemapViewport(
  state: ProjectSitemapState,
  viewport: SitemapViewportState,
): ProjectSitemapState {
  return {
    ...state,
    viewport,
  }
}

/**
 * Replaces positions after an explicit Arrange action or structural change.
 * Drops stale positions for pages that no longer exist.
 */
export function commandApplySitemapAutoLayout(
  state: ProjectSitemapState,
  positions: Record<string, SitemapNodePosition>,
): ProjectSitemapState {
  const validIds = new Set(state.pages.map((page) => page.id))
  const nextPositions: Record<string, SitemapNodePosition> = {}
  for (const [id, pos] of Object.entries(positions)) {
    if (validIds.has(id)) {
      nextPositions[id] = pos
    }
  }
  return {
    ...state,
    positions: nextPositions,
    hasInitialLayout: true,
    updatedAt: new Date().toISOString(),
  }
}
