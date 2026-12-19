import type { FeatureHierarchyNode, FeatureNodeKind } from './hierarchy-schema'

export const VALID_PARENT_KIND: Record<FeatureNodeKind, FeatureNodeKind | null> = {
  project: null,
  module: 'project',
  feature: 'module',
  subfeature: 'feature',
}

export type HierarchyValidationIssueCode =
  | 'missing-root'
  | 'multiple-roots'
  | 'duplicate-id'
  | 'empty-title'
  | 'missing-parent'
  | 'self-parent'
  | 'invalid-parent-kind'
  | 'cycle'

export interface HierarchyValidationIssue {
  nodeId: string | null
  code: HierarchyValidationIssueCode
  message: string
}

export interface HierarchyValidationResult {
  valid: boolean
  rootId: string | null
  issues: HierarchyValidationIssue[]
  invalidParentNodeIds: string[]
}

export function getDescendantIds(
  nodes: readonly FeatureHierarchyNode[],
  rootNodeId: string,
): string[] {
  const childrenByParent = new Map<string, string[]>()
  for (const node of nodes) {
    if (!node.parentId) continue
    const list = childrenByParent.get(node.parentId) ?? []
    list.push(node.id)
    childrenByParent.set(node.parentId, list)
  }

  const visited = new Set<string>()
  const queue: string[] = [...(childrenByParent.get(rootNodeId) ?? [])]
  while (queue.length > 0) {
    const current = queue.shift()!
    if (visited.has(current) || current === rootNodeId) continue
    visited.add(current)
    const nested = childrenByParent.get(current)
    if (nested) {
      for (const childId of nested) {
        if (!visited.has(childId)) {
          queue.push(childId)
        }
      }
    }
  }
  return Array.from(visited)
}

export function collectSubtreeWithRoot(
  nodes: readonly FeatureHierarchyNode[],
  targetIds: readonly string[],
): string[] {
  const unique = new Set<string>()
  for (const id of targetIds) {
    unique.add(id)
    for (const desc of getDescendantIds(nodes, id)) {
      unique.add(desc)
    }
  }
  return Array.from(unique)
}

export function validateHierarchy(
  nodes: readonly FeatureHierarchyNode[],
): HierarchyValidationResult {
  const issues: HierarchyValidationIssue[] = []
  const invalidParentSet = new Set<string>()
  const nodeById = new Map<string, FeatureHierarchyNode>()

  for (const node of nodes) {
    if (nodeById.has(node.id)) {
      issues.push({
        nodeId: node.id,
        code: 'duplicate-id',
        message: `Duplicate node identifier "${node.id}".`,
      })
    } else {
      nodeById.set(node.id, node)
    }

    if (node.title.trim().length === 0) {
      issues.push({
        nodeId: node.id,
        code: 'empty-title',
        message: 'Node title is required.',
      })
    }
  }

  const roots = nodes.filter((n) => n.kind === 'project')
  if (roots.length === 0) {
    issues.push({
      nodeId: null,
      code: 'missing-root',
      message: 'Hierarchy must include a project root node.',
    })
  } else if (roots.length > 1) {
    for (const extra of roots.slice(1)) {
      issues.push({
        nodeId: extra.id,
        code: 'multiple-roots',
        message: 'Only one project root node is permitted.',
      })
    }
  }

  for (const node of nodes) {
    const expectedParentKind = VALID_PARENT_KIND[node.kind]
    if (expectedParentKind === null) {
      if (node.parentId !== null) {
        invalidParentSet.add(node.id)
        issues.push({
          nodeId: node.id,
          code: 'invalid-parent-kind',
          message: 'Project root cannot have a parent.',
        })
      }
      continue
    }

    if (!node.parentId) {
      invalidParentSet.add(node.id)
      issues.push({
        nodeId: node.id,
        code: 'missing-parent',
        message: `${node.title || node.id} needs a valid ${expectedParentKind === 'module' ? 'area' : expectedParentKind} parent.`,
      })
      continue
    }

    if (node.parentId === node.id) {
      invalidParentSet.add(node.id)
      issues.push({
        nodeId: node.id,
        code: 'self-parent',
        message: 'A node cannot be its own parent.',
      })
      continue
    }

    const parentNode = nodeById.get(node.parentId)
    if (!parentNode) {
      invalidParentSet.add(node.id)
      issues.push({
        nodeId: node.id,
        code: 'missing-parent',
        message: `${node.title || node.id} references a missing parent.`,
      })
      continue
    }

    if (parentNode.kind !== expectedParentKind) {
      invalidParentSet.add(node.id)
      issues.push({
        nodeId: node.id,
        code: 'invalid-parent-kind',
        message: `A ${node.kind} must belong to a ${expectedParentKind}.`,
      })
    }
  }

  // Detect cycles reliably across parent pointers
  for (const node of nodes) {
    const seen = new Set<string>([node.id])
    let cursor: FeatureHierarchyNode | undefined = node
    while (cursor?.parentId) {
      if (seen.has(cursor.parentId)) {
        invalidParentSet.add(node.id)
        issues.push({
          nodeId: node.id,
          code: 'cycle',
          message: 'Circular parent relationship detected.',
        })
        break
      }
      seen.add(cursor.parentId)
      cursor = nodeById.get(cursor.parentId)
    }
  }

  return {
    valid: issues.length === 0,
    rootId: roots[0]?.id ?? null,
    issues,
    invalidParentNodeIds: Array.from(invalidParentSet),
  }
}

export function validateMoveNode(
  nodes: readonly FeatureHierarchyNode[],
  nodeId: string,
  targetParentId: string,
): { valid: boolean; reason: string | null } {
  const node = nodes.find((n) => n.id === nodeId)
  const target = nodes.find((n) => n.id === targetParentId)

  if (!node || !target) {
    return { valid: false, reason: 'Target parent does not exist in this project.' }
  }
  if (node.kind === 'project') {
    return { valid: false, reason: 'Project root cannot be moved.' }
  }
  if (node.id === target.id) {
    return { valid: false, reason: "Can't move into its own branch." }
  }

  const descendants = new Set(getDescendantIds(nodes, node.id))
  if (descendants.has(target.id)) {
    return { valid: false, reason: "Can't move into its own branch." }
  }

  const expectedKind = VALID_PARENT_KIND[node.kind]
  if (target.kind !== expectedKind) {
    return {
      valid: false,
      reason: `Invalid drop target: ${node.kind} requires a ${expectedKind} parent.`,
    }
  }

  return { valid: true, reason: null }
}
