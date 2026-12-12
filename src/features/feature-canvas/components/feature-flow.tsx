import '@xyflow/react/dist/style.css'
import {
  type Edge,
  MiniMap,
  type Node,
  type NodeMouseHandler,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useTheme } from '@/lib/theme'
import {
  type FeatureHierarchyNode,
  type NodePosition,
  type ViewportState,
} from '../domain/hierarchy-schema'
import {
  computeHierarchyCounts,
  computeNodeBranchCounts,
  getVisibleHierarchyProjection,
  searchHierarchyNodes,
} from '../domain/hierarchy-selectors'
import {
  MAX_CONTAINER_PREVIEW_TASKS,
  measureSubfeaturesContainer,
  subfeaturesContainerNodeId,
} from '../layout/elk-layout'
import type { CanvasToolMode } from '../store/feature-canvas-store'
import { CanvasZoomControls, MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from './canvas-zoom-controls'
import { FloatingTools } from './floating-tools'
import { FeatureCanvasNode } from './nodes/feature-node'
import { ModuleCanvasNode } from './nodes/module-node'
import { ProjectCanvasNode } from './nodes/project-node'
import { SubfeaturesContainerNode } from './nodes/subfeatures-container-node'

const NODE_TYPES = {
  project: ProjectCanvasNode,
  module: ModuleCanvasNode,
  feature: FeatureCanvasNode,
  'subfeatures-container': SubfeaturesContainerNode,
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
  onSelectNodes: (nodeIds: string[], openInspector?: boolean) => void
  onToggleCollapse: (nodeId: string) => void
  onChangeToolMode: (mode: CanvasToolMode) => void
  onViewportChange: (viewport: ViewportState) => void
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
  onSelectNodes,
  onToggleCollapse,
  onChangeToolMode,
  onViewportChange,
  onEscapeShortcut,
}: FeatureFlowProps) {
  const reactFlow = useReactFlow()
  const { resolvedTheme } = useTheme()
  const [zoom, setZoom] = useState(1)
  const [spacePressed, setSpacePressed] = useState(false)
  const [viewAllFeatureId, setViewAllFeatureId] = useState<string | null>(null)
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
    const visibleNodes = visibleProjection.visibleNodes
    const subfeaturesByFeature = new Map<string, FeatureHierarchyNode[]>()
    for (const node of visibleNodes) {
      if (node.kind === 'subfeature' && node.parentId) {
        const group = subfeaturesByFeature.get(node.parentId) ?? []
        group.push(node)
        subfeaturesByFeature.set(node.parentId, group)
      }
    }
    for (const group of subfeaturesByFeature.values()) {
      group.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    }

    const result: Node[] = []
    for (const node of visibleNodes) {
      if (node.kind === 'subfeature') {
        continue
      }
      const pos = positions[node.id] ?? { x: 0, y: 0 }
      const branchCounts = computeNodeBranchCounts(nodes, node.id)
      const isSelected = selectedSet.has(node.id)
      const isSearchMatch = searchMatchIds.has(node.id)

      if (node.kind === 'project') {
        result.push({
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
          },
        })
        continue
      }

      if (node.kind === 'module') {
        result.push({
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
          },
        })
        continue
      }

      result.push({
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
        },
      })

      const group = subfeaturesByFeature.get(node.id) ?? []
      if (group.length > 0) {
        const containerId = subfeaturesContainerNodeId(node.id)
        const dimensions = measureSubfeaturesContainer(group.length)
        const selectedSubfeatureId =
          selectedNodeIds.find((id) => group.some((sub) => sub.id === id)) ?? null
        result.push({
          id: containerId,
          type: 'subfeatures-container',
          position: positions[containerId] ?? { x: pos.x + 256, y: pos.y },
          width: dimensions.width,
          height: dimensions.height,
          selected: false,
          data: {
            containerId,
            featureId: node.id,
            featureTitle: node.title,
            previewSubfeatures: group
              .slice(0, MAX_CONTAINER_PREVIEW_TASKS)
              .map((sub) => ({ id: sub.id, title: sub.title, priority: sub.priority })),
            totalCount: group.length,
            hasMore: group.length > MAX_CONTAINER_PREVIEW_TASKS,
            isSelected: selectedSubfeatureId !== null,
            selectedSubfeatureId,
            onInspectSubfeature: (subfeatureId: string) => onSelectNodes([subfeatureId], true),
            onViewAllSubfeatures: () => setViewAllFeatureId(node.id),
          },
        })
      }
    }
    return result
  }, [
    visibleProjection.visibleNodes,
    positions,
    nodes,
    selectedSet,
    selectedNodeIds,
    searchMatchIds,
    counts.moduleCount,
    counts.featureCount,
    collapsedSet,
    onToggleCollapse,
    onSelectNodes,
  ])

  const flowEdges: Edge[] = useMemo(() => {
    const kindById = new Map<string, string>()
    for (const node of visibleProjection.visibleNodes) {
      kindById.set(node.id, node.kind)
    }
    const result: Edge[] = []
    for (const edge of visibleProjection.edges) {
      if (kindById.get(edge.target) === 'subfeature') {
        continue
      }
      result.push({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'default',
        selectable: false,
        focusable: false,
        style: {
          stroke: 'var(--canvas-edge)',
          strokeWidth: 1.5,
        },
      })
    }
    for (const node of visibleProjection.visibleNodes) {
      if (node.kind !== 'feature') {
        continue
      }
      const hasVisibleSubfeatures = visibleProjection.visibleNodes.some(
        (candidate) => candidate.kind === 'subfeature' && candidate.parentId === node.id,
      )
      if (!hasVisibleSubfeatures) {
        continue
      }
      const containerId = subfeaturesContainerNodeId(node.id)
      result.push({
        id: `e_${node.id}__${containerId}`,
        source: node.id,
        target: containerId,
        type: 'default',
        selectable: false,
        focusable: false,
        style: {
          stroke: 'var(--canvas-edge)',
          strokeWidth: 1.5,
          strokeDasharray: '5 5',
          opacity: 0.65,
        },
      })
    }
    return result
  }, [visibleProjection.visibleNodes, visibleProjection.edges])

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
      if (isEditableTarget(event.target)) {
        return
      }

      const isMod = event.metaKey || event.ctrlKey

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
  }, [onChangeToolMode, onEscapeShortcut])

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

  // Search focus request. Canonical subfeatures render inside their grouped
  // container, so a focus request for one fits the container instead.
  useEffect(() => {
    if (!focusNodeRequest) {
      return undefined
    }
    const target = nodes.find((node) => node.id === focusNodeRequest.nodeId)
    const fitNodeId =
      target?.kind === 'subfeature' && target.parentId
        ? subfeaturesContainerNodeId(target.parentId)
        : focusNodeRequest.nodeId
    const timer = window.setTimeout(() => {
      void reactFlow.fitView({
        nodes: [{ id: fitNodeId }],
        padding: 0.45,
        maxZoom: 1.05,
        duration: 240,
      })
    }, 30)
    return () => window.clearTimeout(timer)
  }, [focusNodeRequest, nodes, reactFlow])

  const resolveCanonicalSelectionId = useCallback((node: Node): string => {
    const data: unknown = node.data
    if (
      node.type === 'subfeatures-container' &&
      data !== null &&
      typeof data === 'object' &&
      'featureId' in data &&
      typeof data.featureId === 'string'
    ) {
      return data.featureId
    }
    return node.id
  }, [])

  const handleNodeClick: NodeMouseHandler = useCallback(
    (event, node) => {
      const canonicalId = resolveCanonicalSelectionId(node)
      if (event.shiftKey || event.metaKey || event.ctrlKey) {
        const exists = selectedSet.has(canonicalId)
        const nextIds = exists
          ? selectedNodeIds.filter((id) => id !== canonicalId)
          : [...selectedNodeIds, canonicalId]
        onSelectNodes(nextIds, true)
      } else {
        onSelectNodes([canonicalId], true)
      }
    },
    [onSelectNodes, resolveCanonicalSelectionId, selectedNodeIds, selectedSet],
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
      className="feature-canvas-surface relative h-full w-full overflow-hidden"
    >
      <div className="feature-canvas-dot-grid" aria-hidden="true" />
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
        onPaneClick={() => onSelectNodes([], false)}
        onSelectionChange={({ nodes: rfSelected }) => {
          const nextIds = [...new Set(rfSelected.map((n) => resolveCanonicalSelectionId(n)))]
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
        <MiniMap
          pannable
          zoomable
          bgColor="var(--feature-minimap-bg)"
          maskColor="var(--feature-minimap-mask)"
          maskStrokeColor="var(--feature-minimap-mask-stroke)"
          maskStrokeWidth={1}
          nodeStrokeColor={(node) =>
            selectedSet.has(node.id) ? 'var(--accent)' : 'var(--feature-minimap-node-stroke)'
          }
          nodeBorderRadius={4}
          style={{
            width: 180,
            height: 110,
            backgroundColor: 'var(--feature-minimap-bg)',
            border: '1px solid var(--feature-minimap-border)',
            borderRadius: '10px',
            overflow: 'hidden',
          }}
          nodeColor={(node) =>
            selectedSet.has(node.id) ? 'var(--accent)' : 'var(--feature-minimap-node)'
          }
          className="hidden sm:block"
        />
      </ReactFlow>

      {/* Left Floating Tools */}
      <div className="pointer-events-none absolute top-4 left-4 z-20">
        <div className="pointer-events-auto">
          <FloatingTools
            toolMode={isPanMode ? 'pan' : 'select'}
            onChangeToolMode={onChangeToolMode}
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

      {viewAllFeatureId ? (
        <Dialog
          open={viewAllFeatureId !== null}
          onOpenChange={(open) => {
            if (!open) {
              setViewAllFeatureId(null)
            }
          }}
        >
          <DialogContent className="max-w-[480px]">
            <DialogHeader>
              <DialogTitle>
                Subfeatures of{' '}
                {nodes.find((node) => node.id === viewAllFeatureId)?.title ?? 'feature'}
              </DialogTitle>
            </DialogHeader>
            <div className="max-h-[50vh] space-y-1 overflow-y-auto">
              {nodes
                .filter((node) => node.kind === 'subfeature' && node.parentId === viewAllFeatureId)
                .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
                .map((subfeature) => (
                  <button
                    key={subfeature.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-2 text-left text-[12px] text-foreground-secondary hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
                    onClick={() => {
                      setViewAllFeatureId(null)
                      onSelectNodes([subfeature.id], true)
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate">{subfeature.title}</span>
                    <span className="shrink-0 text-[10px] text-foreground-muted">
                      {subfeature.priority ?? 'Not set'}
                    </span>
                  </button>
                ))}
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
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
