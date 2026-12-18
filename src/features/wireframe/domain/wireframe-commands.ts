import type {
  WireframePageSource,
  WireframeSectionSource,
  WireframeSourceSnapshot,
} from '@/features/sitemap/domain/wireframe-source'
import {
  classifyWireframePageLayout,
  computeWireframeFitViewport,
  computeWireframePositions,
  createWireframePage,
  generateSectionLayout,
  isWireframeApplicable,
} from './wireframe-composer'
import {
  WIREFRAME_GENERATOR_VERSION,
  type ProjectWireframeState,
  type WireframeConflict,
  type WireframeDevice,
  type WireframeLayoutType,
  type WireframePage,
  type WireframeSectionContent,
  type WireframeSectionLayout,
  type WireframeViewportState,
} from './wireframe-schema'

export interface WireframeCommandResult {
  ok: boolean
  error?: string
  nextState?: ProjectWireframeState
}

function sortSections(sectionLayouts: readonly WireframeSectionLayout[]): WireframeSectionLayout[] {
  return [...sectionLayouts].sort(
    (a, b) => a.order - b.order || a.sectionId.localeCompare(b.sectionId),
  )
}

function pageManualFlag(sectionLayouts: readonly WireframeSectionLayout[]): boolean {
  return sectionLayouts.some((section) => section.manuallyEdited)
}

function findSourcePage(
  snapshot: WireframeSourceSnapshot,
  pageId: string,
): WireframePageSource | null {
  return snapshot.pages.find((page) => page.pageId === pageId) ?? null
}

function findSourceSection(
  page: WireframePageSource,
  sectionId: string,
): WireframeSectionSource | null {
  return page.sections.find((section) => section.id === sectionId) ?? null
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
      next[page.pageId] = { ...position }
    }
  }
  return next
}

function recomputeRevision(state: Omit<ProjectWireframeState, 'revision'>): string {
  const payload = JSON.stringify({
    projectId: state.projectId,
    sourceSitemapRevision: state.sourceSitemapRevision,
    applicability: state.applicability,
    notApplicableReason: state.notApplicableReason,
    pages: state.pages.map((page) => ({
      pageId: page.pageId,
      sourceSitemapRevision: page.sourceSitemapRevision,
      layout: page.layout,
      manuallyEdited: page.manuallyEdited,
      sectionLayouts: sortSections(page.sectionLayouts).map((section) => ({
        sectionId: section.sectionId,
        layoutType: section.layoutType,
        content: section.content,
        order: section.order,
      })),
    })),
  })
  let hash = 2166136261
  for (let index = 0; index < payload.length; index += 1) {
    hash ^= payload.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `wire_${(hash >>> 0).toString(36)}`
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

function reconcileSection(
  current: WireframeSectionLayout | undefined,
  generated: WireframeSectionLayout,
  source: WireframeSectionSource,
): WireframeSectionLayout {
  if (!current) {
    return generated
  }
  if (current.manuallyEdited) {
    return {
      ...current,
      order: source.order,
    }
  }
  return {
    ...generated,
    order: source.order,
  }
}

function reconcilePage(
  existing: WireframePage | undefined,
  pageSource: WireframePageSource,
  snapshot: WireframeSourceSnapshot,
  nowIso: string,
): {
  page: WireframePage
  conflicts: WireframeConflict[]
} {
  const pageLayout = classifyWireframePageLayout(snapshot, pageSource)
  if (!existing) {
    return {
      page: createWireframePage(snapshot, pageSource, nowIso),
      conflicts: [],
    }
  }

  const existingById = new Map(
    existing.sectionLayouts.map((section) => [section.sectionId, section]),
  )
  const sourceIds = new Set(pageSource.sections.map((section) => section.id))
  const conflicts: WireframeConflict[] = []

  for (const orphan of existing.sectionLayouts) {
    if (!sourceIds.has(orphan.sectionId)) {
      conflicts.push({
        id: `orphan_section:${existing.pageId}:${orphan.sectionId}`,
        pageId: existing.pageId,
        kind: 'orphaned-section',
        message: `Section “${orphan.sectionId}” no longer exists in the Sitemap for “${pageSource.name}”.`,
        sourceSitemapRevision: snapshot.sourceSitemapRevision,
      })
    }
  }

  const sectionLayouts = [...pageSource.sections]
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((section, index) => {
      const generated = generateSectionLayout(snapshot, pageSource, section, index)
      return reconcileSection(existingById.get(section.id), generated, section)
    })

  if (sectionLayouts.length === 0 && existing.sectionLayouts.length > 0) {
    conflicts.push({
      id: `empty_sections:${pageSource.pageId}:${snapshot.sourceSitemapRevision}`,
      pageId: pageSource.pageId,
      kind: 'missing-section',
      message: `“${pageSource.name}” has no Sitemap sections; the previous wireframe sections were kept out of the active frame.`,
      sourceSitemapRevision: snapshot.sourceSitemapRevision,
    })
  }

  const page: WireframePage = {
    ...existing,
    pageId: pageSource.pageId,
    sourceSitemapRevision: snapshot.sourceSitemapRevision,
    layout: existing.manuallyEdited ? existing.layout : pageLayout,
    sectionLayouts,
    manuallyEdited: pageManualFlag(sectionLayouts) || existing.manuallyEdited,
    updatedAt: nowIso,
  }

  return { page, conflicts }
}

export function initializeWireframeState(
  snapshot: WireframeSourceSnapshot,
  nowIso = new Date().toISOString(),
): ProjectWireframeState {
  if (!isWireframeApplicable(snapshot)) {
    return {
      projectId: snapshot.projectId,
      revision: 'wire_0',
      layoutRevision: 1,
      sourceSitemapRevision: snapshot.sourceSitemapRevision,
      applicability: 'not-applicable',
      notApplicableReason:
        snapshot.notApplicableReason ||
        'This project has no user-facing pages or screens, so no wireframes apply.',
      pages: [],
      positions: {},
      canvasState: { viewport: null, selectedPageId: null },
      conflicts: [],
      generatorVersion: WIREFRAME_GENERATOR_VERSION,
      updatedAt: nowIso,
    }
  }

  const pages = snapshot.pages.map((page) => createWireframePage(snapshot, page, nowIso))
  const positions = computeWireframePositions(pages)
  const withPositions = pages.map((page) => ({
    ...page,
    position: positions[page.pageId],
  }))
  return finalize(
    {
      projectId: snapshot.projectId,
      layoutRevision: 1,
      sourceSitemapRevision: snapshot.sourceSitemapRevision,
      applicability: 'applicable',
      notApplicableReason: '',
      pages: withPositions,
      positions,
      canvasState: { viewport: null, selectedPageId: null },
      conflicts: [],
      generatorVersion: WIREFRAME_GENERATOR_VERSION,
    },
    nowIso,
  )
}

/**
 * Reconciles a saved wireframe against the current canonical Sitemap snapshot.
 * It never duplicates the Sitemap hierarchy: page/section existence and order
 * come from Sitemap, while manual layouts and placeholder copy remain owned by
 * Wireframe. Stable IDs are the join key; unsupported or orphaned state is
 * surfaced as a conflict instead of being silently regenerated.
 */
export function reconcileWireframeWithSitemap(
  existing: ProjectWireframeState | null | undefined,
  snapshot: WireframeSourceSnapshot,
  nowIso = new Date().toISOString(),
): ProjectWireframeState {
  if (!isWireframeApplicable(snapshot)) {
    const base = initializeWireframeState(snapshot, nowIso)
    return existing
      ? {
          ...base,
          layoutRevision: existing.layoutRevision,
          canvasState: { viewport: null, selectedPageId: null },
        }
      : base
  }

  if (!existing) {
    return initializeWireframeState(snapshot, nowIso)
  }

  const existingById = new Map(existing.pages.map((page) => [page.pageId, page]))
  const sourceIds = new Set(snapshot.pages.map((page) => page.pageId))
  const conflicts: WireframeConflict[] = []

  for (const page of existing.pages) {
    if (!sourceIds.has(page.pageId)) {
      conflicts.push({
        id: `missing_page:${page.pageId}:${snapshot.sourceSitemapRevision}`,
        pageId: page.pageId,
        kind: 'missing-page',
        message: `Page “${page.pageId}” no longer exists in the Sitemap.`,
        sourceSitemapRevision: snapshot.sourceSitemapRevision,
      })
    }
  }

  const pages = snapshot.pages.map((pageSource) => {
    const result = reconcilePage(existingById.get(pageSource.pageId), pageSource, snapshot, nowIso)
    conflicts.push(...result.conflicts)
    return result.page
  })

  const samePageOrder =
    existing.pages.length === pages.length &&
    existing.pages.every((page, index) => page.pageId === pages[index]?.pageId)
  const positions = samePageOrder
    ? defaultPositionsForPages(pages, existing.positions)
    : computeWireframePositions(pages)
  const pagesWithPositions = pages.map((page) => ({
    ...page,
    position: positions[page.pageId],
  }))
  const selectedPageId = existing.canvasState.selectedPageId
  const selectedStillExists =
    selectedPageId !== null &&
    selectedPageId !== undefined &&
    pagesWithPositions.some((page) => page.pageId === selectedPageId)

  const next = finalize(
    {
      ...existing,
      sourceSitemapRevision: snapshot.sourceSitemapRevision,
      applicability: 'applicable',
      notApplicableReason: '',
      pages: pagesWithPositions,
      positions,
      canvasState: {
        ...existing.canvasState,
        selectedPageId: selectedStillExists ? selectedPageId : null,
      },
      conflicts,
      generatorVersion: WIREFRAME_GENERATOR_VERSION,
    },
    nowIso,
  )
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

export function commandUpdateWireframeSectionLayout(
  state: ProjectWireframeState,
  snapshot: WireframeSourceSnapshot,
  payload: {
    pageId: string
    sectionId: string
    layoutType: WireframeLayoutType
  },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const sourcePage = findSourcePage(snapshot, payload.pageId)
  if (!sourcePage || !findSourceSection(sourcePage, payload.sectionId)) {
    return { ok: false, error: 'Selected section no longer exists in the Sitemap.' }
  }
  const targetPage = state.pages.find((page) => page.pageId === payload.pageId)
  if (
    !targetPage ||
    !targetPage.sectionLayouts.some((section) => section.sectionId === payload.sectionId)
  ) {
    return { ok: false, error: 'Selected wireframe section no longer exists.' }
  }
  const nextState = updatePage(
    state,
    payload.pageId,
    (page) => ({
      ...page,
      sectionLayouts: page.sectionLayouts.map((section) =>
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
  snapshot: WireframeSourceSnapshot,
  payload: {
    pageId: string
    sectionId: string
    content: Partial<WireframeSectionContent>
  },
  nowIso = new Date().toISOString(),
): WireframeCommandResult {
  const sourcePage = findSourcePage(snapshot, payload.pageId)
  if (!sourcePage || !findSourceSection(sourcePage, payload.sectionId)) {
    return { ok: false, error: 'Selected section no longer exists in the Sitemap.' }
  }
  const trimmedDescription =
    payload.content.description !== undefined ? payload.content.description.trim() : undefined
  if (trimmedDescription !== undefined && trimmedDescription.length > 320) {
    return { ok: false, error: 'Section copy must be 320 characters or fewer.' }
  }
  const targetPage = state.pages.find((page) => page.pageId === payload.pageId)
  if (
    !targetPage ||
    !targetPage.sectionLayouts.some((section) => section.sectionId === payload.sectionId)
  ) {
    return { ok: false, error: 'Selected wireframe section no longer exists.' }
  }
  const nextState = updatePage(
    state,
    payload.pageId,
    (page) => ({
      ...page,
      sectionLayouts: page.sectionLayouts.map((section) => {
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
  const sourcePage = findSourcePage(snapshot, payload.pageId)
  const sourceSection = sourcePage ? findSourceSection(sourcePage, payload.sectionId) : null
  if (!sourcePage || !sourceSection) {
    return { ok: false, error: 'Selected section no longer exists in the Sitemap.' }
  }
  const targetPage = state.pages.find((page) => page.pageId === payload.pageId)
  if (!targetPage) {
    return { ok: false, error: 'Selected wireframe page no longer exists.' }
  }
  const generated = generateSectionLayout(snapshot, sourcePage, sourceSection, sourceSection.order)
  const nextState = updatePage(
    state,
    payload.pageId,
    (page) => {
      const sectionLayouts = sortSections(
        page.sectionLayouts.map((section) =>
          section.sectionId === payload.sectionId ? generated : section,
        ),
      )
      return {
        ...page,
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
  if (!state.pages.some((page) => page.pageId === payload.pageId)) {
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

export function commandClearWireframeConflicts(
  state: ProjectWireframeState,
  nowIso = new Date().toISOString(),
): ProjectWireframeState {
  if (state.conflicts.length === 0) return state
  return { ...state, conflicts: [], updatedAt: nowIso }
}

/**
 * True when the canonical Sitemap structure changed in a way the wireframe
 * artifact must reconcile against (content revision, page identity, or section
 * membership/order). Layout-only Sitemap changes never trigger this.
 */
export function wireframeNeedsReconcile(
  state: ProjectWireframeState | null | undefined,
  snapshot: WireframeSourceSnapshot,
): boolean {
  if (!state) return true
  if (!isWireframeApplicable(snapshot)) {
    return (
      state.applicability !== 'not-applicable' ||
      state.sourceSitemapRevision !== snapshot.sourceSitemapRevision
    )
  }
  if (state.applicability !== 'applicable') return true
  if (state.sourceSitemapRevision !== snapshot.sourceSitemapRevision) return true
  if (state.pages.length !== snapshot.pages.length) return true
  for (const pageSource of snapshot.pages) {
    const page = state.pages.find((candidate) => candidate.pageId === pageSource.pageId)
    if (!page) return true
    if (page.sourceSitemapRevision !== snapshot.sourceSitemapRevision) return true
    const sourceSections = [...pageSource.sections].sort(
      (a, b) => a.order - b.order || a.id.localeCompare(b.id),
    )
    if (page.sectionLayouts.length !== sourceSections.length) return true
    for (let index = 0; index < sourceSections.length; index += 1) {
      const sourceSection = sourceSections[index]
      const section = page.sectionLayouts[index]
      if (!sourceSection || !section) return true
      if (section.sectionId !== sourceSection.id) return true
      if (section.order !== index) return true
    }
  }
  return false
}

export function wireframeNeedsPersistence(
  persisted: ProjectWireframeState | null | undefined,
  next: ProjectWireframeState,
): boolean {
  if (!persisted) return true
  if (persisted.applicability !== next.applicability) return true
  if (persisted.sourceSitemapRevision !== next.sourceSitemapRevision) return true
  if (persisted.notApplicableReason !== next.notApplicableReason) return true
  if (persisted.revision !== next.revision) return true
  if (persisted.pages.length !== next.pages.length) return true
  if (persisted.conflicts.length !== next.conflicts.length) return true
  if (JSON.stringify(persisted.positions) !== JSON.stringify(next.positions)) return true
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
