import {
  FEATURE_CANVAS_LAYOUT_VERSION,
  computeHierarchyRevision,
  type FeatureHierarchyNode,
  type FeatureNodeKind,
  type FeaturePriority,
  type NodePosition,
  type ProjectFeatureCanvasState,
  type ScopeExclusion,
} from './hierarchy-schema'
import {
  VALID_PARENT_KIND,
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

function getExclusions(state: ProjectFeatureCanvasState): ScopeExclusion[] {
  return state.scopeExclusions ?? []
}

function generateStableExclusionId(title: string, existing: readonly ScopeExclusion[]): string {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 18) || 'item'
  const taken = new Set(existing.map((item) => item.id))
  let counter = 1
  let candidate = `excl_${slug}_${counter}`
  while (taken.has(candidate)) {
    counter += 1
    candidate = `excl_${slug}_${counter}`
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

  const nextExclusions = extra?.scopeExclusions ?? getExclusions(prev)
  return {
    ok: true,
    nextState: {
      ...prev,
      nodes: nextNodes,
      positions: nextPositions,
      hierarchyRevision: computeHierarchyRevision(nextNodes, nextExclusions),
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
    layoutVersion: FEATURE_CANVAS_LAYOUT_VERSION,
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

export function commandReorderNode(
  state: ProjectFeatureCanvasState,
  nodeId: string,
  direction: 'up' | 'down',
): CommandResult {
  const target = state.nodes.find((node) => node.id === nodeId)
  if (!target || target.kind === 'project') {
    return { ok: false, error: 'Selected node cannot be reordered.' }
  }
  const siblings = state.nodes
    .filter((node) => node.parentId === target.parentId)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const index = siblings.findIndex((node) => node.id === nodeId)
  const swapIndex = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || swapIndex < 0 || swapIndex >= siblings.length) {
    return { ok: false, error: 'The selected item is already at that edge.' }
  }
  const reordered = [...siblings]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(swapIndex, 0, moved!)
  const orderById = new Map(reordered.map((node, position) => [node.id, position]))
  const nextNodes = state.nodes.map((node) =>
    orderById.has(node.id) ? { ...node, order: orderById.get(node.id)! } : node,
  )
  return finalizeNextState(state, nextNodes, state.positions)
}

function validateExclusionTitle(
  exclusions: readonly ScopeExclusion[],
  title: string,
  excludeId?: string,
): string | null {
  const trimmed = title.trim()
  if (trimmed.length === 0) {
    return 'Capability is required.'
  }
  const duplicate = exclusions.some(
    (item) => item.id !== excludeId && item.title.trim().toLowerCase() === trimmed.toLowerCase(),
  )
  return duplicate ? 'This capability is already recorded as out of scope.' : null
}

export function commandAddExclusion(
  state: ProjectFeatureCanvasState,
  payload: { title: string; reason?: string },
): CommandResult {
  const exclusions = getExclusions(state)
  const titleError = validateExclusionTitle(exclusions, payload.title)
  if (titleError) {
    return { ok: false, error: titleError }
  }
  const trimmedTitle = payload.title.trim()
  const exclusion: ScopeExclusion = {
    id: generateStableExclusionId(trimmedTitle, exclusions),
    title: trimmedTitle,
    reason: payload.reason?.trim() ?? '',
    branchNodes: [],
    branchPositions: {},
  }
  return finalizeNextState(state, state.nodes, state.positions, {
    scopeExclusions: [...exclusions, exclusion],
  })
}

export function commandUpdateExclusion(
  state: ProjectFeatureCanvasState,
  payload: { exclusionId: string; title: string; reason?: string },
): CommandResult {
  const exclusions = getExclusions(state)
  if (!exclusions.some((item) => item.id === payload.exclusionId)) {
    return { ok: false, error: 'This exclusion no longer exists.' }
  }
  const titleError = validateExclusionTitle(exclusions, payload.title, payload.exclusionId)
  if (titleError) {
    return { ok: false, error: titleError }
  }
  const nextExclusions = exclusions.map((item) =>
    item.id === payload.exclusionId
      ? { ...item, title: payload.title.trim(), reason: payload.reason?.trim() ?? '' }
      : item,
  )
  return finalizeNextState(state, state.nodes, state.positions, {
    scopeExclusions: nextExclusions,
  })
}

export function commandRemoveExclusion(
  state: ProjectFeatureCanvasState,
  exclusionId: string,
): CommandResult {
  const exclusions = getExclusions(state)
  if (!exclusions.some((item) => item.id === exclusionId)) {
    return { ok: false, error: 'This exclusion no longer exists.' }
  }
  return finalizeNextState(state, state.nodes, state.positions, {
    scopeExclusions: exclusions.filter((item) => item.id !== exclusionId),
  })
}

/**
 * Atomically records a product boundary for a feature/subfeature branch and
 * removes that branch from the active included hierarchy (R39.3 §13).
 */
export function commandExcludeBranch(
  state: ProjectFeatureCanvasState,
  nodeId: string,
  reason?: string,
): CommandResult {
  const target = state.nodes.find((node) => node.id === nodeId)
  if (!target) {
    return { ok: false, error: 'Selected item no longer exists.' }
  }
  if (target.kind !== 'feature' && target.kind !== 'subfeature') {
    return { ok: false, error: 'Only a capability or behavior can be excluded from scope.' }
  }
  const branchIds = collectSubtreeWithRoot(state.nodes, [nodeId])
  const branchSet = new Set(branchIds)
  const branchNodes = state.nodes
    .filter((node) => branchSet.has(node.id))
    .map((node) => ({ ...node }))
  const branchPositions: Record<string, NodePosition> = {}
  for (const id of branchIds) {
    if (state.positions[id]) {
      branchPositions[id] = { ...state.positions[id] }
    }
  }
  const exclusions = getExclusions(state)
  const exclusion: ScopeExclusion = {
    id: generateStableExclusionId(target.title, exclusions),
    title: target.title,
    reason: reason?.trim() ?? '',
    branchNodes,
    branchPositions,
  }
  const nextNodes = state.nodes.filter((node) => !branchSet.has(node.id))
  const nextPositions: Record<string, NodePosition> = {}
  for (const [id, pos] of Object.entries(state.positions)) {
    if (!branchSet.has(id)) {
      nextPositions[id] = pos
    }
  }
  const nextCollapsed = state.collapsedIds.filter((id) => !branchSet.has(id))
  return finalizeNextState(state, nextNodes, nextPositions, {
    scopeExclusions: [...exclusions, exclusion],
    collapsedIds: nextCollapsed,
  })
}

function branchRootOf(exclusion: ScopeExclusion): FeatureHierarchyNode | null {
  const branchIds = new Set(exclusion.branchNodes.map((node) => node.id))
  return (
    exclusion.branchNodes.find((node) => !node.parentId || !branchIds.has(node.parentId)) ?? null
  )
}

/**
 * Restores a previously excluded branch with its original identities (R39.3
 * §14). Falls back to `destinationParentId` when the original parent is gone;
 * never restores an orphaned branch.
 */
export function commandRestoreExclusion(
  state: ProjectFeatureCanvasState,
  exclusionId: string,
  options?: { destinationParentId?: string },
): CommandResult {
  const exclusions = getExclusions(state)
  const exclusion = exclusions.find((item) => item.id === exclusionId)
  if (!exclusion) {
    return { ok: false, error: 'This exclusion no longer exists.' }
  }
  const root = branchRootOf(exclusion)
  if (!root) {
    return {
      ok: false,
      error: 'This exclusion has no saved capability to restore. Add it to the scope instead.',
    }
  }
  const activeIds = new Set(state.nodes.map((node) => node.id))
  if (exclusion.branchNodes.some((node) => activeIds.has(node.id))) {
    return { ok: false, error: 'This capability is already included in the scope.' }
  }

  const expectedParentKind = VALID_PARENT_KIND[root.kind]
  const destinationId = options?.destinationParentId ?? root.parentId
  const destination = destinationId ? state.nodes.find((n) => n.id === destinationId) : undefined
  if (!destination || destination.kind !== expectedParentKind) {
    return {
      ok: false,
      error: 'Choose a valid destination in the current scope to restore this capability.',
    }
  }

  const restoredNodes = exclusion.branchNodes.map((node) =>
    node.id === root.id ? { ...node, parentId: destination.id } : { ...node },
  )
  const siblingCount = state.nodes.filter((n) => n.parentId === destination.id).length
  const withRootOrder = restoredNodes.map((node) =>
    node.id === root.id ? { ...node, order: siblingCount } : node,
  )
  const nextPositions = { ...state.positions }
  for (const node of withRootOrder) {
    const saved = exclusion.branchPositions[node.id]
    if (saved) {
      nextPositions[node.id] = { ...saved }
    }
  }
  const nextCollapsed = state.collapsedIds.filter((id) => id !== destination.id)
  return finalizeNextState(state, [...state.nodes, ...withRootOrder], nextPositions, {
    scopeExclusions: exclusions.filter((item) => item.id !== exclusionId),
    collapsedIds: nextCollapsed,
  })
}

/**
 * Includes a manually entered exclusion by creating a new canonical node under
 * a user-chosen destination, then removing the exclusion atomically (R39.3 §14).
 */
export function commandIncludeManualExclusion(
  state: ProjectFeatureCanvasState,
  exclusionId: string,
  payload: {
    parentId: string
    title: string
    description?: string
    priority?: FeaturePriority | null
  },
): CommandResult & { createdNodeId?: string } {
  const exclusions = getExclusions(state)
  if (!exclusions.some((item) => item.id === exclusionId)) {
    return { ok: false, error: 'This exclusion no longer exists.' }
  }
  const parent = state.nodes.find((node) => node.id === payload.parentId)
  if (!parent || (parent.kind !== 'module' && parent.kind !== 'feature')) {
    return {
      ok: false,
      error: 'Choose an area or capability in the current scope as the destination.',
    }
  }
  const kind: FeatureNodeKind = parent.kind === 'module' ? 'feature' : 'subfeature'
  const added = commandAddNode(state, {
    kind,
    parentId: parent.id,
    title: payload.title,
    description: payload.description,
    priority: payload.priority ?? null,
  })
  if (!added.ok || !added.nextState) {
    return { ok: false, error: added.error ?? 'Could not include this capability.' }
  }
  const created = added.nextState.nodes.find((node) => !state.nodes.some((n) => n.id === node.id))
  const createdNodeId = created?.id
  const nextExclusions = exclusions.filter((item) => item.id !== exclusionId)
  const finalized = finalizeNextState(
    added.nextState,
    added.nextState.nodes,
    added.nextState.positions,
    { scopeExclusions: nextExclusions },
  )
  return { ...finalized, createdNodeId }
}
