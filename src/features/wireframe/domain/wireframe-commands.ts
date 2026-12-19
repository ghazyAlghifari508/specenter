import {
  createWireframeId,
  normalizeWireframeSlug,
  type WireframePageSource,
  type WireframeSectionSource,
  type WireframeSourceSnapshot,
} from './wireframe-source'
import {
  classifyWireframePageLayout,
  computeWireframeFitViewport,
  computeWireframePositions,
  generateSectionLayout,
} from './wireframe-composer'
import {
  WIREFRAME_GENERATOR_VERSION,
  type ProjectWireframeState,
  type WireframeDevice,
  type WireframeLayoutType,
  type WireframePage,
  type WireframeSectionContent,
  type WireframeSectionLayout,
  type WireframeViewportState,
} from './wireframe-schema'
import { computeWireframeRevision, sortWireframeSections } from './wireframe-revision'

export interface WireframeCommandResult {
  ok: boolean
  error?: string
  nextState?: ProjectWireframeState
}

function recomputeRevision(state: Omit<ProjectWireframeState, 'revision'>): string {
  return computeWireframeRevision(state)
}

function finalize(
  state: Omit<ProjectWireframeState, 'revision' | 'updatedAt'>,
  updatedAt: string,
): ProjectWireframeState {
  const next = { ...state, updatedAt }
  return {
    ...next,
    revision: recomputeRevision(next),
  }
}

function pageManualFlag(sectionLayouts: readonly WireframeSectionLayout[]): boolean {
  return sectionLayouts.some((section) => section.manuallyEdited)
}

function defaultPositionsForPages(
  pages: readonly WireframePage[],
  existing: Readonly<Record<string, { x: number; y: number }>>,
): Record<string, { x: number; y: number }> {
  const defaults = computeWireframePositions(pages)
  const next: Record<string, { x: number; y: number }> = {}
  for (const page of pages) {
    const position = existing[page.pageId] ?? page.position ?? defaults[page.pageId]
    if (position) {
      next[page.pageId] = { x: position.x, y: position.y }
    }
  }
  return next
}

function updatePage(
  state: ProjectWireframeState,
  pageId: string,
  updater: (page: WireframePage) => WireframePage,
  nowIso: string,
  options?: { markEdited?: boolean; relayout?: boolean },
): ProjectWireframeState {
  const pages = state.pages.map((page) => {
    if (page.pageId !== pageId) return page
    const next = updater(page)
    return {
      ...next,
      manuallyEdited: options?.markEdited ? true : next.manuallyEdited,
      updatedAt: nowIso,
    }
  })
  const nextPositions = options?.relayout
    ? computeWireframePositions(pages)
    : defaultPositionsForPages(pages, state.positions)
  const pagesWithPositions = pages.map((page) => ({
    ...page,
    position: nextPositions[page.pageId],
  }))
  return finalize(
    {
      ...state,
      pages: pagesWithPositions,
      positions: nextPositions,
      layoutRevision: state.layoutRevision + 1,
    },
    nowIso,
  )
}

function findPage(state: ProjectWireframeState, pageId: string): WireframePage | null {
  return state.pages.find((page) => page.pageId === pageId) ?? null
}

export function commandUpdateWireframePageMeta(
  state: ProjectWireframeState,
  payload: {
    pageId: string
    name?: string
    slug?: string
    title?: string
    description?: string
  },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const target = findPage(state, payload.pageId)
  if (!target) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  const nextName = payload.name !== undefined ? payload.name.trim() : (target.name ?? '')
  if (nextName.length === 0) {
    return { ok: false, error: 'Page name is required.' }
  }
  let nextSlug = target.slug ?? normalizeWireframeSlug(nextName)
  if (payload.slug !== undefined) {
    nextSlug = normalizeWireframeSlug(payload.slug)
    if (nextSlug === '/') {
      return { ok: false, error: 'Slug is required.' }
    }
    const conflict = state.pages.find(
      (page) => page.pageId !== target.pageId && page.slug === nextSlug,
    )
    if (conflict) {
      return {
        ok: false,
        error: `Slug "${nextSlug}" is already used by ${conflict.name ?? conflict.pageId}.`,
      }
    }
  }
  const nextState = updatePage(
    state,
    payload.pageId,
    (page) => ({
      ...page,
      name: nextName,
      slug: nextSlug,
      title: payload.title !== undefined ? payload.title.trim() : (page.title ?? nextName),
      description:
        payload.description !== undefined ? payload.description.trim() : (page.description ?? ''),
    }),
    nowIso,
  )
  return { ok: true, nextState }
}

export function commandRenameWireframeSection(
  state: ProjectWireframeState,
  payload: { pageId: string; sectionId: string; title: string },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const title = payload.title.trim()
  if (title.length === 0) {
    return { ok: false, error: 'Section title is required.' }
  }
  const page = findPage(state, payload.pageId)
  if (!page || !page.sectionLayouts.some((section) => section.sectionId === payload.sectionId)) {
    return { ok: false, error: 'Selected section no longer exists.' }
  }
  const nextState = updatePage(
    state,
    payload.pageId,
    (current) => ({
      ...current,
      sectionLayouts: current.sectionLayouts.map((section) =>
        section.sectionId === payload.sectionId ? { ...section, title } : section,
      ),
    }),
    nowIso,
  )
  return { ok: true, nextState }
}

export function commandReorderWireframeSection(
  state: ProjectWireframeState,
  payload: { pageId: string; sectionId: string; direction: 'up' | 'down' },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const page = findPage(state, payload.pageId)
  if (!page) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  const ordered = sortWireframeSections(page.sectionLayouts)
  const index = ordered.findIndex((section) => section.sectionId === payload.sectionId)
  const swapIndex = payload.direction === 'up' ? index - 1 : index + 1
  if (index < 0 || swapIndex < 0 || swapIndex >= ordered.length) {
    return { ok: false, error: 'The selected section is already at that edge.' }
  }
  const reordered = [...ordered]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(swapIndex, 0, moved!)
  const orderById = new Map(reordered.map((section, position) => [section.sectionId, position]))
  const nextState = updatePage(
    state,
    payload.pageId,
    (current) => ({
      ...current,
      sectionLayouts: current.sectionLayouts.map((section) => ({
        ...section,
        order: orderById.get(section.sectionId) ?? section.order,
      })),
    }),
    nowIso,
  )
  return { ok: true, nextState }
}

export function commandAddWireframeSection(
  state: ProjectWireframeState,
  snapshot: WireframeSourceSnapshot | null,
  payload: { pageId: string; title?: string },
  nowIso = new Date().toISOString(),
): WireframeCommandResult & { createdSectionId?: string } {
  const page = findPage(state, payload.pageId)
  if (!page) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  const title = (payload.title ?? 'New section').trim()
  if (title.length === 0) {
    return { ok: false, error: 'Section title is required.' }
  }
  const usedIds = state.pages.flatMap((candidate) => [
    candidate.pageId,
    ...candidate.sectionLayouts.map((section) => section.sectionId),
  ])
  const sectionId = createWireframeId('section', title, usedIds)
  const order =
    page.sectionLayouts.length === 0
      ? 0
      : Math.max(...page.sectionLayouts.map((section) => section.order)) + 1
  const sourcePage = snapshot?.pages.find((candidate) => candidate.pageId === payload.pageId)
  const sectionSource: WireframeSectionSource = {
    id: sectionId,
    title,
    order,
    linkedFeatureIds: [],
  }
  const newSection: WireframeSectionLayout = sourcePage
    ? generateSectionLayout(snapshot!, sourcePage, sectionSource, order)
    : {
        sectionId,
        title,
        linkedFeatureIds: [],
        layoutType: 'generic',
        content: {
          description: `Placeholder content for ${title}.`,
          placeholder: { rows: 3 },
        },
        order,
        manuallyEdited: false,
      }
  const nextState = updatePage(
    state,
    payload.pageId,
    (current) => ({
      ...current,
      sectionLayouts: [...current.sectionLayouts, newSection],
    }),
    nowIso,
  )
  return { ok: true, nextState, createdSectionId: sectionId }
}

export function commandDeleteWireframeSection(
  state: ProjectWireframeState,
  payload: { pageId: string; sectionId: string },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const page = findPage(state, payload.pageId)
  if (!page || !page.sectionLayouts.some((section) => section.sectionId === payload.sectionId)) {
    return { ok: false, error: 'Selected section no longer exists.' }
  }
  const nextState = updatePage(
    state,
    payload.pageId,
    (current) => {
      const remaining = sortWireframeSections(
        current.sectionLayouts.filter((section) => section.sectionId !== payload.sectionId),
      ).map((section, position) => ({ ...section, order: position }))
      return {
        ...current,
        sectionLayouts: remaining,
        manuallyEdited: pageManualFlag(remaining) || current.manuallyEdited,
      }
    },
    nowIso,
  )
  return { ok: true, nextState }
}

export function commandUpdateWireframeSectionLayout(
  state: ProjectWireframeState,
  payload: {
    pageId: string
    sectionId: string
    layoutType: WireframeLayoutType
  },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const page = findPage(state, payload.pageId)
  if (!page || !page.sectionLayouts.some((section) => section.sectionId === payload.sectionId)) {
    return { ok: false, error: 'Selected wireframe section no longer exists.' }
  }
  const nextState = updatePage(
    state,
    payload.pageId,
    (current) => ({
      ...current,
      sectionLayouts: current.sectionLayouts.map((section) =>
        section.sectionId === payload.sectionId
          ? { ...section, layoutType: payload.layoutType, manuallyEdited: true }
          : section,
      ),
    }),
    nowIso,
    { markEdited: true },
  )
  return { ok: true, nextState }
}

export function commandUpdateWireframeSectionContent(
  state: ProjectWireframeState,
  payload: {
    pageId: string
    sectionId: string
    content: Partial<WireframeSectionContent>
  },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const trimmedDescription =
    payload.content.description !== undefined ? payload.content.description.trim() : undefined
  if (trimmedDescription !== undefined && trimmedDescription.length > 320) {
    return { ok: false, error: 'Section copy must be 320 characters or fewer.' }
  }
  const page = findPage(state, payload.pageId)
  if (!page || !page.sectionLayouts.some((section) => section.sectionId === payload.sectionId)) {
    return { ok: false, error: 'Selected wireframe section no longer exists.' }
  }
  const nextState = updatePage(
    state,
    payload.pageId,
    (current) => ({
      ...current,
      sectionLayouts: current.sectionLayouts.map((section) => {
        if (section.sectionId !== payload.sectionId) return section
        return {
          ...section,
          content: {
            ...section.content,
            ...(trimmedDescription !== undefined ? { description: trimmedDescription } : {}),
            placeholder: {
              ...section.content.placeholder,
              ...payload.content.placeholder,
            },
          },
          manuallyEdited: true,
        }
      }),
    }),
    nowIso,
    { markEdited: true },
  )
  return { ok: true, nextState }
}

export function commandResetWireframeSectionToDefault(
  state: ProjectWireframeState,
  snapshot: WireframeSourceSnapshot,
  payload: { pageId: string; sectionId: string },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const sourcePage = snapshot.pages.find((page) => page.pageId === payload.pageId)
  const sourceSection = sourcePage?.sections.find((section) => section.id === payload.sectionId)
  if (!sourcePage || !sourceSection) {
    return { ok: false, error: 'Selected section no longer exists.' }
  }
  if (!findPage(state, payload.pageId)) {
    return { ok: false, error: 'Selected wireframe page no longer exists.' }
  }
  const generated = generateSectionLayout(snapshot, sourcePage, sourceSection, sourceSection.order)
  const nextState = updatePage(
    state,
    payload.pageId,
    (current) => {
      const sectionLayouts = sortWireframeSections(
        current.sectionLayouts.map((section) =>
          section.sectionId === payload.sectionId
            ? {
                ...generated,
                title: section.title ?? sourceSection.title,
                linkedFeatureIds:
                  section.linkedFeatureIds.length > 0
                    ? section.linkedFeatureIds
                    : [...sourceSection.linkedFeatureIds],
              }
            : section,
        ),
      )
      return {
        ...current,
        sectionLayouts,
        manuallyEdited: pageManualFlag(sectionLayouts),
      }
    },
    nowIso,
  )
  return { ok: true, nextState }
}

export function commandSetWireframeDevice(
  state: ProjectWireframeState,
  payload: { pageId: string; device: WireframeDevice },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  if (!findPage(state, payload.pageId)) {
    return { ok: false, error: 'Selected wireframe page no longer exists.' }
  }
  const nextState = updatePage(
    state,
    payload.pageId,
    (page) => ({ ...page, device: payload.device }),
    nowIso,
    { relayout: true },
  )
  return { ok: true, nextState }
}

export function commandCommitWireframePositions(
  state: ProjectWireframeState,
  positions: Readonly<Record<string, { x: number; y: number }>>,
  nowIso = new Date().toISOString(),
): ProjectWireframeState {
  const validIds = new Set(state.pages.map((page) => page.pageId))
  const nextPositions: Record<string, { x: number; y: number }> = {}
  for (const [id, position] of Object.entries(positions)) {
    if (validIds.has(id)) {
      nextPositions[id] = { x: position.x, y: position.y }
    }
  }
  const positionsChanged = Object.entries(nextPositions).some(([id, position]) => {
    const current = state.positions[id]
    return !current || current.x !== position.x || current.y !== position.y
  })
  const pages = state.pages.map((page) => ({
    ...page,
    ...(nextPositions[page.pageId] ? { position: nextPositions[page.pageId] } : {}),
  }))
  return finalize(
    {
      ...state,
      pages,
      positions: { ...state.positions, ...nextPositions },
      layoutRevision: positionsChanged ? state.layoutRevision + 1 : state.layoutRevision,
    },
    nowIso,
  )
}

export function commandArrangeWireframeFrames(
  state: ProjectWireframeState,
  nowIso = new Date().toISOString(),
): ProjectWireframeState {
  const positions = computeWireframePositions(state.pages)
  return commandCommitWireframePositions(state, positions, nowIso)
}

export function commandSetWireframeViewport(
  state: ProjectWireframeState,
  viewport: WireframeViewportState | null,
): ProjectWireframeState {
  return {
    ...state,
    canvasState: { ...state.canvasState, viewport },
  }
}

function descendantsOf(pages: readonly WireframePage[], pageId: string): Set<string> {
  const removed = new Set([pageId])
  let changed = true
  while (changed) {
    changed = false
    for (const page of pages) {
      if (page.parentPageId && removed.has(page.parentPageId) && !removed.has(page.pageId)) {
        removed.add(page.pageId)
        changed = true
      }
    }
  }
  return removed
}

export function commandDeleteWireframePage(
  state: ProjectWireframeState,
  pageId: string,
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const target = findPage(state, pageId)
  if (!target) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  if ((target.parentPageId ?? null) === null) {
    return { ok: false, error: 'The root page cannot be deleted.' }
  }
  const removed = descendantsOf(state.pages, pageId)
  const nextPages = state.pages
    .filter((page) => !removed.has(page.pageId))
    .map((page, index) => ({ ...page, order: index }))
  const nextPositions = defaultPositionsForPages(nextPages, state.positions)
  const pagesWithPositions = nextPages.map((page) => ({
    ...page,
    position: nextPositions[page.pageId],
  }))
  const selectedPageId = state.canvasState.selectedPageId
  const nextState = finalize(
    {
      ...state,
      pages: pagesWithPositions,
      positions: nextPositions,
      canvasState: {
        ...state.canvasState,
        selectedPageId: selectedPageId && !removed.has(selectedPageId) ? selectedPageId : null,
      },
    },
    nowIso,
  )
  return { ok: true, nextState }
}

export function commandReparentWireframePage(
  state: ProjectWireframeState,
  payload: { pageId: string; targetParentPageId: string | null },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const target = findPage(state, payload.pageId)
  if (!target) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  if (payload.targetParentPageId === payload.pageId) {
    return { ok: false, error: 'A page cannot be nested under itself.' }
  }
  if (
    payload.targetParentPageId &&
    (!findPage(state, payload.targetParentPageId) ||
      descendantsOf(state.pages, payload.pageId).has(payload.targetParentPageId))
  ) {
    return { ok: false, error: 'Invalid destination page.' }
  }
  if ((target.parentPageId ?? null) === null) {
    return { ok: false, error: 'The root page cannot be moved.' }
  }
  const siblings = state.pages.filter(
    (page) =>
      (page.parentPageId ?? null) === payload.targetParentPageId && page.pageId !== target.pageId,
  )
  const nextPages = state.pages.map((page) =>
    page.pageId === payload.pageId
      ? {
          ...page,
          parentPageId: payload.targetParentPageId,
          order: siblings.length,
        }
      : page,
  )
  const nextState = finalize({ ...state, pages: nextPages }, nowIso)
  return { ok: true, nextState }
}

export function commandReorderWireframePage(
  state: ProjectWireframeState,
  payload: { pageId: string; direction: 'up' | 'down' },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const target = findPage(state, payload.pageId)
  if (!target) {
    return { ok: false, error: 'Selected page no longer exists.' }
  }
  const parentId = target.parentPageId ?? null
  const siblings = state.pages
    .filter((page) => (page.parentPageId ?? null) === parentId)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.pageId.localeCompare(b.pageId))
  const index = siblings.findIndex((page) => page.pageId === payload.pageId)
  const swapIndex = payload.direction === 'up' ? index - 1 : index + 1
  if (index < 0 || swapIndex < 0 || swapIndex >= siblings.length) {
    return { ok: false, error: 'The selected page is already at that edge.' }
  }
  const reordered = [...siblings]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(swapIndex, 0, moved!)
  const orderById = new Map(
    reordered.map((page, position) => [page.pageId, position + (parentId ? 1 : 0)]),
  )
  const nextPages = state.pages.map((page) =>
    orderById.has(page.pageId) ? { ...page, order: orderById.get(page.pageId)! } : page,
  )
  const nextState = finalize({ ...state, pages: nextPages }, nowIso)
  return { ok: true, nextState }
}

export function wireframeNeedsPersistence(
  persisted: ProjectWireframeState | null | undefined,
  next: ProjectWireframeState,
): boolean {
  if (!persisted) return true
  if (persisted.generatorVersion !== next.generatorVersion) return true
  if (persisted.applicability !== next.applicability) return true
  if (persisted.sourceSitemapRevision !== next.sourceSitemapRevision) return true
  if (persisted.notApplicableReason !== next.notApplicableReason) return true
  if (persisted.revision !== next.revision) return true
  if (persisted.pages.length !== next.pages.length) return true
  if (persisted.conflicts.length !== next.conflicts.length) return true
  if (JSON.stringify(persisted.positions) !== JSON.stringify(next.positions)) return true
  if (JSON.stringify(persisted.pages) !== JSON.stringify(next.pages)) return true
  return false
}

export function resolveWireframeSelectedPage(
  state: ProjectWireframeState | null | undefined,
  selectedPageId: string | null | undefined,
): string | null {
  if (!state || !selectedPageId) return null
  return state.pages.some((page) => page.pageId === selectedPageId) ? selectedPageId : null
}

export function resolveWireframeFitViewport(
  state: ProjectWireframeState,
  canvasWidth: number,
  canvasHeight: number,
): WireframeViewportState {
  return computeWireframeFitViewport(state.pages, canvasWidth, canvasHeight)
}

export { classifyWireframePageLayout, computeWireframePositions, WIREFRAME_GENERATOR_VERSION }
export type { WireframePageSource }
