import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type {
  FeatureHierarchyNode,
  FeatureNodeKind,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { classifyProjectContext } from '@/features/tech-stack/content/recommendation-fixtures'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectSitemapState, SitemapApplicability } from './sitemap-schema'

export const WIREFRAME_SOURCE_CONTRACT_VERSION = 1 as const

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
 * Read-only source snapshot R4 Wireframe consumes. Page/section identities are
 * the stable Sitemap ids; `sourceSitemapRevision` is the exact revision a
 * wireframe artifact must record so stale edits can be reconciled safely.
 * R4 owns its own wireframe documents; this contract never stores them.
 */
export interface WireframeSourceSnapshot {
  version: typeof WIREFRAME_SOURCE_CONTRACT_VERSION
  projectId: string
  sourceSitemapRevision: string
  sourceHierarchyRevision: string
  applicability: SitemapApplicability
  notApplicableReason: string
  projectName: string
  ideaText: string
  projectDomains: readonly WireframeProjectDomain[]
  platform: WireframeProjectPlatform
  confirmedRequirements: readonly string[]
  features: readonly WireframeFeatureSummary[]
  pages: readonly WireframePageSource[]
}

export type WireframeSourceProject = Pick<ProjectRecord, 'id' | 'sitemapState'> &
  Partial<
    Pick<ProjectRecord, 'confirmedDiscovery' | 'featureGenerationHandoff' | 'featureCanvasState'>
  >

export interface WireframeSourceReader {
  /** Returns null when the project has no canonical sitemap yet. */
  read(project: WireframeSourceProject): WireframeSourceSnapshot | null
}

export interface WireframeSourceContext {
  confirmedDiscovery?: ConfirmedDiscoveryContext | null
  featureNodes?: readonly FeatureHierarchyNode[]
}

export function buildWireframeSourceSnapshot(
  state: ProjectSitemapState,
  context: WireframeSourceContext = {},
): WireframeSourceSnapshot {
  const confirmed = context.confirmedDiscovery ?? null
  const classification = confirmed ? classifyProjectContext(confirmed) : null
  return {
    version: WIREFRAME_SOURCE_CONTRACT_VERSION,
    projectId: state.projectId,
    sourceSitemapRevision: state.revision,
    sourceHierarchyRevision: state.sourceHierarchyRevision,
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
    pages: [...state.pages]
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
      })),
  }
}

export function getProjectWireframeSource(
  project: WireframeSourceProject,
): WireframeSourceSnapshot | null {
  if (!project.sitemapState) {
    return null
  }
  const confirmedDiscovery =
    project.confirmedDiscovery ?? project.featureGenerationHandoff?.confirmedDiscovery ?? null
  return buildWireframeSourceSnapshot(project.sitemapState, {
    confirmedDiscovery,
    featureNodes: project.featureCanvasState?.nodes ?? [],
  })
}

export const projectWireframeSourceReader: WireframeSourceReader = {
  read: getProjectWireframeSource,
}

export function getWireframePageSource(
  snapshot: WireframeSourceSnapshot,
  pageId: string | null | undefined,
): WireframePageSource | null {
  if (!pageId) {
    return null
  }
  return snapshot.pages.find((page) => page.pageId === pageId) ?? null
}

/**
 * Restores a wireframe page selection only when the page still exists in the
 * current Sitemap revision; otherwise falls back to the first applicable page.
 */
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
