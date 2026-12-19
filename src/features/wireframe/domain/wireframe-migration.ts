import type { ProjectRecord } from '@/schemas/project'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'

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
import { computeWireframePositions, createWireframePage } from './wireframe-composer'
import { deriveScreensFromScope } from './wireframe-screens'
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
    sourceRevision,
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
 * Resolves the canonical Wireframe state for a project, deriving screens from
 * the project's Scope (Feature Canvas) when no wireframe state exists yet.
 * Repeated calls on an already canonical state return the same state without
 * requiring persistence.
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

  if (persisted) {
    if (persisted.generatorVersion >= WIREFRAME_GENERATOR_VERSION) {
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
    // Legacy wireframe with old generator version — upgrade
    const normalized = canonicalizeState(
      { ...persisted, generatorVersion: WIREFRAME_GENERATOR_VERSION },
      nowIso,
    )
    return { state: normalized.state, insufficientReason: null, needsPersistence: true }
  }

  if (!confirmedDiscovery || !featureCanvas) {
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
    sourceRevision,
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
