import type { ProjectRecord } from '@/schemas/project'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectSitemapState } from '@/features/sitemap/domain/sitemap-schema'
import {
  WIREFRAME_GENERATOR_VERSION,
  type ProjectWireframeState,
  type WireframePage,
  type WireframeSectionLayout,
} from './wireframe-schema'
import {
  buildWireframeSnapshotFromPages,
  type WireframePageMetadataSource,
  type WireframeSourceContext,
} from './wireframe-source'
import {
  classifyWireframePageLayout,
  computeWireframePositions,
  createWireframePage,
  generateSectionLayout,
} from './wireframe-composer'
import { deriveScreensFromScope, pagesFromLegacySitemapPages } from './wireframe-screens'
import { computeWireframeRevision } from './wireframe-revision'

export interface ResolveProjectWireframeInput {
  project: ProjectRecord | null
  canvasState?: ProjectFeatureCanvasState | null
  nowIso?: string
}

export interface ProjectWireframeResolution {
  state: ProjectWireframeState | null
  insufficientReason: string | null
  needsPersistence: boolean
}

function humanizeId(id: string, prefix: string): string {
  const pattern = prefix === 'section' ? /^(?:section|sec)_/ : /^page_/
  const stripped = id.replace(pattern, '').replace(/[-_]+/g, ' ').trim()
  if (!stripped) return prefix === 'page' ? 'Page' : 'Section'
  return stripped.charAt(0).toUpperCase() + stripped.slice(1)
}

function uniqueSlug(base: string, taken: Set<string>): string {
  if (!taken.has(base)) {
    taken.add(base)
    return base
  }
  let counter = 2
  while (taken.has(`${base}-${counter}`)) counter += 1
  const next = `${base}-${counter}`
  taken.add(next)
  return next
}

function slugFor(name: string): string {
  const segments = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return segments ? `/${segments}` : '/page'
}

function contextOf(project: ProjectRecord, canvasState?: ProjectFeatureCanvasState | null) {
  const confirmedDiscovery =
    project.confirmedDiscovery ?? project.featureGenerationHandoff?.confirmedDiscovery ?? null
  const featureCanvas = canvasState ?? project.featureCanvasState ?? null
  return {
    confirmedDiscovery,
    featureCanvas,
    sourceContext: {
      confirmedDiscovery,
      featureNodes: featureCanvas?.nodes ?? [],
      sourceHierarchyRevision: featureCanvas?.hierarchyRevision,
    } satisfies WireframeSourceContext,
  }
}

function canonicalizeState(
  state: ProjectWireframeState,
  nowIso: string,
): { state: ProjectWireframeState; changed: boolean } {
  const takenSlugs = new Set<string>()
  const seenPageIds = new Set<string>()
  const pages: WireframePage[] = []
  state.pages.forEach((page, pageIndex) => {
    if (seenPageIds.has(page.pageId)) return
    seenPageIds.add(page.pageId)
    const name = page.name?.trim() || humanizeId(page.pageId, 'page')
    const slug = uniqueSlug(page.slug?.trim() ? page.slug.trim() : slugFor(name), takenSlugs)
    const seenSections = new Set<string>()
    const rawSections = page.sectionLayouts.filter((section) => {
      if (seenSections.has(section.sectionId)) return false
      seenSections.add(section.sectionId)
      return true
    })
    const sortedSections = [...rawSections].sort(
      (a, b) => a.order - b.order || a.sectionId.localeCompare(b.sectionId),
    )
    const sectionLayouts: WireframeSectionLayout[] = sortedSections.map((section, index) => ({
      ...section,
      title: section.title?.trim() || humanizeId(section.sectionId, 'section'),
      linkedFeatureIds: Array.from(new Set(section.linkedFeatureIds ?? [])),
      order: index,
    }))
    pages.push({
      ...page,
      name,
      slug,
      title: page.title ?? name,
      description: page.description ?? '',
      parentPageId: page.parentPageId ?? null,
      order: page.order ?? pageIndex,
      linkedFeatureIds: Array.from(new Set(page.linkedFeatureIds ?? [])),
      sectionLayouts,
    })
  })
  const validIds = new Set(pages.map((page) => page.pageId))
  const normalizedPages = pages
    .map((page) => ({
      ...page,
      parentPageId:
        page.parentPageId && page.parentPageId !== page.pageId && validIds.has(page.parentPageId)
          ? page.parentPageId
          : null,
    }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.pageId.localeCompare(b.pageId))
    .map((page, index) => ({ ...page, order: index }))
  const computedPositions = computeWireframePositions(normalizedPages)
  const positions: Record<string, { x: number; y: number }> = {}
  const pagesWithPositions = normalizedPages.map((page) => {
    const position = state.positions[page.pageId] ??
      page.position ??
      computedPositions[page.pageId] ?? { x: 96, y: 96 }
    positions[page.pageId] = { x: position.x, y: position.y }
    return { ...page, position: positions[page.pageId] }
  })
  const selectedPageId = state.canvasState.selectedPageId
  const nextBase = {
    ...state,
    applicability: state.applicability,
    pages: pagesWithPositions,
    positions,
    canvasState: {
      ...state.canvasState,
      selectedPageId: selectedPageId && validIds.has(selectedPageId) ? selectedPageId : null,
    },
    conflicts: [],
    generatorVersion: WIREFRAME_GENERATOR_VERSION,
  }
  const next: ProjectWireframeState = {
    ...nextBase,
    updatedAt: nowIso,
    revision: computeWireframeRevision(nextBase),
  }
  const changed =
    JSON.stringify({ ...state, updatedAt: '' }) !== JSON.stringify({ ...next, updatedAt: '' })
  if (!changed) {
    return { state, changed: false }
  }
  return { state: next, changed: true }
}

function metadataFromLegacySitemap(sitemap: ProjectSitemapState): WireframePageMetadataSource[] {
  return pagesFromLegacySitemapPages(sitemap.pages)
}

function isLegacyWireframe(state: ProjectWireframeState): boolean {
  if (state.generatorVersion < WIREFRAME_GENERATOR_VERSION) return true
  return state.pages.some(
    (page) => !page.name?.trim() || page.sectionLayouts.some((section) => !section.title?.trim()),
  )
}

function pagesFromMetadata(
  metadataPages: readonly WireframePageMetadataSource[],
  sourceContext: WireframeSourceContext,
  sourceRevision: string,
  nowIso: string,
): {
  pages: WireframePage[]
  positions: Record<string, { x: number; y: number }>
} {
  const snapshot = buildWireframeSnapshotFromPages(
    {
      projectId: '',
      sourceRevision,
      applicability: 'applicable',
      notApplicableReason: '',
      pages: metadataPages,
    },
    sourceContext,
  )
  const pages = metadataPages.map((meta) => {
    const source = snapshot.pages.find((page) => page.pageId === meta.pageId)!
    return createWireframePage(snapshot, source, nowIso)
  })
  const positions = computeWireframePositions(pages)
  return {
    pages: pages.map((page) => ({ ...page, position: positions[page.pageId] })),
    positions,
  }
}

function mergeLegacyWireframeWithSitemap(
  existing: ProjectWireframeState,
  project: ProjectRecord,
  sitemap: ProjectSitemapState | null,
  sourceContext: WireframeSourceContext,
  nowIso: string,
): ProjectWireframeState {
  const metadataPages = sitemap ? metadataFromLegacySitemap(sitemap) : []
  const sourceRevision = sitemap?.revision || existing.sourceSitemapRevision || 'wireframe'
  if (metadataPages.length === 0) {
    const normalized = canonicalizeState(
      {
        ...existing,
        sourceSitemapRevision: sourceRevision,
      },
      nowIso,
    )
    return normalized.state
  }

  const snapshot = buildWireframeSnapshotFromPages(
    {
      projectId: project.id,
      sourceRevision,
      applicability: 'applicable',
      notApplicableReason: '',
      pages: metadataPages,
    },
    sourceContext,
  )
  const existingById = new Map(existing.pages.map((page) => [page.pageId, page]))
  const metadataIds = new Set(metadataPages.map((page) => page.pageId))
  const pages: WireframePage[] = metadataPages.map((meta) => {
    const source = snapshot.pages.find((page) => page.pageId === meta.pageId)!
    const prior = existingById.get(meta.pageId)
    if (!prior) {
      return createWireframePage(snapshot, source, nowIso)
    }
    const priorSections = new Map(
      prior.sectionLayouts.map((section) => [section.sectionId, section]),
    )
    const metaSectionIds = new Set(meta.sections.map((section) => section.id))
    const orderedSections = [...meta.sections]
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
      .map((section, index) => {
        const sourceSection = source.sections.find((candidate) => candidate.id === section.id)!
        const priorSection = priorSections.get(section.id)
        if (!priorSection) {
          return generateSectionLayout(snapshot, source, sourceSection, index)
        }
        return {
          ...priorSection,
          title: priorSection.title?.trim() || section.title,
          linkedFeatureIds:
            section.linkedFeatureIds.length > 0
              ? [...section.linkedFeatureIds]
              : [...priorSection.linkedFeatureIds],
          order: index,
        }
      })
    const orphanSections = prior.sectionLayouts
      .filter((section) => !metaSectionIds.has(section.sectionId))
      .sort((a, b) => a.order - b.order || a.sectionId.localeCompare(b.sectionId))
      .map((section, index) => ({
        ...section,
        title: section.title?.trim() || humanizeId(section.sectionId, 'section'),
        linkedFeatureIds: [...section.linkedFeatureIds],
        order: orderedSections.length + index,
      }))
    return {
      ...prior,
      pageId: meta.pageId,
      sourceSitemapRevision: sourceRevision,
      name: meta.name,
      slug: meta.slug,
      title: meta.title,
      description: meta.description,
      parentPageId: meta.parentPageId,
      order: meta.order,
      linkedFeatureIds: [...meta.linkedFeatureIds],
      layout: prior.manuallyEdited ? prior.layout : classifyWireframePageLayout(snapshot, source),
      sectionLayouts: [...orderedSections, ...orphanSections],
      updatedAt: prior.updatedAt || nowIso,
    }
  })

  // Preserve legacy wireframe frames whose pages were previously removed from
  // Sitemap so Sitemap removal never destroys saved work.
  for (const prior of existing.pages) {
    if (!metadataIds.has(prior.pageId)) {
      pages.push({
        ...prior,
        name: prior.name?.trim() || humanizeId(prior.pageId, 'page'),
        sectionLayouts: prior.sectionLayouts.map((section) => ({
          ...section,
          title: section.title?.trim() || humanizeId(section.sectionId, 'section'),
          linkedFeatureIds: [...section.linkedFeatureIds],
        })),
      })
    }
  }
  const computedPositions = computeWireframePositions(pages)
  const positions: Record<string, { x: number; y: number }> = {}
  const pagesWithPositions = pages.map((page, index) => {
    const position = existing.positions[page.pageId] ??
      page.position ??
      computedPositions[page.pageId] ?? { x: 96, y: 96 }
    positions[page.pageId] = { x: position.x, y: position.y }
    return { ...page, order: page.order ?? index, position: positions[page.pageId] }
  })
  const base = {
    ...existing,
    sourceSitemapRevision: sourceRevision,
    applicability: 'applicable' as const,
    notApplicableReason: '',
    pages: pagesWithPositions,
    positions,
    conflicts: [],
    generatorVersion: WIREFRAME_GENERATOR_VERSION,
  }
  return {
    ...base,
    updatedAt: nowIso,
    revision: computeWireframeRevision(base),
  }
}

function notApplicableState(
  projectId: string,
  reason: string,
  sourceRevision: string,
  nowIso: string,
  existing?: ProjectWireframeState | null,
): ProjectWireframeState {
  const base = {
    projectId,
    revision: 'wire_0',
    layoutRevision: existing?.layoutRevision ?? 1,
    sourceSitemapRevision: sourceRevision,
    applicability: 'not-applicable' as const,
    notApplicableReason:
      reason || 'This project has no user-facing pages or screens, so no wireframes apply.',
    pages: [],
    positions: {},
    canvasState: {
      viewport: existing?.canvasState.viewport ?? null,
      selectedPageId: null,
    },
    conflicts: [],
    generatorVersion: WIREFRAME_GENERATOR_VERSION,
  }
  return {
    ...base,
    updatedAt: nowIso,
    revision: computeWireframeRevision(base),
  }
}

function applyCanvasSelection(state: ProjectWireframeState, nowIso: string): ProjectWireframeState {
  const validIds = new Set(state.pages.map((page) => page.pageId))
  const selected = state.canvasState.selectedPageId
  if (!selected || validIds.has(selected)) return state
  return {
    ...state,
    canvasState: { ...state.canvasState, selectedPageId: null },
    updatedAt: nowIso,
  }
}

/**
 * Resolves the canonical Wireframe state for a project, migrating legacy
 * Sitemap-backed records deterministically and idempotently into a
 * Wireframe-owned screen/section structure. Repeated calls on an already
 * canonical state return the same state without requiring persistence.
 */
export function resolveProjectWireframe(
  input: ResolveProjectWireframeInput,
): ProjectWireframeResolution {
  const { project } = input
  if (!project) {
    return { state: null, insufficientReason: null, needsPersistence: false }
  }
  const nowIso = input.nowIso ?? new Date().toISOString()
  const { confirmedDiscovery, featureCanvas, sourceContext } = contextOf(project, input.canvasState)
  const persisted = project.wireframeState ?? null
  const legacySitemap = project.sitemapState ?? null

  if (persisted) {
    const canonical = !isLegacyWireframe(persisted)
    if (canonical) {
      if (persisted.applicability === 'not-applicable' && persisted.pages.length === 0) {
        const normalized = canonicalizeState(persisted, nowIso)
        return {
          state: applyCanvasSelection(normalized.state, nowIso),
          insufficientReason: null,
          needsPersistence: normalized.changed,
        }
      }
      const normalized = canonicalizeState(persisted, nowIso)
      return {
        state: applyCanvasSelection(normalized.state, nowIso),
        insufficientReason: null,
        needsPersistence: normalized.changed,
      }
    }
    if (legacySitemap) {
      const merged = mergeLegacyWireframeWithSitemap(
        persisted,
        project,
        legacySitemap,
        sourceContext,
        nowIso,
      )
      const normalized = canonicalizeState(merged, nowIso)
      return { state: normalized.state, insufficientReason: null, needsPersistence: true }
    }
    const normalized = canonicalizeState(
      { ...persisted, generatorVersion: WIREFRAME_GENERATOR_VERSION },
      nowIso,
    )
    return { state: normalized.state, insufficientReason: null, needsPersistence: true }
  }

  if (legacySitemap) {
    if (legacySitemap.applicability === 'not-applicable' && legacySitemap.pages.length === 0) {
      return {
        state: notApplicableState(
          project.id,
          legacySitemap.notApplicableReason,
          legacySitemap.revision,
          nowIso,
        ),
        insufficientReason: null,
        needsPersistence: true,
      }
    }
    if (legacySitemap.pages.length > 0) {
      const metadataPages = metadataFromLegacySitemap(legacySitemap)
      const built = pagesFromMetadata(metadataPages, sourceContext, legacySitemap.revision, nowIso)
      const base = {
        projectId: project.id,
        layoutRevision: 1,
        sourceSitemapRevision: legacySitemap.revision,
        applicability: 'applicable' as const,
        notApplicableReason: '',
        pages: built.pages,
        positions: built.positions,
        canvasState: { viewport: null, selectedPageId: null },
        conflicts: [],
        generatorVersion: WIREFRAME_GENERATOR_VERSION,
      }
      return {
        state: {
          ...base,
          updatedAt: nowIso,
          revision: computeWireframeRevision(base),
        },
        insufficientReason: null,
        needsPersistence: true,
      }
    }
  }

  if (!confirmedDiscovery || !featureCanvas) {
    if (legacySitemap) {
      return {
        state: notApplicableState(
          project.id,
          legacySitemap.notApplicableReason,
          legacySitemap.revision,
          nowIso,
        ),
        insufficientReason: null,
        needsPersistence: true,
      }
    }
    return {
      state: null,
      insufficientReason: 'Confirm the project Scope before wireframes can be derived.',
      needsPersistence: false,
    }
  }

  const derived = deriveScreensFromScope({
    projectId: project.id,
    confirmedDiscovery,
    featureCanvas,
  })
  const sourceRevision = featureCanvas.hierarchyRevision || 'scope'
  if (derived.status === 'not-applicable') {
    return {
      state: notApplicableState(project.id, derived.reason, sourceRevision, nowIso),
      insufficientReason: null,
      needsPersistence: true,
    }
  }
  if (derived.status === 'insufficient') {
    return { state: null, insufficientReason: derived.reason, needsPersistence: false }
  }
  const built = pagesFromMetadata(derived.pages, sourceContext, sourceRevision, nowIso)
  const base = {
    projectId: project.id,
    layoutRevision: 1,
    sourceSitemapRevision: sourceRevision,
    applicability: 'applicable' as const,
    notApplicableReason: '',
    pages: built.pages,
    positions: built.positions,
    canvasState: { viewport: null, selectedPageId: null },
    conflicts: [],
    generatorVersion: WIREFRAME_GENERATOR_VERSION,
  }
  return {
    state: {
      ...base,
      updatedAt: nowIso,
      revision: computeWireframeRevision(base),
    },
    insufficientReason: null,
    needsPersistence: true,
  }
}
