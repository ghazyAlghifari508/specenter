import '@xyflow/react/dist/style.css'
import {
  Background,
  BackgroundVariant,
  type Edge,
  MiniMap,
  type Node,
  type NodeMouseHandler,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTheme } from '@/lib/theme'
import {
  type FeatureHierarchyNode,
  type FeatureNodeKind,
  type NodePosition,
  type ViewportState,
} from '../domain/hierarchy-schema'
import {
  computeHierarchyCounts,
  computeNodeBranchCounts,
  getVisibleHierarchyProjection,
  searchHierarchyNodes,
} from '../domain/hierarchy-selectors'
import type { CanvasToolMode } from '../store/feature-canvas-store'
import { CanvasZoomControls, MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from './canvas-zoom-controls'
import { FloatingTools } from './floating-tools'
import { FeatureCanvasNode } from './nodes/feature-node'
import { ModuleCanvasNode } from './nodes/module-node'
import { ProjectCanvasNode } from './nodes/project-node'
import { SubfeatureCanvasNode } from './nodes/subfeature-node'

const NODE_TYPES = {
  project: ProjectCanvasNode,
  module: ModuleCanvasNode,
  feature: FeatureCanvasNode,
  subfeature: SubfeatureCanvasNode,
} as const

export interface FeatureFlowProps {
  nodes: readonly FeatureHierarchyNode[]
  positions: Record<string, NodePosition>
  collapsedIds: readonly string[]
  selectedNodeIds: readonly string[]
  searchQuery: string
  toolMode: CanvasToolMode
  focusNodeRequest: { nodeId: string; nonce: number } | null
  fitViewNonce: number
  isModalOpen: boolean
  onSelectNodes: (nodeIds: string[], openInspector?: boolean) => void
  onToggleCollapse: (nodeId: string) => void
  onChangeToolMode: (mode: CanvasToolMode) => void
  onTriggerAddNode: (kind: Exclude<FeatureNodeKind, 'project'>) => void
  onOpenNodeContextMenu: (nodeId: string, anchor: { x: number; y: number }) => void
  onViewportChange: (viewport: ViewportState) => void
  onUndo: () => void
  onRedo: () => void
  onRequestDeleteSelection: () => void
  onEscapeShortcut: () => void
}

function FeatureFlowCanvasInner({
  nodes,
  positions,
  collapsedIds,
  selectedNodeIds,
  searchQuery,
  toolMode,
  focusNodeRequest,
  fitViewNonce,
  isModalOpen,
  onSelectNodes,
  onToggleCollapse,
  onChangeToolMode,
  onTriggerAddNode,
  onOpenNodeContextMenu,
  onViewportChange,
  onUndo,
  onRedo,
  onRequestDeleteSelection,
  onEscapeShortcut,
}: FeatureFlowProps) {
  const reactFlow = useReactFlow()
  const { resolvedTheme } = useTheme()
  const [zoom, setZoom] = useState(1)
  const [spacePressed, setSpacePressed] = useState(false)
  const didInitialFitRef = useRef(false)

  const counts = useMemo(() => computeHierarchyCounts(nodes), [nodes])
  const visibleProjection = useMemo(
    () => getVisibleHierarchyProjection(nodes, collapsedIds),
    [nodes, collapsedIds],
  )
  const searchMatchIds = useMemo(() => {
    if (searchQuery.trim().length === 0) {
      return new Set<string>()
    }
    return new Set(searchHierarchyNodes(nodes, searchQuery).map((r) => r.node.id))
  }, [nodes, searchQuery])

  const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds])
  const collapsedSet = useMemo(() => new Set(collapsedIds), [collapsedIds])

  const flowNodes: Node[] = useMemo(() => {
    return visibleProjection.visibleNodes.map((node) => {
      const pos = positions[node.id] ?? { x: 0, y: 0 }
      const branchCounts = computeNodeBranchCounts(nodes, node.id)
      const isSelected = selectedSet.has(node.id)
      const isSearchMatch = searchMatchIds.has(node.id)

      if (node.kind === 'project') {
        return {
          id: node.id,
          type: 'project',
          position: pos,
          selected: isSelected,
          data: {
            nodeId: node.id,
            title: node.title,
            moduleCount: counts.moduleCount,
            featureCount: counts.featureCount,
            isSelected,
            isSearchMatch,
            onOpenActions: onOpenNodeContextMenu,
          },
        }
      }

      if (node.kind === 'module') {
        return {
          id: node.id,
          type: 'module',
          position: pos,
          selected: isSelected,
          data: {
            nodeId: node.id,
            title: node.title,
            featureCount: branchCounts.featureCount,
            subfeatureCount: branchCounts.subfeatureCount,
            isCollapsed: collapsedSet.has(node.id),
            isSelected,
            isSearchMatch,
            onToggleCollapse,
            onOpenActions: onOpenNodeContextMenu,
          },
        }
      }

      if (node.kind === 'feature') {
        return {
          id: node.id,
          type: 'feature',
          position: pos,
          selected: isSelected,
          data: {
            nodeId: node.id,
            title: node.title,
            priority: node.priority,
            subfeatureCount: branchCounts.subfeatureCount,
            isCollapsed: collapsedSet.has(node.id),
            isSelected,
            isSearchMatch,
            onToggleCollapse,
            onOpenActions: onOpenNodeContextMenu,
          },
        }
      }

      return {
        id: node.id,
        type: 'subfeature',
        position: pos,
        selected: isSelected,
        data: {
          nodeId: node.id,
          title: node.title,
          priority: node.priority,
          isSelected,
          isSearchMatch,
          onOpenActions: onOpenNodeContextMenu,
        },
      }
    })
  }, [
    visibleProjection.visibleNodes,
    positions,
    nodes,
    selectedSet,
    searchMatchIds,
    counts.moduleCount,
    counts.featureCount,
    collapsedSet,
    onOpenNodeContextMenu,
    onToggleCollapse,
  ])

  const kindById = useMemo(() => {
    const map = new Map<string, FeatureHierarchyNode['kind']>()
    for (const node of visibleProjection.visibleNodes) {
      map.set(node.id, node.kind)
    }
    return map
  }, [visibleProjection.visibleNodes])

  const flowEdges: Edge[] = useMemo(() => {
    return visibleProjection.edges.map((edge) => {
      const isRootEdge = kindById.get(edge.source) === 'project'
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: isRootEdge ? 'bezier' : 'straight',
        selectable: false,
        focusable: false,
        style: {
          stroke: 'var(--canvas-edge)',
          strokeWidth: 1.5,
        },
      }
    })
  }, [visibleProjection.edges, kindById])

  // Trackpad/gesture & Space-pan lifecycle with blur cleanup
  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) {
        return false
      }
      const tag = target.tagName
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable ||
        Boolean(target.closest('[role="dialog"], [role="alertdialog"]'))
      )
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (isModalOpen || isEditableTarget(event.target)) {
        return
      }

      const isMod = event.metaKey || event.ctrlKey
      if (isMod && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) {
          onRedo()
        } else {
          onUndo()
        }
        return
      }

      if (isMod && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        onRedo()
        return
      }

      if (event.code === 'Space' && !event.repeat) {
        setSpacePressed(true)
        return
      }

      if (!isMod && event.key.toLowerCase() === 'v') {
        onChangeToolMode('select')
        return
      }

      if (!isMod && event.key.toLowerCase() === 'h') {
        onChangeToolMode('pan')
        return
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedNodeIds.length > 0) {
          event.preventDefault()
          onRequestDeleteSelection()
        }
        return
      }

      if (event.key === 'Escape') {
        onEscapeShortcut()
      }
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.code === 'Space') {
        setSpacePressed(false)
      }
    }

    function handleWindowBlur() {
      setSpacePressed(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleWindowBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleWindowBlur)
    }
  }, [
    isModalOpen,
    onChangeToolMode,
    onEscapeShortcut,
    onRedo,
    onRequestDeleteSelection,
    onUndo,
    selectedNodeIds.length,
  ])

  // Initial fitView
  useEffect(() => {
    if (!didInitialFitRef.current && flowNodes.length > 0) {
      didInitialFitRef.current = true
      const timer = window.setTimeout(() => {
        void reactFlow.fitView({ padding: 0.2, maxZoom: 1, duration: 150 })
      }, 30)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [flowNodes.length, reactFlow])

  useEffect(() => {
    if (fitViewNonce > 0) {
      const timer = window.setTimeout(() => {
        void reactFlow.fitView({ padding: 0.2, maxZoom: 1, duration: 240 })
      }, 20)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [fitViewNonce, reactFlow])

  // Search focus request
  useEffect(() => {
    if (!focusNodeRequest) {
      return undefined
    }
    const timer = window.setTimeout(() => {
      void reactFlow.fitView({
        nodes: [{ id: focusNodeRequest.nodeId }],
        padding: 0.45,
        maxZoom: 1.05,
        duration: 240,
      })
    }, 30)
    return () => window.clearTimeout(timer)
  }, [focusNodeRequest, reactFlow])

  const handleNodeClick: NodeMouseHandler = useCallback(
    (event, node) => {
      if (event.shiftKey || event.metaKey || event.ctrlKey) {
        const exists = selectedSet.has(node.id)
        const nextIds = exists
          ? selectedNodeIds.filter((id) => id !== node.id)
          : [...selectedNodeIds, node.id]
        onSelectNodes(nextIds, true)
      } else {
        onSelectNodes([node.id], true)
      }
    },
    [onSelectNodes, selectedNodeIds, selectedSet],
  )

  const handleNodeContextMenu: NodeMouseHandler = useCallback(
    (event, node) => {
      event.preventDefault()
      onSelectNodes([node.id], false)
      onOpenNodeContextMenu(node.id, { x: event.clientX, y: event.clientY })
    },
    [onOpenNodeContextMenu, onSelectNodes],
  )

  const handleZoomIn = useCallback(() => {
    const nextZoom = Math.min(MAX_CANVAS_ZOOM, Number((zoom + 0.15).toFixed(2)))
    setZoom(nextZoom)
    void reactFlow.zoomTo(nextZoom, { duration: 150 })
  }, [reactFlow, zoom])

  const handleZoomOut = useCallback(() => {
    const nextZoom = Math.max(MIN_CANVAS_ZOOM, Number((zoom - 0.15).toFixed(2)))
    setZoom(nextZoom)
    void reactFlow.zoomTo(nextZoom, { duration: 150 })
  }, [reactFlow, zoom])

  const handleSelectZoomPreset = useCallback(
    (preset: number) => {
      const clamped = Math.max(MIN_CANVAS_ZOOM, Math.min(MAX_CANVAS_ZOOM, preset))
      setZoom(clamped)
      void reactFlow.zoomTo(clamped, { duration: 150 })
    },
    [reactFlow],
  )

  const handleFitToView = useCallback(() => {
    void reactFlow.fitView({ padding: 0.2, maxZoom: 1.2, duration: 220 })
  }, [reactFlow])

  const handleZoomToSelection = useCallback(() => {
    if (selectedNodeIds.length === 0) {
      return
    }
    void reactFlow.fitView({
      nodes: selectedNodeIds.map((id) => ({ id })),
      padding: 0.35,
      maxZoom: 1.25,
      duration: 220,
    })
  }, [reactFlow, selectedNodeIds])

  const isPanMode = toolMode === 'pan' || spacePressed

  return (
    <div
      data-testid="feature-flow-container"
      data-tool-mode={isPanMode ? 'pan' : 'select'}
      className="relative h-full w-full"
    >
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        forceColorMode={resolvedTheme}
        minZoom={MIN_CANVAS_ZOOM}
        maxZoom={MAX_CANVAS_ZOOM}
        panOnScroll={true}
        zoomOnScroll={false}
        zoomOnPinch={true}
        panActivationKeyCode="Space"
        zoomActivationKeyCode={['Control', 'Meta']}
        panOnDrag={isPanMode ? true : [1, 2]}
        selectionOnDrag={!isPanMode}
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        deleteKeyCode={null}
        nodesConnectable={false}
        nodesDraggable={false}
        className="feature-flow"
        proOptions={{ hideAttribution: true }}
        onNodeClick={handleNodeClick}
        onNodeContextMenu={handleNodeContextMenu}
        onPaneClick={() => onSelectNodes([], false)}
        onSelectionChange={({ nodes: rfSelected }) => {
          const nextIds = rfSelected.map((n) => n.id)
          if (
            nextIds.length !== selectedNodeIds.length ||
            nextIds.some((id, idx) => id !== selectedNodeIds[idx])
          ) {
            if (nextIds.length > 0) {
              onSelectNodes(nextIds, true)
            }
          }
        }}
        onMoveEnd={(_event, viewport) => {
          setZoom(viewport.zoom)
          onViewportChange(viewport)
        }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={18}
          size={1.25}
          color="var(--canvas-grid)"
        />
        <MiniMap
          pannable
          zoomable
          style={{
            width: 180,
            height: 110,
            backgroundColor: 'var(--canvas-surface)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
          }}
          nodeColor={(node) =>
            selectedSet.has(node.id) ? 'var(--accent)' : 'var(--canvas-node-border)'
          }
          className="hidden sm:block"
        />
      </ReactFlow>

      {/* Left Floating Tools */}
      <div className="pointer-events-none absolute top-4 left-4 z-20">
        <div className="pointer-events-auto">
          <FloatingTools
            toolMode={isPanMode ? 'pan' : 'select'}
            hasModules={counts.moduleCount > 0}
            hasFeatures={counts.featureCount > 0}
            onChangeToolMode={onChangeToolMode}
            onTriggerAddNode={onTriggerAddNode}
          />
        </div>
      </div>

      {/* Bottom Zoom Controls */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2">
        <div className="pointer-events-auto">
          <CanvasZoomControls
            zoom={zoom}
            hasSelection={selectedNodeIds.length > 0}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onSelectZoomPreset={handleSelectZoomPreset}
            onFitToView={handleFitToView}
            onZoomToSelection={handleZoomToSelection}
          />
        </div>
      </div>
    </div>
  )
}

export function FeatureFlow(props: FeatureFlowProps) {
  return (
    <ReactFlowProvider>
      <FeatureFlowCanvasInner {...props} />
    </ReactFlowProvider>
  )
}
