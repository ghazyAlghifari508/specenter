import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type {
  FeatureHierarchyNode,
  FeatureNodeKind,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { classifyProjectContext } from '@/features/tech-stack/content/recommendation-fixtures'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ProjectWireframeState,
  WireframePage,
  WireframeSectionLayout,
  WireframeViewportState,
} from './wireframe-schema'

export const WIREFRAME_SOURCE_CONTRACT_VERSION = 2 as const

export interface WireframeSectionSource {
  id: string
  title: string
  order: number
  linkedFeatureIds: readonly string[]
}

export type WireframeProjectDomain =
  | 'finance'
  | 'booking'
  | 'marketplace'
  | 'education'
  | 'content'
  | 'internal-tool'
  | 'support'
  | 'generic'

export type WireframeProjectPlatform =
  | 'web'
  | 'mobile'
  | 'desktop'
  | 'backend-api'
  | 'multi-platform'
  | 'unspecified'

export interface WireframeFeatureSummary {
  id: string
  kind: FeatureNodeKind
  title: string
  description: string
}

export interface WireframePageSource {
  pageId: string
  parentPageId: string | null
  name: string
  slug: string
  title: string
  description: string
  order: number
  sections: readonly WireframeSectionSource[]
  linkedFeatureIds: readonly string[]
}

/**
 * Read-only rendering/project context projection derived from the canonical
 * Wireframe frame collection and the confirmed project planning context.
 */
export interface WireframeSourceSnapshot {
  version: typeof WIREFRAME_SOURCE_CONTRACT_VERSION
  projectId: string
  sourceSitemapRevision: string
  sourceHierarchyRevision: string
  applicability: 'applicable' | 'not-applicable'
  notApplicableReason: string
  projectName: string
  ideaText: string
  projectDomains: readonly WireframeProjectDomain[]
  platform: WireframeProjectPlatform
  confirmedRequirements: readonly string[]
  features: readonly WireframeFeatureSummary[]
  pages: readonly WireframePageSource[]
}

export interface WireframeSourceContext {
  confirmedDiscovery?: ConfirmedDiscoveryContext | null
  featureNodes?: readonly FeatureHierarchyNode[]
  sourceHierarchyRevision?: string
}

function createId(prefix: 'page' | 'section', seed: string, taken: Set<string>): string {
  const base =
    seed
      .trim()
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'item'
  let candidate = `${prefix}_${base}`
  let counter = 2
  while (taken.has(candidate)) {
    candidate = `${prefix}_${base}-${counter}`
    counter += 1
  }
  taken.add(candidate)
  return candidate
}

export function createWireframeId(
  prefix: 'page' | 'section',
  seed: string,
  existingIds: readonly string[],
): string {
  return createId(prefix, seed, new Set(existingIds))
}

export function normalizeWireframeSlug(raw: string): string {
  const segments = raw
    .trim()
    .toLowerCase()
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
    .map((segment) =>
      segment.startsWith(':')
        ? `:${segment
            .slice(1)
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-+|-+$/g, '')}`
        : segment.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, ''),
    )
    .filter((segment) => segment.length > 0 && segment !== ':')
  return segments.length === 0 ? '/' : `/${segments.join('/')}`
}

export function buildWireframeSourceSnapshot(
  state: ProjectWireframeState,
  context: WireframeSourceContext = {},
): WireframeSourceSnapshot {
  const confirmed = context.confirmedDiscovery ?? null
  const classification = confirmed ? classifyProjectContext(confirmed) : null
  const orderedPages = [...state.pages].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.pageId.localeCompare(b.pageId),
  )
  return {
    version: WIREFRAME_SOURCE_CONTRACT_VERSION,
    projectId: state.projectId,
    sourceSitemapRevision: state.sourceSitemapRevision,
    sourceHierarchyRevision: context.sourceHierarchyRevision ?? '',
    applicability: state.applicability,
    notApplicableReason: state.notApplicableReason,
    projectName: confirmed?.projectName ?? '',
    ideaText: confirmed?.ideaText ?? '',
    projectDomains: classification?.productDomains ?? ['generic'],
    platform: classification?.platform ?? 'unspecified',
    confirmedRequirements: confirmed
      ? confirmed.items.map((item) => item.displayValue.trim()).filter((value) => value.length > 0)
      : [],
    features: (context.featureNodes ?? []).map((node) => ({
      id: node.id,
      kind: node.kind,
      title: node.title,
      description: node.description,
    })),
    pages: orderedPages.map((page, index) => ({
      pageId: page.pageId,
      parentPageId: page.parentPageId ?? null,
      name: page.name ?? page.pageId,
      slug: page.slug ?? '/',
      title: page.title ?? page.name ?? page.pageId,
      description: page.description ?? '',
      order: page.order ?? index,
      linkedFeatureIds: [...page.linkedFeatureIds],
      sections: [...page.sectionLayouts]
        .sort((a, b) => a.order - b.order || a.sectionId.localeCompare(b.sectionId))
        .map((section) => ({
          id: section.sectionId,
          title: section.title ?? section.sectionId,
          order: section.order,
          linkedFeatureIds: [...section.linkedFeatureIds],
        })),
    })),
  }
}

export interface WireframePageMetadataSource {
  pageId: string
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
}

/** Builds the composition/classification snapshot from screen metadata. */
export function buildWireframeSnapshotFromPages(
  input: {
    projectId: string
    sourceRevision: string
    applicability: 'applicable' | 'not-applicable'
    notApplicableReason: string
    pages: readonly WireframePageMetadataSource[]
    sourceHierarchyRevision?: string
  },
  context: WireframeSourceContext = {},
): WireframeSourceSnapshot {
  const confirmed = context.confirmedDiscovery ?? null
  const classification = confirmed ? classifyProjectContext(confirmed) : null
  const orderedPages = [...input.pages].sort(
    (a, b) => a.order - b.order || a.pageId.localeCompare(b.pageId),
  )
  return {
    version: WIREFRAME_SOURCE_CONTRACT_VERSION,
    projectId: input.projectId,
    sourceSitemapRevision: input.sourceRevision,
    sourceHierarchyRevision: input.sourceHierarchyRevision ?? context.sourceHierarchyRevision ?? '',
    applicability: input.applicability,
    notApplicableReason: input.notApplicableReason,
    projectName: confirmed?.projectName ?? '',
    ideaText: confirmed?.ideaText ?? '',
    projectDomains: classification?.productDomains ?? ['generic'],
    platform: classification?.platform ?? 'unspecified',
    confirmedRequirements: confirmed
      ? confirmed.items.map((item) => item.displayValue.trim()).filter((value) => value.length > 0)
      : [],
    features: (context.featureNodes ?? []).map((node) => ({
      id: node.id,
      kind: node.kind,
      title: node.title,
      description: node.description,
    })),
    pages: orderedPages.map((page, index) => ({
      pageId: page.pageId,
      parentPageId: page.parentPageId,
      name: page.name,
      slug: page.slug,
      title: page.title,
      description: page.description,
      order: page.order ?? index,
      linkedFeatureIds: [...page.linkedFeatureIds],
      sections: [...page.sections]
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
        .map((section) => ({
          id: section.id,
          title: section.title,
          order: section.order,
          linkedFeatureIds: [...section.linkedFeatureIds],
        })),
    })),
  }
}

export function getWireframePageSource(
  snapshot: WireframeSourceSnapshot,
  pageId: string | null | undefined,
): WireframePageSource | null {
  if (!pageId) return null
  return snapshot.pages.find((page) => page.pageId === pageId) ?? null
}

export function resolveWireframePageSelection(
  snapshot: WireframeSourceSnapshot,
  selectedPageId: string | null | undefined,
): string | null {
  if (snapshot.applicability === 'not-applicable') {
    return null
  }
  if (selectedPageId && snapshot.pages.some((page) => page.pageId === selectedPageId)) {
    return selectedPageId
  }
  return snapshot.pages[0]?.pageId ?? null
}

/** Canonical screen structure used by generation and detail panels. */
export interface SavedWireframeScreen {
  pageId: string
  name: string
  description: string
  linkedFeatureIds: readonly string[]
  sections: readonly {
    id: string
    title: string
    description: string
    linkedFeatureIds: readonly string[]
  }[]
}

export function getSavedWireframeScreens(
  project: Pick<ProjectRecord, 'wireframeState' | 'sitemapState'>,
): SavedWireframeScreen[] {
  const wireframe = project.wireframeState
  if (wireframe && wireframe.pages.length > 0) {
    return wireframe.pages
      .map((page): SavedWireframeScreen => ({
        pageId: page.pageId,
        name: page.name ?? page.pageId,
        description: page.description ?? '',
        linkedFeatureIds: [...page.linkedFeatureIds],
        sections: [...page.sectionLayouts]
          .sort((a, b) => a.order - b.order || a.sectionId.localeCompare(b.sectionId))
          .map((section) => ({
            id: section.sectionId,
            title: section.title ?? section.sectionId,
            description: section.content.description,
            linkedFeatureIds: [...section.linkedFeatureIds],
          })),
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }
  const legacy = project.sitemapState
  if (legacy && legacy.pages.length > 0) {
    return [...legacy.pages]
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
      .map((page) => ({
        pageId: page.id,
        name: page.name,
        description: page.description,
        linkedFeatureIds: [...page.linkedFeatureIds],
        sections: [...page.sections]
          .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
          .map((section) => ({
            id: section.id,
            title: section.title,
            description: '',
            linkedFeatureIds: [...section.linkedFeatureIds],
          })),
      }))
  }
  return []
}

export type { WireframePage, WireframeSectionLayout, WireframeViewportState }
