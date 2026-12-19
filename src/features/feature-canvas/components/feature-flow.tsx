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
  getFeaturePriorityLabel,
  getVisibleHierarchyProjection,
  getVisibleSubfeatureGroups,
} from '../domain/hierarchy-selectors'
import { MAX_CAPABILITY_BEHAVIOR_PREVIEW } from '../domain/hierarchy-schema'
import type { CanvasToolMode } from '../store/feature-canvas-store'
import { CanvasZoomControls, MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from './canvas-zoom-controls'
import { FloatingTools } from './floating-tools'
import { ReactFlowAdaptiveGridBackground } from './react-flow-adaptive-grid-background'
import { FeatureCanvasNode } from './nodes/feature-node'
import { ModuleCanvasNode } from './nodes/module-node'
import { ProjectCanvasNode } from './nodes/project-node'

const NODE_TYPES = {
  project: ProjectCanvasNode,
  module: ModuleCanvasNode,
  feature: FeatureCanvasNode,
} as const

export interface FeatureFlowProps {
  nodes: readonly FeatureHierarchyNode[]
  positions: Record<string, NodePosition>
  collapsedIds: readonly string[]
  selectedNodeIds: readonly string[]
  toolMode: CanvasToolMode
  fitViewNonce: number
  viewport?: ViewportState | null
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
  toolMode,
  fitViewNonce,
  viewport,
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

  const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds])
  const collapsedSet = useMemo(() => new Set(collapsedIds), [collapsedIds])

  const flowNodes: Node[] = useMemo(() => {
    const visibleNodes = visibleProjection.visibleNodes
    // Shared projection (R38.36.5 §8): same grouping/visibility rules as Task Canvas.
    const subfeaturesByFeature = new Map(
      getVisibleSubfeatureGroups(nodes, collapsedIds).map((group) => [
        group.featureId,
        group.subfeatures,
      ]),
    )

    const result: Node[] = []
    for (const node of visibleNodes) {
      if (node.kind === 'subfeature') {
        continue
      }
      const pos = positions[node.id] ?? { x: 0, y: 0 }
      const branchCounts = computeNodeBranchCounts(nodes, node.id)
      const isSelected = selectedSet.has(node.id)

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
            capabilityCount: branchCounts.featureCount,
            isCollapsed: collapsedSet.has(node.id),
            isSelected,
            onToggleCollapse,
          },
        })
        continue
      }

      const isCollapsed = collapsedSet.has(node.id)
      const group = subfeaturesByFeature.get(node.id) ?? []
      const behaviors = isCollapsed
        ? []
        : group.map((sub) => ({ id: sub.id, title: sub.title, priority: sub.priority }))
      const selectedBehaviorId =
        selectedNodeIds.find((id) => group.some((sub) => sub.id === id)) ?? null
      result.push({
        id: node.id,
        type: 'feature',
        position: pos,
        selected: isSelected,
        data: {
          nodeId: node.id,
          title: node.title,
          priority: node.priority,
          behaviorCount: branchCounts.subfeatureCount,
          behaviors: behaviors.slice(0, MAX_CAPABILITY_BEHAVIOR_PREVIEW),
          hasMoreBehaviors: behaviors.length > MAX_CAPABILITY_BEHAVIOR_PREVIEW,
          isCollapsed,
          isSelected,
          selectedBehaviorId,
          onToggleCollapse,
          onSelectBehavior: (behaviorId: string) => onSelectNodes([behaviorId], true),
          onViewAllBehaviors: (featureId: string) => setViewAllFeatureId(featureId),
        },
      })
    }
    return result
  }, [
    visibleProjection.visibleNodes,
    positions,
    nodes,
    selectedSet,
    selectedNodeIds,
    counts.moduleCount,
    counts.featureCount,
    collapsedIds,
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
        type: 'straight',
        selectable: false,
        focusable: false,
        style: {
          stroke: 'var(--canvas-edge)',
          strokeWidth: 1.5,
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

  // Restore the saved viewport or fit the hierarchy on first mount. Large
  // graphs focus the first area branch instead of zooming out to unreadable
  // bounds; Fit to view remains an explicit control.
  useEffect(() => {
    if (!didInitialFitRef.current && flowNodes.length > 0) {
      didInitialFitRef.current = true
      const timer = window.setTimeout(() => {
        if (viewport) {
          setZoom(viewport.zoom)
          void reactFlow.setViewport(viewport)
        } else if (flowNodes.length > 12) {
          const firstModule = visibleProjection.visibleNodes.find((node) => node.kind === 'module')
          const focusIds = new Set<string>()
          if (firstModule) {
            focusIds.add(firstModule.id)
            for (const node of visibleProjection.visibleNodes) {
              if (node.parentId === firstModule.id) focusIds.add(node.id)
            }
            const root = visibleProjection.visibleNodes.find((node) => node.kind === 'project')
            if (root) focusIds.add(root.id)
          }
          const focusNodes = flowNodes.filter((node) => focusIds.has(node.id))
          void reactFlow.fitView({
            nodes: focusNodes.length > 0 ? focusNodes : undefined,
            padding: 0.2,
            minZoom: 0.65,
            maxZoom: 1,
            duration: 150,
          })
        } else {
          void reactFlow.fitView({ padding: 0.2, minZoom: 0.65, maxZoom: 1, duration: 150 })
        }
      }, 30)
      return () => window.clearTimeout(timer)
    }
    return undefined
    // Initial mount only; later viewport edits must not reset the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const handleNodeClick: NodeMouseHandler = useCallback(
    (event, node) => {
      const canonicalId = node.id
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
    [onSelectNodes, selectedNodeIds, selectedSet],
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
          const nextIds = [...new Set(rfSelected.map((n) => n.id))]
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
        <ReactFlowAdaptiveGridBackground />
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

      {/* Bottom Zoom Controls — centered on the full workspace so the right
          inspector never shifts the camera controls. */}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 -translate-x-1/2">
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
                Behaviors of{' '}
                {nodes.find((node) => node.id === viewAllFeatureId)?.title ?? 'capability'}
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
                      {getFeaturePriorityLabel(subfeature.priority)}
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
