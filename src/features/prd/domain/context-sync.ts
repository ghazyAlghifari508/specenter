import type { PrdDocument } from '@/schemas/prd'
import type { ProjectRecord } from '@/schemas/project'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import { computeDiscoveryRevision, computeStackRevision } from '@/schemas/tech-stack'

export interface UpstreamContextSummary {
  contextRevision: string
  projectIdea: string
  discoverySummaryItems: Array<{ label: string; value: string }>
  techStackItems: Array<{ categoryId: string; technologyId: string | null; label: string }>
  featureModules: Array<{
    moduleId: string
    moduleTitle: string
    features: Array<{ id: string; title: string; priority: string | null }>
  }>
}

function digestString(input: string): string {
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `ctx_${(hash >>> 0).toString(16)}`
}

export function buildUpstreamContextSummary(project: ProjectRecord): UpstreamContextSummary {
  const projectIdea =
    project.confirmedDiscovery?.ideaText ||
    project.discoveryDraft?.ideaText ||
    project.description ||
    project.name

  const discoverySummaryItems =
    project.confirmedDiscovery?.items.map((item) => ({
      label: item.sectionTitle,
      value: item.displayValue || 'Not decided',
    })) ?? []

  const categoriesById = new Map(
    (project.techStackDraft?.categories ?? []).map((c) => [c.id, c.name]),
  )
  const customTech = project.techStackDraft?.customTechnologies ?? {}
  // Exclude unselected optional categories from confirmed upstream context.
  const techStackItems = (project.techStackDraft?.selections ?? [])
    .filter((sel) => sel.technologyId !== null)
    .map((sel) => {
      const resolved = resolveTechnology(sel.technologyId, customTech)
      return {
        categoryId: sel.categoryId,
        technologyId: sel.technologyId,
        label: `${categoriesById.get(sel.categoryId) ?? sel.categoryId}: ${resolved?.name ?? sel.technologyId ?? sel.customContext ?? ''}`,
      }
    })

  const nodes = project.featureCanvasState?.nodes ?? []
  const modules = nodes
    .filter((n) => n.kind === 'module')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))

  const featureModules = modules.map((mod) => ({
    moduleId: mod.id,
    moduleTitle: mod.title,
    features: nodes
      .filter((n) => n.kind === 'feature' && n.parentId === mod.id)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
      .map((f) => ({
        id: f.id,
        title: f.title,
        priority: f.priority,
      })),
  }))

  // Material payload explicitly excludes node positions, viewport pan/zoom, collapse state, theme, and updatedAt
  const materialDiscoveryRev = project.confirmedDiscovery
    ? computeDiscoveryRevision(project.confirmedDiscovery)
    : 'none'
  const materialStackRev = project.techStackDraft
    ? computeStackRevision(project.techStackDraft)
    : 'none'
  const materialHierarchyRev = project.featureCanvasState
    ? project.featureCanvasState.hierarchyRevision
    : (project.featureGenerationHandoff?.stackRevision ?? 'none')

  const contextRevision = digestString(
    JSON.stringify({
      materialDiscoveryRev,
      materialStackRev,
      materialHierarchyRev,
    }),
  )

  return {
    contextRevision,
    projectIdea,
    discoverySummaryItems,
    techStackItems,
    featureModules,
  }
}

export function computeUpstreamContextRevision(project: ProjectRecord): string {
  return buildUpstreamContextSummary(project).contextRevision
}

export function detectUpstreamContextDrift(
  project: ProjectRecord,
  doc: PrdDocument,
): {
  changed: boolean
  latestContextRevision: string
  reasons: string[]
} {
  const summary = buildUpstreamContextSummary(project)
  const baselineRev = doc.acknowledgedContextRevision
  if (!baselineRev || baselineRev === summary.contextRevision) {
    return {
      changed: false,
      latestContextRevision: summary.contextRevision,
      reasons: [],
    }
  }

  const reasons: string[] = []
  if (
    project.confirmedDiscovery &&
    computeDiscoveryRevision(project.confirmedDiscovery) !== doc.sourceDiscoveryRevision
  ) {
    reasons.push('Discovery answers or project idea updated')
  }
  if (
    project.techStackDraft &&
    computeStackRevision(project.techStackDraft) !== doc.sourceStackRevision
  ) {
    reasons.push('Selected tech stack updated')
  }
  if (
    project.featureCanvasState &&
    project.featureCanvasState.hierarchyRevision !== doc.sourceFeatureRevision
  ) {
    reasons.push('Feature hierarchy modules or features updated')
  }

  if (reasons.length === 0) {
    reasons.push('Upstream planning context changed since this Spec was acknowledged')
  }

  return {
    changed: true,
    latestContextRevision: summary.contextRevision,
    reasons,
  }
}
