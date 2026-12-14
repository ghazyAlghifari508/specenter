import type {
  FeatureHierarchyNode,
  NodePosition,
  ProjectFeatureCanvasState,
  ScopeExclusion,
} from '../domain/hierarchy-schema'

export const MAX_CANVAS_HISTORY_DEPTH = 50

export interface CanvasHistorySnapshot {
  nodes: FeatureHierarchyNode[]
  positions: Record<string, NodePosition>
  hierarchyRevision: string
  scopeExclusions: ScopeExclusion[]
}

export interface CanvasHistoryState {
  past: CanvasHistorySnapshot[]
  present: CanvasHistorySnapshot | null
  future: CanvasHistorySnapshot[]
}

export function cloneSnapshot(state: ProjectFeatureCanvasState): CanvasHistorySnapshot {
  return {
    nodes: state.nodes.map((node) => ({ ...node })),
    positions: Object.fromEntries(
      Object.entries(state.positions).map(([id, pos]) => [id, { x: pos.x, y: pos.y }]),
    ),
    hierarchyRevision: state.hierarchyRevision,
    scopeExclusions: (state.scopeExclusions ?? []).map((exclusion) => ({
      ...exclusion,
      branchNodes: exclusion.branchNodes.map((node) => ({ ...node })),
      branchPositions: Object.fromEntries(
        Object.entries(exclusion.branchPositions).map(([id, pos]) => [id, { x: pos.x, y: pos.y }]),
      ),
    })),
  }
}

export function createInitialHistory(
  initialState: ProjectFeatureCanvasState | null,
): CanvasHistoryState {
  return {
    past: [],
    present: initialState ? cloneSnapshot(initialState) : null,
    future: [],
  }
}

export function pushHistorySnapshot(
  history: CanvasHistoryState,
  nextState: ProjectFeatureCanvasState,
): CanvasHistoryState {
  const nextSnapshot = cloneSnapshot(nextState)
  if (!history.present) {
    return {
      past: [],
      present: nextSnapshot,
      future: [],
    }
  }

  const nextPast = [...history.past, history.present]
  if (nextPast.length > MAX_CANVAS_HISTORY_DEPTH) {
    nextPast.shift()
  }

  return {
    past: nextPast,
    present: nextSnapshot,
    future: [],
  }
}

export function stepUndoHistory(history: CanvasHistoryState): {
  history: CanvasHistoryState
  snapshot: CanvasHistorySnapshot | null
} {
  if (history.past.length === 0 || !history.present) {
    return { history, snapshot: null }
  }

  const previous = history.past[history.past.length - 1]!
  const nextPast = history.past.slice(0, -1)

  return {
    history: {
      past: nextPast,
      present: previous,
      future: [history.present, ...history.future].slice(0, MAX_CANVAS_HISTORY_DEPTH),
    },
    snapshot: previous,
  }
}

export function stepRedoHistory(history: CanvasHistoryState): {
  history: CanvasHistoryState
  snapshot: CanvasHistorySnapshot | null
} {
  if (history.future.length === 0 || !history.present) {
    return { history, snapshot: null }
  }

  const next = history.future[0]!
  const nextFuture = history.future.slice(1)

  return {
    history: {
      past: [...history.past, history.present].slice(-MAX_CANVAS_HISTORY_DEPTH),
      present: next,
      future: nextFuture,
    },
    snapshot: next,
  }
}
