import {
  computeHierarchyRevision,
  type FeatureHierarchyNode,
  type FeatureNodeKind,
  type FeaturePriority,
  type NodePosition,
  type ProjectFeatureCanvasState,
} from './hierarchy-schema'
import {
  collectSubtreeWithRoot,
  getDescendantIds,
  validateHierarchy,
  validateMoveNode,
} from './hierarchy-validation'

export interface CommandResult {
  ok: boolean
  error?: string
  nextState?: ProjectFeatureCanvasState
}

function generateStableNodeId(
  kind: FeatureNodeKind,
  title: string,
  existingNodes: readonly FeatureHierarchyNode[],
): string {
  const prefix =
    kind === 'module' ? 'mod' : kind === 'feature' ? 'feat' : kind === 'subfeature' ? 'sub' : 'root'
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 18) || 'item'
  const existing = new Set(existingNodes.map((n) => n.id))
  let counter = 1
  let candidate = `${prefix}_${slug}_${counter}`
  while (existing.has(candidate)) {
    counter += 1
    candidate = `${prefix}_${slug}_${counter}`
  }
  return candidate
}

function finalizeNextState(
  prev: ProjectFeatureCanvasState,
  nextNodes: FeatureHierarchyNode[],
  nextPositions: Record<string, NodePosition>,
  extra?: Partial<ProjectFeatureCanvasState>,
): CommandResult {
  const validation = validateHierarchy(nextNodes)
  if (!validation.valid) {
    return {
      ok: false,
      error: validation.issues[0]?.message ?? 'Invalid hierarchy state.',
    }
  }

  return {
    ok: true,
    nextState: {
      ...prev,
      nodes: nextNodes,
      positions: nextPositions,
      hierarchyRevision: computeHierarchyRevision(nextNodes),
      updatedAt: new Date().toISOString(),
      ...extra,
    },
  }
}

export function commandAddNode(
  state: ProjectFeatureCanvasState,
  payload: {
    kind: Exclude<FeatureNodeKind, 'project'>
    parentId: string
    title: string
    description?: string
    priority?: FeaturePriority | null
  },
): CommandResult {
  const trimmedTitle = payload.title.trim()
  if (trimmedTitle.length === 0) {
    return { ok: false, error: 'Name is required.' }
  }

  const parent = state.nodes.find((n) => n.id === payload.parentId)
  if (!parent) {
    return { ok: false, error: 'Selected parent no longer exists.' }
  }

  const siblingCount = state.nodes.filter((n) => n.parentId === payload.parentId).length
  const newId = generateStableNodeId(payload.kind, trimmedTitle, state.nodes)

  const newNode: FeatureHierarchyNode = {
    id: newId,
    kind: payload.kind,
    parentId: payload.parentId,
    title: trimmedTitle,
    description: payload.description?.trim() ?? '',
    priority:
      payload.kind === 'feature' || payload.kind === 'subfeature'
        ? (payload.priority ?? null)
        : null,
    order: siblingCount,
  }

  // Local non-overlapping placement relative to parent & existing siblings
  const parentPos = state.positions[payload.parentId] ?? { x: 0, y: 0 }
  const nextPos: NodePosition =
    payload.kind === 'module'
      ? { x: parentPos.x + siblingCount * 236 - 200, y: parentPos.y + 112 }
      : payload.kind === 'feature'
        ? { x: parentPos.x + 12, y: parentPos.y + 92 + siblingCount * 74 }
        : { x: parentPos.x + 20, y: parentPos.y + 72 + siblingCount * 46 }

  const nextNodes = [...state.nodes, newNode]
  const nextPositions = { ...state.positions, [newId]: nextPos }
  const nextCollapsed = state.collapsedIds.filter((id) => id !== payload.parentId)

  return finalizeNextState(state, nextNodes, nextPositions, {
    collapsedIds: nextCollapsed,
  })
}

export function commandUpdateNode(
  state: ProjectFeatureCanvasState,
  payload: {
    nodeId: string
    title: string
    description: string
    parentId?: string | null
    priority?: FeaturePriority | null
  },
): CommandResult {
  const trimmedTitle = payload.title.trim()
  if (trimmedTitle.length === 0) {
    return { ok: false, error: 'Name is required.' }
  }

  const target = state.nodes.find((n) => n.id === payload.nodeId)
  if (!target) {
    return { ok: false, error: 'Selected node no longer exists.' }
  }

  const nextParentId = payload.parentId !== undefined ? payload.parentId : target.parentId
  if (target.kind !== 'project' && nextParentId !== target.parentId) {
    if (!nextParentId) {
      return { ok: false, error: 'Parent selection is required.' }
    }
    const moveCheck = validateMoveNode(state.nodes, target.id, nextParentId)
    if (!moveCheck.valid) {
      return { ok: false, error: moveCheck.reason ?? 'Invalid parent selection.' }
    }
  }

  const nextNodes = state.nodes.map((node) => {
    if (node.id !== target.id) {
      return node
    }
    return {
      ...node,
      title: trimmedTitle,
      description: payload.description,
      parentId: node.kind === 'project' ? null : nextParentId,
      priority:
        node.kind === 'feature' || node.kind === 'subfeature' ? (payload.priority ?? null) : null,
    }
  })

  return finalizeNextState(state, nextNodes, state.positions)
}

export function commandMoveNodes(
  state: ProjectFeatureCanvasState,
  payload: {
    nodeIds: readonly string[]
    targetParentId: string
  },
): CommandResult {
  if (payload.nodeIds.length === 0) {
    return { ok: false, error: 'Select at least one item to move.' }
  }

  for (const id of payload.nodeIds) {
    const check = validateMoveNode(state.nodes, id, payload.targetParentId)
    if (!check.valid) {
      return { ok: false, error: check.reason ?? 'Invalid move target.' }
    }
  }

  const targetSet = new Set(payload.nodeIds)
  let nextOrder = state.nodes.filter((n) => n.parentId === payload.targetParentId).length

  const nextNodes = state.nodes.map((node) => {
    if (!targetSet.has(node.id)) {
      return node
    }
    const updated: FeatureHierarchyNode = {
      ...node,
      parentId: payload.targetParentId,
      order: nextOrder,
    }
    nextOrder += 1
    return updated
  })

  const nextCollapsed = state.collapsedIds.filter((id) => id !== payload.targetParentId)
  return finalizeNextState(state, nextNodes, state.positions, {
    collapsedIds: nextCollapsed,
  })
}

export function commandDuplicateBranch(
  state: ProjectFeatureCanvasState,
  nodeId: string,
): CommandResult & { duplicatedRootId?: string } {
  const source = state.nodes.find((n) => n.id === nodeId)
  if (!source || source.kind === 'project') {
    return { ok: false, error: 'Cannot duplicate project root.' }
  }

  const branchIds = [source.id, ...getDescendantIds(state.nodes, source.id)]
  const branchNodes = state.nodes.filter((n) => branchIds.includes(n.id))

  const idRemap = new Map<string, string>()
  const workingNodes = [...state.nodes]

  for (const item of branchNodes) {
    const baseTitle = item.id === source.id ? `${item.title} (Copy)` : item.title
    const copyId = generateStableNodeId(item.kind, baseTitle, workingNodes)
    idRemap.set(item.id, copyId)
    workingNodes.push({
      ...item,
      id: copyId,
      title: baseTitle,
    })
  }

  const siblingCount = state.nodes.filter((n) => n.parentId === source.parentId).length
  const nextPositions = { ...state.positions }
  const clonedNodes: FeatureHierarchyNode[] = []

  for (const item of branchNodes) {
    const newId = idRemap.get(item.id)!
    const newParentId =
      item.id === source.id ? source.parentId : (idRemap.get(item.parentId ?? '') ?? item.parentId)

    clonedNodes.push({
      id: newId,
      kind: item.kind,
      parentId: newParentId,
      title: item.id === source.id ? `${item.title} (Copy)` : item.title,
      description: item.description,
      priority: item.priority,
      order: item.id === source.id ? siblingCount : item.order,
    })

    const origPos = state.positions[item.id] ?? { x: 0, y: 0 }
    nextPositions[newId] = { x: origPos.x + 220, y: origPos.y }
  }

  const result = finalizeNextState(state, [...state.nodes, ...clonedNodes], nextPositions)
  return {
    ...result,
    duplicatedRootId: idRemap.get(source.id),
  }
}

export function commandDeleteBranches(
  state: ProjectFeatureCanvasState,
  targetIds: readonly string[],
): CommandResult {
  if (targetIds.length === 0) {
    return { ok: false, error: 'No nodes selected.' }
  }

  const root = state.nodes.find((n) => n.kind === 'project')
  if (root && targetIds.includes(root.id)) {
    return { ok: false, error: 'Project root cannot be deleted.' }
  }

  const deleteSet = new Set(collectSubtreeWithRoot(state.nodes, targetIds))
  const nextNodes = state.nodes.filter((n) => !deleteSet.has(n.id))
  const nextPositions: Record<string, NodePosition> = {}

  for (const [id, pos] of Object.entries(state.positions)) {
    if (!deleteSet.has(id)) {
      nextPositions[id] = pos
    }
  }

  const nextCollapsed = state.collapsedIds.filter((id) => !deleteSet.has(id))
  return finalizeNextState(state, nextNodes, nextPositions, {
    collapsedIds: nextCollapsed,
  })
}

export function commandCommitPositions(
  state: ProjectFeatureCanvasState,
  updatedPositions: Record<string, NodePosition>,
): ProjectFeatureCanvasState {
  return {
    ...state,
    positions: { ...state.positions, ...updatedPositions },
    hasInitialLayout: true,
    updatedAt: new Date().toISOString(),
  }
}

export function commandRepairInvalidParents(
  state: ProjectFeatureCanvasState,
  repairs: Record<string, string>,
): CommandResult {
  const nextNodes = state.nodes.map((node) => {
    const assignedParent = repairs[node.id]
    if (!assignedParent) {
      return node
    }
    return {
      ...node,
      parentId: assignedParent,
    }
  })

  return finalizeNextState(state, nextNodes, state.positions)
}
