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

interface PageTemplate {
  key: string
  name: string
  slug: string
  description: string
  parentKey: string | null
  sectionTitles: readonly string[]
  matchFeatures: (node: FeatureHierarchyNode) => boolean
}

const TICKET_DETAIL_PATTERN =
  /\b(?:ticket details?|ticket detail|conversation|internal notes?|ticket information|status history|replies?|priority|status(?:es)?)\b/
const TICKET_QUEUE_PATTERN =
  /\b(?:tickets?|ticket queue|ticket inbox|triage|support inbox|help ?desk)\b/

function hasTitle(node: FeatureHierarchyNode, pattern: RegExp): boolean {
  return pattern.test(node.title.toLowerCase())
}

const SUPPORT_PAGES: readonly PageTemplate[] = [
  {
    key: 'dashboard',
    name: 'Dashboard',
    slug: '/dashboard',
    description: 'Support overview with ticket totals and the work that needs attention.',
    parentKey: null,
    sectionTitles: ['Ticket overview', 'My open tickets', 'Workload summary'],
    matchFeatures: (node) => hasTitle(node, /\b(?:dashboard|overview|assignment|workload)\b/),
  },
  {
    key: 'ticket-inbox',
    name: 'Ticket Inbox',
    slug: '/tickets',
    description: 'Browse and manage support tickets across the team.',
    parentKey: 'dashboard',
    sectionTitles: ['Ticket list', 'Filters', 'Bulk actions', 'Create ticket'],
    matchFeatures: (node) =>
      TICKET_QUEUE_PATTERN.test(node.title.toLowerCase()) &&
      !/\b(?:create|new)\b/.test(node.title.toLowerCase()),
  },
  {
    key: 'ticket-detail',
    name: 'Ticket Detail',
    slug: '/tickets/:id',
    description: 'Review a single ticket, its conversation, and its handling state.',
    parentKey: 'ticket-inbox',
    sectionTitles: [
      'Ticket information',
      'Conversation',
      'Internal notes',
      'Assignment',
      'Status history',
    ],
    matchFeatures: (node) => TICKET_DETAIL_PATTERN.test(`${node.title} ${node.description}`),
  },
  {
    key: 'reports',
    name: 'Reports',
    slug: '/reports',
    description: 'Track ticket volume, resolution time, and team workload.',
    parentKey: 'dashboard',
    sectionTitles: ['Ticket volume', 'Resolution time', 'Workload overview'],
    matchFeatures: (node) => hasTitle(node, /\b(?:report\w*|analytic\w*|metric\w*)\b/),
  },
  {
    key: 'settings',
    name: 'Settings',
    slug: '/settings',
    description: 'Administer team members, categories, and permissions.',
    parentKey: 'dashboard',
    sectionTitles: ['Team members', 'Categories', 'Permissions'],
    matchFeatures: (node) =>
      hasTitle(node, /\b(?:admin\w*|settings?|team members?|permissions?|roles?)\b/),
  },
]

function suggestSectionFeatureIds(
  templateKey: string,
  sectionTitle: string,
  features: readonly FeatureHierarchyNode[],
): string[] {
  const title = sectionTitle.toLowerCase()
  const matches = features.filter((feature) => {
    const text = `${feature.title} ${feature.description}`.toLowerCase()
    if (templateKey === 'dashboard') {
      if (title.includes('workload')) {
        return /\b(?:assign\w*|workload|team)\b/.test(text)
      }
      if (title.includes('open tickets')) {
        return /\b(?:assign\w*|status)\b/.test(text)
      }
      return /\b(?:ticket|assignment|priority)\b/.test(text)
    }
    if (templateKey === 'ticket-inbox') {
      return /\b(?:tickets?|queue|filter|create|new)\b/.test(text)
    }
    if (templateKey === 'ticket-detail') {
      if (title.includes('internal notes')) {
        return /\bnotes?\b/.test(text)
      }
      if (title.includes('assignment')) {
        return /\bassign\w*\b/.test(text)
      }
      if (title.includes('status history')) {
        return /\b(?:status|priorit\w*)\b/.test(text)
      }
      return /\b(?:tickets?|conversation|details?)\b/.test(text)
    }
    if (templateKey === 'reports') {
      return /\b(?:report\w*|analytic\w*|metric\w*|volume|resolution|workload)\b/.test(text)
    }
    if (templateKey === 'settings') {
      return /\b(?:admin\w*|team members?|permissions?|roles?|categor\w*|settings?)\b/.test(text)
    }
    return false
  })
  return matches.slice(0, 2).map((feature) => feature.id)
}

function buildSupportPages(
  nodes: readonly FeatureHierarchyNode[],
  locked?: readonly SitemapPage[],
): SitemapPage[] {
  const features = nodes.filter((node) => node.kind === 'feature')
  const allIds = new Set<string>(
    locked?.flatMap((page) => [page.id, ...page.sections.map((s) => s.id)]),
  )
  for (const feature of features) {
    allIds.add(feature.id)
  }
  const idByKey = new Map<string, string>()
  for (const template of SUPPORT_PAGES) {
    const existing = locked?.find(
      (page) => page.slug === template.slug || page.name === template.name,
    )
    if (existing) {
      idByKey.set(template.key, existing.id)
    }
  }
  const pages: SitemapPage[] = []
  for (const template of SUPPORT_PAGES) {
    const matched = features
      .filter((feature) => template.matchFeatures(feature))
      .map((feature) => feature.id)
    const existing = locked?.find(
      (page) => page.slug === template.slug || page.name === template.name,
    )
    if (
      !existing &&
      matched.length === 0 &&
      !(template.key === 'dashboard' && features.length > 0)
    ) {
      continue
    }
    const pageId =
      existing?.id ??
      idByKey.get(template.key) ??
      createSitemapId('page', template.key, Array.from(allIds))
    allIds.add(pageId)
    idByKey.set(template.key, pageId)
    const parentPageId = template.parentKey
      ? (idByKey.get(template.parentKey) ?? idByKey.get('dashboard') ?? null)
      : null
    const siblingOrder = pages.filter((page) => page.parentPageId === parentPageId).length
    const generatedSections: SitemapSection[] = template.sectionTitles.map((title, index) => {
      const existingSection = existing?.sections.find(
        (section) => section.title.toLowerCase() === title.toLowerCase(),
      )
      const sectionId =
        existingSection?.id ??
        createSitemapId('section', `${template.key}-${title}`, Array.from(allIds))
      allIds.add(sectionId)
      return {
        id: sectionId,
        title: existingSection?.title ?? title,
        order: existingSection?.order ?? index,
        linkedFeatureIds:
          existingSection?.linkedFeatureIds ??
          suggestSectionFeatureIds(template.key, title, features),
      }
    })
    const sections = existing?.sections
      ? mergeExistingSections(existing.sections, generatedSections)
      : generatedSections
    pages.push({
      id: pageId,
      parentPageId,
      name: existing?.name ?? template.name,
      slug: existing?.slug ?? template.slug,
      title: existing ? existing.title : template.name,
      description: existing?.description ?? template.description,
      sections,
      linkedFeatureIds:
        existing?.linkedFeatureIds ??
        (matched.length > 0
          ? matched
          : template.key === 'dashboard'
            ? features.slice(0, 3).map((feature) => feature.id)
            : []),
      order: existing?.order ?? siblingOrder,
    })
  }
  return pages
}

function mergeExistingSections(
  existingSections: readonly SitemapSection[],
  generatedSections: readonly SitemapSection[],
): SitemapSection[] {
  const merged = existingSections.map((section) => {
    const fresh = generatedSections.find(
      (candidate) => candidate.id === section.id || candidate.title === section.title,
    )
    if (!fresh) {
      return section
    }
    return {
      ...section,
      linkedFeatureIds:
        section.linkedFeatureIds.length > 0 ? section.linkedFeatureIds : fresh.linkedFeatureIds,
    }
  })
  const seen = new Set(merged.map((section) => section.id))
  const seenTitles = new Set(merged.map((section) => section.title.toLowerCase()))
  for (const fresh of generatedSections) {
    if (!seen.has(fresh.id) && !seenTitles.has(fresh.title.toLowerCase())) {
      merged.push(fresh)
    }
  }
  return merged
}

function buildGenericPages(
  nodes: readonly FeatureHierarchyNode[],
  locked?: readonly SitemapPage[],
): SitemapPage[] {
  const modules = nodes
    .filter((node) => node.kind === 'module')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const features = nodes
    .filter((node) => node.kind === 'feature')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const lockedBySlug = new Map((locked ?? []).map((page) => [page.slug, page]))
  const lockedRoot = locked?.find((page) => page.parentPageId === null) ?? null
  const usedIds = new Set<string>(
    locked?.flatMap((page) => [page.id, ...page.sections.map((s) => s.id)]) ?? [],
  )
  const rootId = lockedRoot?.id ?? createSitemapId('page', 'home', Array.from(usedIds))
  usedIds.add(rootId)

  const childPages: SitemapPage[] = modules.map((module, moduleIndex) => {
    const lockedPage = lockedBySlug.get(normalizeSitemapSlug(module.title))
    const pageId =
      lockedPage?.id ?? createSitemapId('page', `module-${module.id}`, Array.from(usedIds))
    usedIds.add(pageId)
    const moduleFeatures = features.filter((feature) => feature.parentId === module.id)
    const freshSections: SitemapSection[] = moduleFeatures.map((feature, index) => {
      const sectionId = `section_${pageId}_${feature.id}`
      const existing = lockedPage?.sections.find(
        (section) =>
          section.id === sectionId || section.title.toLowerCase() === feature.title.toLowerCase(),
      )
      return {
        id: existing?.id ?? sectionId,
        title: existing?.title ?? feature.title,
        order: existing?.order ?? index,
        linkedFeatureIds: existing?.linkedFeatureIds ?? [feature.id],
      }
    })
    return {
      id: pageId,
      parentPageId: rootId,
      name: lockedPage?.name ?? module.title,
      slug: lockedPage?.slug ?? normalizeSitemapSlug(module.title),
      title: lockedPage?.title ?? module.title,
      description:
        lockedPage?.description ??
        `Manage ${module.title.toLowerCase()}: ${moduleFeatures
          .map((feature) => feature.title.toLowerCase())
          .join(', ')}.`,
      sections: lockedPage?.sections
        ? mergeExistingSections(lockedPage.sections, freshSections)
        : freshSections,
      linkedFeatureIds: lockedPage?.linkedFeatureIds ?? moduleFeatures.map((feature) => feature.id),
      order: lockedPage?.order ?? moduleIndex,
    }
  })

  const rootSections: SitemapSection[] = modules.map((module, index) => {
    const sectionId = `section_${rootId}_${module.id}`
    const existing = lockedRoot?.sections.find((section) => section.id === sectionId)
    const moduleFeatureIds = features
      .filter((feature) => feature.parentId === module.id)
      .slice(0, 3)
      .map((feature) => feature.id)
    return {
      id: existing?.id ?? sectionId,
      title: existing?.title ?? module.title,
      order: existing?.order ?? index,
      linkedFeatureIds: existing?.linkedFeatureIds ?? moduleFeatureIds,
    }
  })
  const rootPage: SitemapPage = {
    id: rootId,
    parentPageId: null,
    name: lockedRoot?.name ?? 'Home',
    slug: lockedRoot?.slug ?? '/',
    title: lockedRoot?.title ?? 'Home',
    description:
      lockedRoot?.description ??
      `Landing page that routes users to ${modules.map((module) => module.title.toLowerCase()).join(', ')}.`,
    sections: lockedRoot?.sections
      ? mergeExistingSections(lockedRoot.sections, rootSections)
      : rootSections,
    linkedFeatureIds:
      lockedRoot?.linkedFeatureIds ?? features.slice(0, 4).map((feature) => feature.id),
    order: 0,
  }
  return [rootPage, ...childPages]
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
 * Deterministic scope-to-page mapping. It never invents domain fixtures:
 * pages exist only where confirmed Scope capabilities support them, and
 * non-UI or insufficient projects return an explicit not-applicable or
 * insufficient result instead of fabricated pages.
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
  const modules = featureCanvas.nodes.filter((node) => node.kind === 'module')
  const features = featureCanvas.nodes.filter((node) => node.kind === 'feature')
  if (modules.length === 0 || features.length === 0) {
    return {
      status: 'insufficient',
      reason:
        'Confirmed Scope does not yet contain enough product capabilities to derive pages. Complete or regenerate the Scope first.',
    }
  }
  const { productDomains } = classifyProjectContext(confirmedDiscovery)
  const isSupport = productDomains.includes('support')
  const pages = isSupport
    ? buildSupportPages(featureCanvas.nodes, input.existing?.pages)
    : buildGenericPages(featureCanvas.nodes, input.existing?.pages)
  if (pages.length === 0) {
    return {
      status: 'insufficient',
      reason: 'No page could be derived from the confirmed Scope capabilities.',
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
      updatedAt: new Date().toISOString(),
    },
  }
}
