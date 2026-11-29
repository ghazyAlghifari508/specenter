import { create } from 'zustand'
import { commandCommitPositions } from '../domain/hierarchy-commands'
import type {
  NodePosition,
  ProjectFeatureCanvasState,
  ViewportState,
} from '../domain/hierarchy-schema'
import {
  type CanvasHistoryState,
  createInitialHistory,
  pushHistorySnapshot,
  stepRedoHistory,
  stepUndoHistory,
} from './canvas-history'

export type CanvasToolMode = 'select' | 'pan'
export type CanvasSaveStatus = 'saved' | 'saving' | 'dirty' | 'error'
export type CanvasLayoutStatus = 'idle' | 'running' | 'error'

export interface DropTargetFeedback {
  nodeId: string
  valid: boolean
  reason?: string
}

interface FeatureCanvasStoreState {
  projectId: string | null
  canvasState: ProjectFeatureCanvasState | null
  history: CanvasHistoryState
  selectedNodeIds: string[]
  inspectorOpen: boolean
  inspectorDirty: boolean
  toolMode: CanvasToolMode
  saveStatus: CanvasSaveStatus
  saveErrorMessage: string | null
  lastSavedAt: string | null
  searchQuery: string
  layoutStatus: CanvasLayoutStatus
  layoutOperationId: number
  dropTargetHighlight: DropTargetFeedback | null

  initializeProjectCanvas: (projectId: string, state: ProjectFeatureCanvasState) => void
  applyCanvasState: (
    nextState: ProjectFeatureCanvasState,
    options?: { recordHistory?: boolean; markDirty?: boolean },
  ) => void
  commitDragPositions: (updatedPositions: Record<string, NodePosition>) => boolean
  beginAutoLayout: () => number
  applyAutoLayoutResult: (
    operationId: number,
    expectedRevision: string,
    positions: Record<string, NodePosition>,
  ) => boolean
  failAutoLayout: (operationId: number) => void
  undo: () => boolean
  redo: () => boolean
  toggleCollapseNode: (nodeId: string) => void
  expandNodes: (nodeIds: readonly string[]) => void
  setSelection: (nodeIds: string[], options?: { openInspector?: boolean }) => void
  clearSelection: () => void
  setInspectorOpen: (open: boolean) => void
  setInspectorDirty: (dirty: boolean) => void
  setToolMode: (mode: CanvasToolMode) => void
  setViewport: (viewport: ViewportState) => void
  setSearchQuery: (query: string) => void
  setDropTargetHighlight: (highlight: DropTargetFeedback | null) => void
  markSaving: () => void
  markSaved: (savedAt?: string) => void
  markSaveError: (message: string) => void
  resetCanvasStore: () => void
}

function pruneValidNodeIds(
  ids: readonly string[],
  nodes: ProjectFeatureCanvasState['nodes'],
): string[] {
  const validSet = new Set(nodes.map((node) => node.id))
  return ids.filter((id) => validSet.has(id))
}

const INITIAL_STORE_STATE = {
  projectId: null,
  canvasState: null,
  history: createInitialHistory(null),
  selectedNodeIds: [] as string[],
  inspectorOpen: false,
  inspectorDirty: false,
  toolMode: 'select' as CanvasToolMode,
  saveStatus: 'saved' as CanvasSaveStatus,
  saveErrorMessage: null,
  lastSavedAt: null,
  searchQuery: '',
  layoutStatus: 'idle' as CanvasLayoutStatus,
  layoutOperationId: 0,
  dropTargetHighlight: null,
}

export const useFeatureCanvasStore = create<FeatureCanvasStoreState>((set, get) => ({
  ...INITIAL_STORE_STATE,

  initializeProjectCanvas(projectId, state) {
    set({
      ...INITIAL_STORE_STATE,
      projectId,
      canvasState: state,
      history: createInitialHistory(state),
      lastSavedAt: state.updatedAt,
    })
  },

  applyCanvasState(nextState, options = {}) {
    const recordHistory = options.recordHistory ?? true
    const markDirty = options.markDirty ?? true
    const current = get()

    const nextSelected = pruneValidNodeIds(current.selectedNodeIds, nextState.nodes)
    const nextCollapsed = pruneValidNodeIds(nextState.collapsedIds, nextState.nodes)
    const normalizedNextState: ProjectFeatureCanvasState =
      nextCollapsed.length === nextState.collapsedIds.length
        ? nextState
        : { ...nextState, collapsedIds: nextCollapsed }

    set({
      canvasState: normalizedNextState,
      history: recordHistory
        ? pushHistorySnapshot(current.history, normalizedNextState)
        : current.history,
      selectedNodeIds: nextSelected,
      inspectorOpen: nextSelected.length > 0 ? current.inspectorOpen : false,
      saveStatus: markDirty ? 'dirty' : current.saveStatus,
      saveErrorMessage: markDirty ? null : current.saveErrorMessage,
    })
  },

  commitDragPositions(updatedPositions) {
    const current = get().canvasState
    if (!current) {
      return false
    }

    let moved = false
    for (const [id, nextPos] of Object.entries(updatedPositions)) {
      const prevPos = current.positions[id]
      if (
        !prevPos ||
        Math.abs(prevPos.x - nextPos.x) > 0.5 ||
        Math.abs(prevPos.y - nextPos.y) > 0.5
      ) {
        moved = true
        break
      }
    }

    if (!moved) {
      return false
    }

    const nextState = commandCommitPositions(current, updatedPositions)
    get().applyCanvasState(nextState, { recordHistory: true, markDirty: true })
    return true
  },

  beginAutoLayout() {
    const nextId = get().layoutOperationId + 1
    set({
      layoutStatus: 'running',
      layoutOperationId: nextId,
    })
    return nextId
  },

  applyAutoLayoutResult(operationId, expectedRevision, positions) {
    const current = get()
    if (
      operationId !== current.layoutOperationId ||
      !current.canvasState ||
      current.canvasState.hierarchyRevision !== expectedRevision
    ) {
      return false
    }

    const nextState = commandCommitPositions(current.canvasState, positions)
    set({
      canvasState: nextState,
      history: pushHistorySnapshot(current.history, nextState),
      layoutStatus: 'idle',
      saveStatus: 'dirty',
      saveErrorMessage: null,
    })
    return true
  },

  failAutoLayout(operationId) {
    if (get().layoutOperationId !== operationId) {
      return
    }
    set({ layoutStatus: 'error' })
  },

  undo() {
    const current = get()
    if (!current.canvasState) {
      return false
    }

    const { history, snapshot } = stepUndoHistory(current.history)
    if (!snapshot) {
      return false
    }

    const nextCollapsed = pruneValidNodeIds(current.canvasState.collapsedIds, snapshot.nodes)
    const nextSelected = pruneValidNodeIds(current.selectedNodeIds, snapshot.nodes)

    const restored: ProjectFeatureCanvasState = {
      ...current.canvasState,
      nodes: snapshot.nodes,
      positions: snapshot.positions,
      hierarchyRevision: snapshot.hierarchyRevision,
      collapsedIds: nextCollapsed,
      updatedAt: new Date().toISOString(),
    }

    set({
      canvasState: restored,
      history,
      selectedNodeIds: nextSelected,
      inspectorOpen: nextSelected.length > 0 ? current.inspectorOpen : false,
      inspectorDirty: false,
      saveStatus: 'dirty',
      saveErrorMessage: null,
    })
    return true
  },

  redo() {
    const current = get()
    if (!current.canvasState) {
      return false
    }

    const { history, snapshot } = stepRedoHistory(current.history)
    if (!snapshot) {
      return false
    }

    const nextCollapsed = pruneValidNodeIds(current.canvasState.collapsedIds, snapshot.nodes)
    const nextSelected = pruneValidNodeIds(current.selectedNodeIds, snapshot.nodes)

    const restored: ProjectFeatureCanvasState = {
      ...current.canvasState,
      nodes: snapshot.nodes,
      positions: snapshot.positions,
      hierarchyRevision: snapshot.hierarchyRevision,
      collapsedIds: nextCollapsed,
      updatedAt: new Date().toISOString(),
    }

    set({
      canvasState: restored,
      history,
      selectedNodeIds: nextSelected,
      inspectorOpen: nextSelected.length > 0 ? current.inspectorOpen : false,
      inspectorDirty: false,
      saveStatus: 'dirty',
      saveErrorMessage: null,
    })
    return true
  },

  toggleCollapseNode(nodeId) {
    const current = get().canvasState
    if (!current) {
      return
    }

    const isCollapsed = current.collapsedIds.includes(nodeId)
    const nextCollapsed = isCollapsed
      ? current.collapsedIds.filter((id) => id !== nodeId)
      : [...current.collapsedIds, nodeId]

    set({
      canvasState: {
        ...current,
        collapsedIds: nextCollapsed,
        updatedAt: new Date().toISOString(),
      },
      saveStatus: 'dirty',
    })
  },

  expandNodes(nodeIds) {
    const current = get().canvasState
    if (!current || nodeIds.length === 0) {
      return
    }

    const expandSet = new Set(nodeIds)
    const nextCollapsed = current.collapsedIds.filter((id) => !expandSet.has(id))
    if (nextCollapsed.length === current.collapsedIds.length) {
      return
    }

    set({
      canvasState: {
        ...current,
        collapsedIds: nextCollapsed,
        updatedAt: new Date().toISOString(),
      },
      saveStatus: 'dirty',
    })
  },

  setSelection(nodeIds, options = {}) {
    const unique = Array.from(new Set(nodeIds))
    set((state) => ({
      selectedNodeIds: unique,
      inspectorOpen:
        options.openInspector !== undefined
          ? options.openInspector
          : unique.length > 0
            ? state.inspectorOpen
            : false,
    }))
  },

  clearSelection() {
    set({
      selectedNodeIds: [],
      inspectorOpen: false,
      inspectorDirty: false,
    })
  },

  setInspectorOpen(open) {
    set({ inspectorOpen: open })
  },

  setInspectorDirty(dirty) {
    set({ inspectorDirty: dirty })
  },

  setToolMode(mode) {
    set({ toolMode: mode })
  },

  setViewport(viewport) {
    const current = get().canvasState
    if (!current) {
      return
    }
    set({
      canvasState: {
        ...current,
        viewport,
      },
    })
  },

  setSearchQuery(query) {
    set({ searchQuery: query })
  },

  setDropTargetHighlight(highlight) {
    set({ dropTargetHighlight: highlight })
  },

  markSaving() {
    set({ saveStatus: 'saving', saveErrorMessage: null })
  },

  markSaved(savedAt) {
    set({
      saveStatus: 'saved',
      saveErrorMessage: null,
      lastSavedAt: savedAt ?? new Date().toISOString(),
    })
  },

  markSaveError(message) {
    set({
      saveStatus: 'error',
      saveErrorMessage: message,
    })
  },

  resetCanvasStore() {
    set({ ...INITIAL_STORE_STATE })
  },
}))
