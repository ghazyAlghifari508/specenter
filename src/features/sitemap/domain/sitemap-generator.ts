import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { classifyProjectContext } from '@/features/tech-stack/content/recommendation-fixtures'
import {
  createSitemapId,
  normalizeSitemapSlug,
  type ProjectSitemapState,
  type SitemapPage,
  type SitemapSection,
} from './sitemap-schema'
import { computeSitemapRevision } from './sitemap-commands'
import { computeSitemapLayoutPositions } from '../layout/sitemap-layout'

export const SITEMAP_GENERATOR_VERSION = 2

export interface SitemapGenerationInput {
  projectId: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  featureCanvas: ProjectFeatureCanvasState
  /** Existing sitemap state, when present (used only by explicit reconciliation). */
  existing?: ProjectSitemapState | null
}

export type SitemapGenerationResult =
  | { status: 'not-applicable'; reason: string }
  | { status: 'insufficient'; reason: string }
  | { status: 'ready'; state: ProjectSitemapState }

interface PageDraft {
  moduleTitle: string
  feature: FeatureHierarchyNode
  page: SitemapPage
}

function byOrder(a: FeatureHierarchyNode, b: FeatureHierarchyNode): number {
  return a.order - b.order || a.id.localeCompare(b.id)
}

function nextAvailableId(prefix: 'page' | 'section', seed: string, usedIds: Set<string>): string {
  let candidate = createSitemapId(prefix, seed, Array.from(usedIds))
  if (usedIds.has(candidate)) {
    let counter = 2
    while (usedIds.has(`${candidate}-${counter}`)) {
      counter += 1
    }
    candidate = `${candidate}-${counter}`
  }
  usedIds.add(candidate)
  return candidate
}

function nextAvailableSlug(pages: readonly SitemapPage[], desired: string): string {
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
 * Turns the confirmed leaf behaviours of one Scope feature into the sections
 * of the screen/page that supports it. A feature with no subfeatures remains
 * represented by its own confirmed capability instead of inventing detail.
 */
export function createFeatureSections(
  feature: FeatureHierarchyNode,
  nodes: readonly FeatureHierarchyNode[],
  usedIds: Set<string>,
  startOrder = 0,
): SitemapSection[] {
  const subfeatures = nodes
    .filter((node) => node.kind === 'subfeature' && node.parentId === feature.id)
    .sort(byOrder)
  if (subfeatures.length > 0) {
    return subfeatures.map((subfeature, index) => ({
      id: nextAvailableId('section', subfeature.id, usedIds),
      title: subfeature.title.trim() || feature.title.trim(),
      linkedFeatureIds: [subfeature.id],
      order: startOrder + index,
    }))
  }
  return [
    {
      id: nextAvailableId('section', feature.id, usedIds),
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

function buildPageDrafts(nodes: readonly FeatureHierarchyNode[]): PageDraft[] {
  const modules = nodes.filter((node) => node.kind === 'module').sort(byOrder)
  const features = nodes.filter((node) => node.kind === 'feature').sort(byOrder)
  const moduleIds = new Set(modules.map((module) => module.id))
  const usedIds = new Set<string>()
  const pages: SitemapPage[] = []
  const drafts: PageDraft[] = []

  const addDraft = (
    module: FeatureHierarchyNode,
    moduleFeatures: readonly FeatureHierarchyNode[],
    feature: FeatureHierarchyNode,
  ) => {
    const name = featurePageName(module, moduleFeatures, feature)
    const page: SitemapPage = {
      id: nextAvailableId('page', feature.id, usedIds),
      parentPageId: null,
      name,
      slug: nextAvailableSlug(pages, normalizeSitemapSlug(name)),
      title: name,
      description: featurePageDescription(module, moduleFeatures, feature),
      sections: createFeatureSections(feature, nodes, usedIds),
      linkedFeatureIds: [feature.id],
      order: 0,
    }
    pages.push(page)
    drafts.push({
      moduleTitle: module.title,
      feature,
      page,
    })
  }

  for (const module of modules) {
    const moduleFeatures = features.filter((feature) => feature.parentId === module.id)
    for (const feature of moduleFeatures) {
      addDraft(module, moduleFeatures, feature)
    }
  }

  // Legacy or hand-edited hierarchies may keep features outside a module;
  // they still represent confirmed workflows and must not disappear.
  for (const feature of features) {
    if (!feature.parentId || !moduleIds.has(feature.parentId)) {
      addDraft(feature, [feature], feature)
    }
  }

  return drafts
}

function isEntryPage(draft: PageDraft): boolean {
  const text = `${draft.moduleTitle} ${draft.feature.title} ${draft.page.name}`.toLowerCase()
  return /\b(?:home|dashboard|landing|overview|main workspace)\b/.test(text)
}

/**
 * Builds one connected page tree from confirmed workflow pages. The confirmed
 * entry workflow (Home/Dashboard/etc.) becomes the root when one exists;
 * otherwise the first confirmed workflow becomes the root. Every remaining
 * workflow stays a direct peer, so no unsupported navigation relationship is
 * invented between feature pages.
 */
function buildWorkflowPages(nodes: readonly FeatureHierarchyNode[]): SitemapPage[] {
  const drafts = buildPageDrafts(nodes)
  if (drafts.length === 0) {
    return []
  }
  const rootIndex = Math.max(
    0,
    drafts.findIndex((draft) => isEntryPage(draft)),
  )
  const rootDraft = drafts[rootIndex]
  if (!rootDraft) {
    return []
  }
  const rootPage: SitemapPage = { ...rootDraft.page, parentPageId: null, order: 0 }
  const pages: SitemapPage[] = [rootPage]
  for (const draft of drafts) {
    if (draft === rootDraft) {
      continue
    }
    pages.push({
      ...draft.page,
      parentPageId: rootPage.id,
      order: pages.length,
    })
  }
  return pages
}

/**
 * Earlier R3 builds used fixed Home/Dashboard template roots. Those persisted
 * auto-generated states are safely re-derived from current Scope on load;
 * manual/custom states without a version marker are left untouched.
 */
export function isLegacyGeneratedSitemap(state: ProjectSitemapState): boolean {
  if (state.generatorVersion === SITEMAP_GENERATOR_VERSION) {
    return false
  }
  const root = state.pages.find((page) => page.parentPageId === null)
  return Boolean(root && (root.id === 'page_home' || root.id === 'page_dashboard'))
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
 * Deterministic scope-to-page mapping. Each confirmed Scope workflow becomes a
 * connected page node; its confirmed subfeatures (or the feature itself when
 * it has none) become the page's sections. No sample pages or fixed page counts
 * are added, and non-UI or insufficient projects return an explicit state.
 */
export function buildNotApplicableSitemapState(input: {
  projectId: string
  reason: string
  sourceHierarchyRevision: string
  existing?: ProjectSitemapState | null
}): ProjectSitemapState {
  const emptyPages: SitemapPage[] = []
  return {
    projectId: input.projectId,
    revision: computeSitemapRevision(emptyPages),
    sourceHierarchyRevision: input.sourceHierarchyRevision,
    applicability: 'not-applicable',
    notApplicableReason: input.reason,
    pages: [],
    positions: {},
    hasInitialLayout: true,
    viewport: input.existing?.viewport ?? null,
    generatorVersion: SITEMAP_GENERATOR_VERSION,
    updatedAt: new Date().toISOString(),
  }
}

export function generateSitemapFromScope(input: SitemapGenerationInput): SitemapGenerationResult {
  const { confirmedDiscovery, featureCanvas } = input
  if (!isUiProject(confirmedDiscovery)) {
    return {
      status: 'not-applicable',
      reason: 'This project is an API-only service, so it has no user-facing pages or screens.',
    }
  }
  const pages = buildWorkflowPages(featureCanvas.nodes)
  if (pages.length === 0) {
    return {
      status: 'insufficient',
      reason:
        'Confirmed Scope does not yet contain enough product capabilities to derive pages. Complete or regenerate the Scope first.',
    }
  }
  return {
    status: 'ready',
    state: {
      projectId: input.projectId,
      revision: computeSitemapRevision(pages),
      sourceHierarchyRevision: featureCanvas.hierarchyRevision,
      applicability: 'applicable',
      notApplicableReason: '',
      pages,
      positions: computeSitemapLayoutPositions(pages),
      hasInitialLayout: true,
      viewport: input.existing?.viewport ?? null,
      generatorVersion: SITEMAP_GENERATOR_VERSION,
      updatedAt: new Date().toISOString(),
    },
  }
}
