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
import { buildFeatureMapSkeletonSpec } from '../domain/feature-skeleton'
import { CanvasZoomControls, MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from './canvas-zoom-controls'
import { FloatingTools } from './floating-tools'
import { ReactFlowAdaptiveGridBackground } from './react-flow-adaptive-grid-background'
import { useFeatureCanvasStore } from '../store/feature-canvas-store'
import { FeatureCanvasNode } from './nodes/feature-node'
import { ModuleCanvasNode } from './nodes/module-node'
import { ProjectCanvasNode } from './nodes/project-node'
import { SkeletonCanvasNode } from './nodes/skeleton-node'

const NODE_TYPES = {
  project: ProjectCanvasNode,
  module: ModuleCanvasNode,
  feature: FeatureCanvasNode,
  skeleton: SkeletonCanvasNode,
} as const

// Canvas overlays (topbar + scope tabs) sit above the flow surface. Reserve
// their height when fitting so nodes are never placed underneath them.
const FIT_PADDING = { top: '96px', right: '40px', bottom: '40px', left: '40px' } as const

export interface FeatureFlowProps {
  nodes: readonly FeatureHierarchyNode[]
  positions: Record<string, NodePosition>
  collapsedIds: readonly string[]
  selectedNodeIds: readonly string[]
  fitViewNonce: number
  viewport?: ViewportState | null
  /** Presentation-only placeholder hierarchy; never canonical artifact data. */
  skeleton?: boolean
  onSelectNodes: (nodeIds: string[], openInspector?: boolean) => void
  onToggleCollapse: (nodeId: string) => void
  onViewportChange: (viewport: ViewportState) => void
}

function FeatureFlowCanvasInner({
  nodes,
  positions,
  collapsedIds,
  selectedNodeIds,
  fitViewNonce,
  viewport,
  skeleton = false,
  onSelectNodes,
  onToggleCollapse,
  onViewportChange,
}: FeatureFlowProps) {
  const reactFlow = useReactFlow()
  const { resolvedTheme } = useTheme()
  const toolMode = useFeatureCanvasStore((state) => state.toolMode)
  const setToolMode = useFeatureCanvasStore((state) => state.setToolMode)
  const panMode = toolMode === 'pan'
  const [zoom, setZoom] = useState(1)
  const [viewAllFeatureId, setViewAllFeatureId] = useState<string | null>(null)
  const pendingFitRef = useRef<'initial' | 'accepted' | null>('initial')
  const lastFitNonceRef = useRef(fitViewNonce)

  const counts = useMemo(() => computeHierarchyCounts(nodes), [nodes])
  const visibleProjection = useMemo(
    () => getVisibleHierarchyProjection(nodes, collapsedIds),
    [nodes, collapsedIds],
  )

  const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds])
  const collapsedSet = useMemo(() => new Set(collapsedIds), [collapsedIds])
  const skeletonSpec = useMemo(() => (skeleton ? buildFeatureMapSkeletonSpec() : null), [skeleton])

  const flowNodes: Node[] = useMemo(() => {
    if (skeletonSpec) {
      return skeletonSpec.nodes.map((node) => ({
        id: node.id,
        type: 'skeleton' as const,
        position: node.position,
        draggable: false,
        selectable: false,
        focusable: false,
        data: {
          kind: node.kind,
          width: node.width,
          height: node.height,
        },
      }))
    }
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
    skeletonSpec,
    onToggleCollapse,
    onSelectNodes,
  ])

  const flowEdges: Edge[] = useMemo(() => {
    if (skeletonSpec) {
      return skeletonSpec.edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'default',
        selectable: false,
        focusable: false,
        style: {
          stroke: 'var(--canvas-edge)',
          strokeWidth: 1.5,
          opacity: 0.55,
        },
      }))
    }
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
    return result
  }, [visibleProjection.visibleNodes, visibleProjection.edges, skeletonSpec])

  useEffect(() => {
    if (fitViewNonce === lastFitNonceRef.current) {
      return
    }
    lastFitNonceRef.current = fitViewNonce
    if (fitViewNonce > 0) {
      pendingFitRef.current = 'accepted'
    }
  }, [fitViewNonce])

  // Wait until React Flow's store actually holds and has measured the current
  // nodes before fitting. Fitting earlier uses placeholder dimensions and
  // clips the real graph; store adoption is not a React dependency, so poll
  // briefly instead of relying on a single initialization flag.
  // Large graphs focus the first area branch instead of zooming out to
  // unreadable bounds; Fit to view remains an explicit full-graph control.
  const flowNodesRef = useRef(flowNodes)
  const visibleNodesRef = useRef(visibleProjection.visibleNodes)
  const flowNodeCount = flowNodes.length

  useEffect(() => {
    flowNodesRef.current = flowNodes
  }, [flowNodes])

  useEffect(() => {
    visibleNodesRef.current = visibleProjection.visibleNodes
  }, [visibleProjection.visibleNodes])

  useEffect(() => {
    const mode = pendingFitRef.current
    if (!mode || flowNodeCount === 0) {
      return undefined
    }
    if (mode === 'accepted' && skeleton) {
      return undefined
    }
    let cancelled = false
    let timer = 0
    let attempts = 0
    const currentNodes = flowNodesRef.current
    const flowIds = new Set(currentNodes.map((node) => node.id))
    const applyFit = () => {
      if (cancelled) return
      pendingFitRef.current = null
      if (mode === 'initial' && viewport && !skeleton) {
        setZoom(viewport.zoom)
        void reactFlow.setViewport(viewport)
        return
      }
      if (currentNodes.length > 12) {
        const visibleNodes = visibleNodesRef.current
        const firstModule = visibleNodes.find((node) => node.kind === 'module')
        const focusIds = new Set<string>()
        if (firstModule) {
          focusIds.add(firstModule.id)
          for (const node of visibleNodes) {
            if (node.parentId === firstModule.id) focusIds.add(node.id)
          }
          const root = visibleNodes.find((node) => node.kind === 'project')
          if (root) focusIds.add(root.id)
        }
        const focusNodes = currentNodes.filter((node) => focusIds.has(node.id))
        void reactFlow.fitView({
          nodes: focusNodes.length > 0 ? focusNodes : undefined,
          padding: FIT_PADDING,
          minZoom: 0.65,
          maxZoom: 1,
          duration: 150,
        })
        return
      }
      void reactFlow.fitView({ padding: FIT_PADDING, minZoom: 0.65, maxZoom: 1, duration: 150 })
    }
    const tryFit = () => {
      if (cancelled) return
      const storeNodes = reactFlow.getNodes()
      const ready =
        storeNodes.length === currentNodes.length &&
        storeNodes.every((node) => flowIds.has(node.id))
      if (!ready) {
        attempts += 1
        if (attempts < 60) {
          timer = window.setTimeout(tryFit, 50)
        }
        return
      }
      // Node adoption can precede measurement by a frame. Fit after the
      // ResizeObserver pass, then repeat once to correct any early bounds.
      timer = window.setTimeout(() => {
        applyFit()
        timer = window.setTimeout(applyFit, 250)
      }, 120)
    }
    timer = window.setTimeout(tryFit, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [skeleton, viewport, reactFlow, fitViewNonce, flowNodeCount])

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
    void reactFlow.fitView({ padding: FIT_PADDING, maxZoom: 1.2, duration: 220 })
  }, [reactFlow])

  const handleZoomToSelection = useCallback(() => {
    if (selectedNodeIds.length === 0) {
      return
    }
    void reactFlow.fitView({
      nodes: selectedNodeIds.map((id) => ({ id })),
      padding: FIT_PADDING,
      maxZoom: 1.25,
      duration: 220,
    })
  }, [reactFlow, selectedNodeIds])
  return (
    <div
      data-testid="feature-flow-container"
      data-tool-mode={panMode ? 'pan' : 'select'}
      className={`feature-canvas-surface relative h-full w-full overflow-hidden ${
        panMode ? 'cursor-grab' : ''
      }`}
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
        panOnDrag={panMode ? true : [1, 2]}
        selectionOnDrag={!skeleton && !panMode}
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        deleteKeyCode={null}
        nodesConnectable={false}
        nodesDraggable={false}
        className="feature-flow"
        proOptions={{ hideAttribution: true }}
        onNodeClick={skeleton ? undefined : handleNodeClick}
        onPaneClick={() => {
          if (!skeleton) onSelectNodes([], false)
        }}
        onSelectionChange={({ nodes: rfSelected }) => {
          if (skeleton) return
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
          if (!skeleton) onViewportChange(viewport)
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
            !skeleton && selectedSet.has(node.id) ? 'var(--accent)' : 'var(--feature-minimap-node)'
          }
          className="hidden sm:block"
        />
      </ReactFlow>

      <div className="pointer-events-none absolute top-4 left-4 z-20">
        <div className="pointer-events-auto">
          <FloatingTools toolMode={toolMode} onChangeToolMode={setToolMode} />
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

      {!skeleton && viewAllFeatureId ? (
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
