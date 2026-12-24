import { z } from 'zod'
import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { computeWireframePositions } from './wireframe-composer'
import { computeWireframeRevision } from './wireframe-revision'
import { createWireframeId, normalizeWireframeSlug } from './wireframe-source'
import {
  WIREFRAME_GENERATOR_VERSION,
  WireframeLayoutTypeSchema,
  WireframeSectionContentSchema,
  type ProjectWireframeState,
  type WireframePage,
  type WireframeSectionLayout,
} from './wireframe-schema'

export const WireframeSectionModelSchema = z.object({
  ref: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(120),
  layoutType: WireframeLayoutTypeSchema,
  description: z.string().trim().max(320).optional(),
  featureRefs: z.array(z.string().trim().min(1)).min(1).max(20),
})
export type WireframeSectionModel = z.infer<typeof WireframeSectionModelSchema>

export const WireframeScreenModelSchema = z.object({
  ref: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).optional(),
  layout: WireframeLayoutTypeSchema,
  parentRef: z.string().trim().min(1).max(80).optional(),
  featureRefs: z.array(z.string().trim().min(1)).min(1).max(20),
  sections: z.array(WireframeSectionModelSchema).min(1).max(8),
})
export type WireframeScreenModel = z.infer<typeof WireframeScreenModelSchema>

export const WireframeStructureModelSchema = z.object({
  applicability: z.enum(['applicable', 'not-applicable']),
  notApplicableReason: z.string().trim().max(400).optional(),
  screens: z.array(WireframeScreenModelSchema).max(24),
})
export type WireframeStructureModel = z.infer<typeof WireframeStructureModelSchema>

export interface BuildWireframeStateInput {
  projectId: string
  sourceRevision: string
  model: WireframeStructureModel
  featureCanvas: ProjectFeatureCanvasState
  nowIso?: string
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

function isFeatureNode(node: FeatureHierarchyNode | undefined): boolean {
  return Boolean(node && (node.kind === 'feature' || node.kind === 'subfeature'))
}

/**
 * Validates an AI-generated screen model against the confirmed feature
 * hierarchy and builds the canonical Wireframe state. Rendering, layout and
 * identity remain deterministic; only screen/section structure comes from the
 * model.
 */
export function buildWireframeStateFromModel(
  input: BuildWireframeStateInput,
): { ok: true; state: ProjectWireframeState } | { ok: false; errors: string[] } {
  const nowIso = input.nowIso ?? new Date().toISOString()
  const { model, featureCanvas, projectId, sourceRevision } = input
  const nodeById = new Map(featureCanvas.nodes.map((node) => [node.id, node]))
  const errors: string[] = []

  if (model.applicability === 'not-applicable') {
    if (model.screens.length > 0) {
      errors.push('A not-applicable wireframe cannot contain screens.')
    }
    if (!model.notApplicableReason?.trim()) {
      errors.push('A not-applicable wireframe needs a reason.')
    }
    if (errors.length > 0) return { ok: false, errors }
    const base = {
      projectId,
      layoutRevision: 1,
      sourceRevision,
      applicability: 'not-applicable' as const,
      notApplicableReason: model.notApplicableReason!.trim(),
      pages: [],
      positions: {},
      canvasState: { viewport: null, selectedPageId: null },
      conflicts: [],
      generatorVersion: WIREFRAME_GENERATOR_VERSION,
    }
    return {
      ok: true,
      state: {
        ...base,
        updatedAt: nowIso,
        revision: computeWireframeRevision(base),
      },
    }
  }

  if (model.screens.length === 0) {
    errors.push('An applicable wireframe needs at least one screen.')
  }
  const screenRefs = new Set<string>()
  for (const screen of model.screens) {
    if (screenRefs.has(screen.ref)) {
      errors.push(`Duplicate screen reference "${screen.ref}".`)
    }
    screenRefs.add(screen.ref)
  }
  const parentByRef = new Map(model.screens.map((screen) => [screen.ref, screen.parentRef ?? null]))
  for (const screen of model.screens) {
    if (screen.parentRef) {
      if (!screenRefs.has(screen.parentRef)) {
        errors.push(`Screen "${screen.name}" references unknown parent "${screen.parentRef}".`)
      }
      if (screen.parentRef === screen.ref) {
        errors.push(`Screen "${screen.name}" cannot be its own parent.`)
      }
    }
    const seenSectionRefs = new Set<string>()
    for (const section of screen.sections) {
      if (seenSectionRefs.has(section.ref)) {
        errors.push(`Screen "${screen.name}" has duplicate section reference "${section.ref}".`)
      }
      seenSectionRefs.add(section.ref)
      for (const ref of section.featureRefs) {
        if (!isFeatureNode(nodeById.get(ref))) {
          errors.push(`Section "${section.title}" references unknown feature "${ref}".`)
        }
      }
    }
    for (const ref of screen.featureRefs) {
      if (!isFeatureNode(nodeById.get(ref))) {
        errors.push(`Screen "${screen.name}" references unknown feature "${ref}".`)
      }
    }
  }
  // Detect parent cycles.
  for (const screen of model.screens) {
    const visited = new Set<string>([screen.ref])
    let cursor = parentByRef.get(screen.ref) ?? null
    while (cursor) {
      if (visited.has(cursor)) {
        errors.push(`Screen "${screen.name}" has a cyclic parent reference.`)
        break
      }
      visited.add(cursor)
      cursor = parentByRef.get(cursor) ?? null
    }
  }
  if (errors.length > 0) return { ok: false, errors }

  const usedPageIds = new Set<string>()
  const usedSectionIds = new Set<string>()
  const usedSlugs = new Set<string>()
  const pageIdByRef = new Map<string, string>()
  for (const screen of model.screens) {
    const pageId = createWireframeId('page', screen.ref, Array.from(usedPageIds))
    usedPageIds.add(pageId)
    pageIdByRef.set(screen.ref, pageId)
  }

  const pages: WireframePage[] = model.screens.map((screen, screenIndex) => {
    const pageId = pageIdByRef.get(screen.ref)!
    const name = screen.name.trim()
    const slug = uniqueSlug(normalizeWireframeSlug(name), usedSlugs)
    const sectionLayouts: WireframeSectionLayout[] = screen.sections.map((section, index) => {
      const sectionId = createWireframeId(
        'section',
        `${screen.ref}-${section.ref}`,
        Array.from(usedSectionIds),
      )
      usedSectionIds.add(sectionId)
      return {
        sectionId,
        title: section.title.trim(),
        linkedFeatureIds: Array.from(new Set(section.featureRefs)),
        layoutType: section.layoutType,
        content: WireframeSectionContentSchema.parse({
          description: section.description?.trim() ?? '',
          placeholder: {},
        }),
        order: index,
        manuallyEdited: false,
      }
    })
    return {
      pageId,
      sourceRevision,
      name,
      slug,
      title: name,
      description: screen.description?.trim() ?? '',
      parentPageId: screen.parentRef ? (pageIdByRef.get(screen.parentRef) ?? null) : null,
      order: screenIndex,
      linkedFeatureIds: Array.from(new Set(screen.featureRefs)),
      layout: screen.layout,
      sectionLayouts,
      manuallyEdited: false,
      device: 'desktop',
      updatedAt: nowIso,
    }
  })
  const positions = computeWireframePositions(pages)
  const pagesWithPositions = pages.map((page) => ({
    ...page,
    position: positions[page.pageId],
  }))
  const base = {
    projectId,
    layoutRevision: 1,
    sourceRevision,
    applicability: 'applicable' as const,
    notApplicableReason: '',
    pages: pagesWithPositions,
    positions,
    canvasState: { viewport: null, selectedPageId: null },
    conflicts: [],
    generatorVersion: WIREFRAME_GENERATOR_VERSION,
  }
  return {
    ok: true,
    state: {
      ...base,
      updatedAt: nowIso,
      revision: computeWireframeRevision(base),
    },
  }
}
