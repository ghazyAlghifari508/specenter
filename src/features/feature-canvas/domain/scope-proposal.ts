import type { ScopeProposalChange } from '@/schemas/project-assistant'
import type { ProjectFeatureCanvasState } from './hierarchy-schema'
import { commandAddNode, commandDeleteBranches, commandUpdateNode } from './hierarchy-commands'
import { collectSubtreeWithRoot, validateHierarchy } from './hierarchy-validation'

export interface ApplyScopeProposalResult {
  ok: true
  state: ProjectFeatureCanvasState
  addedNodeIds: string[]
  removedNodeIds: string[]
  modifiedNodeIds: string[]
}

export interface ApplyScopeProposalFailure {
  ok: false
  error: string
}

/**
 * Applies a validated scope proposal to a Feature Canvas copy. Existing node
 * identities are preserved; only explicitly modified/removed nodes change, and
 * new nodes receive stable ids through the same command layer used by the
 * canonical planning mutations.
 */
export function applyScopeProposalChanges(
  current: ProjectFeatureCanvasState,
  changes: readonly ScopeProposalChange[],
): ApplyScopeProposalResult | ApplyScopeProposalFailure {
  const root = current.nodes.find((node) => node.kind === 'project')
  if (!root) return { ok: false, error: 'The scope has no project root.' }

  let state = current
  const refToId = new Map<string, string>()
  const addedNodeIds: string[] = []
  const modifiedNodeIds: string[] = []
  const removedTargets: string[] = []

  for (const change of changes) {
    if (change.kind === 'remove') {
      if (change.nodeId === root.id) {
        return { ok: false, error: 'The project root cannot be removed.' }
      }
      removedTargets.push(change.nodeId)
    }
  }
  const removedSet = new Set(collectSubtreeWithRoot(current.nodes, removedTargets))

  for (const change of changes) {
    if (change.kind !== 'add') continue
    const parentId = change.parentRef
      ? (refToId.get(change.parentRef) ?? change.parentRef)
      : change.nodeKind === 'module'
        ? root.id
        : null
    if (!parentId) {
      return { ok: false, error: `Added ${change.nodeKind} "${change.title}" needs a parent.` }
    }
    if (removedSet.has(parentId)) {
      return {
        ok: false,
        error: `Added ${change.nodeKind} "${change.title}" targets a removed parent.`,
      }
    }
    const beforeIds = new Set(state.nodes.map((node) => node.id))
    const result = commandAddNode(state, {
      kind: change.nodeKind,
      parentId,
      title: change.title,
      description: change.description,
      priority: change.priority,
    })
    if (!result.ok || !result.nextState) {
      return { ok: false, error: result.error ?? 'Could not add the proposed scope item.' }
    }
    const added = result.nextState.nodes.find((node) => !beforeIds.has(node.id))
    if (!added) {
      return { ok: false, error: 'Could not resolve the added scope item.' }
    }
    refToId.set(change.ref, added.id)
    addedNodeIds.push(added.id)
    state = result.nextState
  }

  for (const change of changes) {
    if (change.kind !== 'modify') continue
    if (removedSet.has(change.nodeId)) {
      return { ok: false, error: 'A proposed change targets a removed scope item.' }
    }
    const target = state.nodes.find((node) => node.id === change.nodeId)
    if (!target) {
      return { ok: false, error: `Scope item "${change.nodeId}" no longer exists.` }
    }
    const result = commandUpdateNode(state, {
      nodeId: target.id,
      title: change.title ?? target.title,
      description: change.description ?? target.description,
      priority: change.priority !== undefined ? change.priority : target.priority,
    })
    if (!result.ok || !result.nextState) {
      return { ok: false, error: result.error ?? 'Could not modify the proposed scope item.' }
    }
    modifiedNodeIds.push(target.id)
    state = result.nextState
  }

  if (removedTargets.length > 0) {
    const result = commandDeleteBranches(state, removedTargets)
    if (!result.ok || !result.nextState) {
      return { ok: false, error: result.error ?? 'Could not remove the proposed scope items.' }
    }
    state = result.nextState
  }

  const validation = validateHierarchy(state.nodes)
  if (!validation.valid) {
    return { ok: false, error: validation.issues[0]?.message ?? 'The resulting scope is invalid.' }
  }
  const remainingIds = new Set(state.nodes.map((node) => node.id))
  return {
    ok: true,
    state: {
      ...state,
      updatedAt: new Date().toISOString(),
    },
    addedNodeIds,
    removedNodeIds: [...removedSet].filter((id) => !remainingIds.has(id)),
    modifiedNodeIds,
  }
}
