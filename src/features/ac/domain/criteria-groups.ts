import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { AcceptanceCriterion } from '@/schemas/ac'

export function getAcGroupAnchor(groupId: string): string {
  return `ac-group-${groupId.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

export function getAcCriterionAnchor(criterionId: string): string {
  return `ac-criterion-${criterionId.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

export interface AcDocumentGroup {
  id: string
  title: string
  moduleTitle: string
  description: string
  criteria: AcceptanceCriterion[]
}

export function groupCriteriaByFeature(
  criteria: readonly AcceptanceCriterion[],
  nodes: readonly FeatureHierarchyNode[],
): AcDocumentGroup[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const modules = nodes
    .filter((node) => node.kind === 'module')
    .sort((left, right) => left.order - right.order)
  const moduleOrder = new Map(modules.map((module, index) => [module.id, index]))
  const features = nodes
    .filter((node) => node.kind === 'feature')
    .sort((left, right) => {
      const leftOrder = left.parentId
        ? (moduleOrder.get(left.parentId) ?? Number.MAX_SAFE_INTEGER)
        : Number.MAX_SAFE_INTEGER
      const rightOrder = right.parentId
        ? (moduleOrder.get(right.parentId) ?? Number.MAX_SAFE_INTEGER)
        : Number.MAX_SAFE_INTEGER
      return leftOrder - rightOrder || left.order - right.order
    })
  const groups: AcDocumentGroup[] = []
  const assigned = new Set<string>()

  for (const feature of features) {
    const linked = criteria
      .filter((criterion) => criterion.featureId === feature.id)
      .sort((left, right) => left.order - right.order)
    if (linked.length === 0) continue
    for (const criterion of linked) assigned.add(criterion.id)
    const module = feature.parentId ? byId.get(feature.parentId) : undefined
    groups.push({
      id: feature.id,
      title: feature.title,
      moduleTitle: module?.kind === 'module' ? module.title : '',
      description: feature.description.trim(),
      criteria: linked,
    })
  }

  const unlinked = criteria.filter((criterion) => !assigned.has(criterion.id))
  const unlinkedGroups = new Map<string, AcceptanceCriterion[]>()
  for (const criterion of unlinked) {
    const key = criterion.moduleTitle.trim() || 'Unlinked criteria'
    const current = unlinkedGroups.get(key) ?? []
    current.push(criterion)
    unlinkedGroups.set(key, current)
  }
  for (const [title, groupedCriteria] of unlinkedGroups) {
    groups.push({
      id: `legacy-${title}`,
      title,
      moduleTitle: '',
      description: '',
      criteria: groupedCriteria.sort((left, right) => left.order - right.order),
    })
  }

  return groups
}
