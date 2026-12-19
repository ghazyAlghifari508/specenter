import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { classifyProjectContext } from '@/features/tech-stack/content/recommendation-fixtures'
import {
  createWireframeId,
  normalizeWireframeSlug,
  type WireframePageMetadataSource,
} from './wireframe-source'

export interface ScopeScreenDerivationInput {
  projectId: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  featureCanvas: ProjectFeatureCanvasState
  sourceRevision?: string
}

export type ScopeScreenDerivationResult =
  | { status: 'not-applicable'; reason: string }
  | { status: 'insufficient'; reason: string }
  | {
      status: 'ready'
      applicability: 'applicable'
      pages: WireframePageMetadataSource[]
    }

function byOrder(a: FeatureHierarchyNode, b: FeatureHierarchyNode): number {
  return a.order - b.order || a.id.localeCompare(b.id)
}

function nextAvailableSlug(pages: readonly { slug: string }[], desired: string): string {
  const taken = new Set(pages.map((page) => page.slug))
  if (!taken.has(desired)) return desired
  let counter = 2
  while (taken.has(`${desired}-${counter}`)) {
    counter += 1
  }
  return `${desired}-${counter}`
}

function createFeatureSections(
  feature: FeatureHierarchyNode,
  nodes: readonly FeatureHierarchyNode[],
  usedIds: Set<string>,
  startOrder = 0,
): { id: string; title: string; order: number; linkedFeatureIds: string[] }[] {
  const subfeatures = nodes
    .filter((node) => node.kind === 'subfeature' && node.parentId === feature.id)
    .sort(byOrder)
  if (subfeatures.length > 0) {
    return subfeatures.map((subfeature, index) => {
      const id = createWireframeId('section', subfeature.id, Array.from(usedIds))
      usedIds.add(id)
      return {
        id,
        title: subfeature.title.trim() || feature.title.trim(),
        linkedFeatureIds: [subfeature.id],
        order: startOrder + index,
      }
    })
  }
  const id = createWireframeId('section', feature.id, Array.from(usedIds))
  usedIds.add(id)
  return [
    {
      id,
      title: feature.title.trim() || 'Feature',
      linkedFeatureIds: [feature.id],
      order: startOrder,
    },
  ]
}

function featurePageName(
  module: FeatureHierarchyNode,
  moduleFeatures: readonly FeatureHierarchyNode[],
  feature: FeatureHierarchyNode,
): string {
  if (moduleFeatures.length === 1) {
    return module.title.trim() || feature.title.trim() || 'Page'
  }
  return feature.title.trim() || module.title.trim() || 'Page'
}

function featurePageDescription(
  module: FeatureHierarchyNode,
  moduleFeatures: readonly FeatureHierarchyNode[],
  feature: FeatureHierarchyNode,
): string {
  const featureDescription = feature.description.trim()
  if (featureDescription.length > 0 && !/^capability details$/i.test(featureDescription)) {
    return featureDescription
  }
  const moduleDescription = module.description.trim()
  if (moduleDescription.length > 0) {
    return moduleDescription
  }
  if (moduleFeatures.length === 1) {
    return `Confirmed workflow: ${feature.title.trim()}.`
  }
  return `Confirmed workflow: ${feature.title.trim()} (${module.title.trim()}).`
}

function isEntryPage(draft: {
  moduleTitle: string
  feature: FeatureHierarchyNode
  page: WireframePageMetadataSource
}) {
  const text = `${draft.moduleTitle} ${draft.feature.title} ${draft.page.name}`.toLowerCase()
  return /\b(?:home|dashboard|landing|overview|main workspace)\b/.test(text)
}

function isUiProject(confirmed: ConfirmedDiscoveryContext): boolean {
  const { platform } = classifyProjectContext(confirmed)
  return !(
    platform === 'backend-api' ||
    /\b(?:backend[- ]only|backend api|rest(?:ful)? api service|api service|headless service|microservice)\b/i.test(
      confirmed.ideaText,
    )
  )
}

/**
 * Deterministic scope-to-screen mapping. Each confirmed Scope capability
 * becomes a connected screen; its confirmed behaviors (or the capability
 * itself when it has none) become the screen's sections. No sample screens or
 * fixed screen counts are invented, and non-UI projects are explicitly
 * not-applicable.
 */
export function deriveScreensFromScope(
  input: ScopeScreenDerivationInput,
): ScopeScreenDerivationResult {
  const { confirmedDiscovery, featureCanvas } = input
  if (!isUiProject(confirmedDiscovery)) {
    return {
      status: 'not-applicable',
      reason: 'This project is an API-only service, so it has no user-facing pages or screens.',
    }
  }

  const nodes = featureCanvas.nodes
  const modules = nodes.filter((node) => node.kind === 'module').sort(byOrder)
  const features = nodes.filter((node) => node.kind === 'feature').sort(byOrder)
  const moduleIds = new Set(modules.map((module) => module.id))
  const usedIds = new Set<string>()
  const usedSectionIds = new Set<string>()
  const drafts: {
    moduleTitle: string
    feature: FeatureHierarchyNode
    page: WireframePageMetadataSource
  }[] = []

  const addDraft = (
    module: FeatureHierarchyNode,
    moduleFeatures: readonly FeatureHierarchyNode[],
    feature: FeatureHierarchyNode,
  ) => {
    const name = featurePageName(module, moduleFeatures, feature)
    const pageId = createWireframeId('page', feature.id, Array.from(usedIds))
    usedIds.add(pageId)
    const slug = nextAvailableSlug(
      drafts.map((draft) => draft.page),
      normalizeWireframeSlug(name),
    )
    const page: WireframePageMetadataSource = {
      pageId,
      parentPageId: null,
      name,
      slug,
      title: name,
      description: featurePageDescription(module, moduleFeatures, feature),
      order: 0,
      linkedFeatureIds: [feature.id],
      sections: createFeatureSections(feature, nodes, usedSectionIds),
    }
    drafts.push({ moduleTitle: module.title, feature, page })
  }

  for (const module of modules) {
    const moduleFeatures = features.filter((feature) => feature.parentId === module.id)
    for (const feature of moduleFeatures) {
      addDraft(module, moduleFeatures, feature)
    }
  }
  for (const feature of features) {
    if (!feature.parentId || !moduleIds.has(feature.parentId)) {
      addDraft(feature, [feature], feature)
    }
  }

  if (drafts.length === 0) {
    return {
      status: 'insufficient',
      reason:
        'Confirmed Scope does not yet contain enough product capabilities to derive screens. Complete or regenerate the Scope first.',
    }
  }

  const rootIndex = Math.max(
    0,
    drafts.findIndex((draft) => isEntryPage(draft)),
  )
  const rootDraft = drafts[rootIndex]
  if (!rootDraft) {
    return { status: 'insufficient', reason: 'Confirmed Scope could not be mapped to a screen.' }
  }
  const pages: WireframePageMetadataSource[] = [
    { ...rootDraft.page, parentPageId: null, order: 0 },
    ...drafts
      .filter((draft) => draft !== rootDraft)
      .map((draft, index) => ({
        ...draft.page,
        parentPageId: rootDraft.page.pageId,
        order: index + 1,
      })),
  ]

  return { status: 'ready', applicability: 'applicable', pages }
}

/** Legacy Sitemap-shaped pages converted into wireframe-owned screen metadata. */
export function pagesFromLegacySitemapPages(
  pages: readonly {
    id: string
    parentPageId: string | null
    name: string
    slug: string
    title: string
    description: string
    order: number
    linkedFeatureIds: readonly string[]
    sections: readonly {
      id: string
      title: string
      order: number
      linkedFeatureIds: readonly string[]
    }[]
  }[],
): WireframePageMetadataSource[] {
  return [...pages]
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((page) => ({
      pageId: page.id,
      parentPageId: page.parentPageId,
      name: page.name,
      slug: page.slug,
      title: page.title,
      description: page.description,
      order: page.order,
      linkedFeatureIds: [...page.linkedFeatureIds],
      sections: [...page.sections]
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
        .map((section) => ({
          id: section.id,
          title: section.title,
          order: section.order,
          linkedFeatureIds: [...section.linkedFeatureIds],
        })),
    }))
}
