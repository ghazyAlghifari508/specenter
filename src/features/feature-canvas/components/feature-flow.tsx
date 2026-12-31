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
  NODE_DIMENSIONS_BY_KIND,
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
import { keepMeasuredSize } from './keep-measured-size'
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
  /** True while progressive Scope generation is actively running. */
  isGenerating?: boolean
  /** True to show a single restrained pending area placeholder beside the root. */
  pendingArea?: boolean
  /** Optional subtitle override for the project root (e.g. during progressive generation). */
  rootSubtitle?: string
  onSelectNodes: (nodeIds: string[], openInspector?: boolean) => void
  onToggleCollapse: (nodeId: string) => void
  onViewportChange: (viewport: ViewportState) => void
}

const PENDING_AREA_NODE_ID = '__pending_area__'

function areBehaviorListsEqual(
  prev: readonly { id: string; title: string; priority: string | null }[] | undefined,
  next: readonly { id: string; title: string; priority: string | null }[],
): boolean {
  if (!prev || prev.length !== next.length) return false
  for (let i = 0; i < prev.length; i += 1) {
    if (
      prev[i]?.id !== next[i]?.id ||
      prev[i]?.title !== next[i]?.title ||
      prev[i]?.priority !== next[i]?.priority
    ) {
      return false
    }
  }
  return true
}

function areFlowNodesEquivalent(prev: Node, next: Node): boolean {
  if (
    prev.id !== next.id ||
    prev.type !== next.type ||
    prev.position.x !== next.position.x ||
    prev.position.y !== next.position.y ||
    prev.selected !== next.selected ||
    prev.draggable !== next.draggable ||
    prev.selectable !== next.selectable ||
    prev.focusable !== next.focusable
  ) {
    return false
  }
  const a = prev.data
  const b = next.data
  if (
    a.title !== b.title ||
    a.subtitle !== b.subtitle ||
    a.moduleCount !== b.moduleCount ||
    a.featureCount !== b.featureCount ||
    a.capabilityCount !== b.capabilityCount ||
    a.behaviorCount !== b.behaviorCount ||
    a.priority !== b.priority ||
    a.isCollapsed !== b.isCollapsed ||
    a.isSelected !== b.isSelected ||
    a.isPendingChildren !== b.isPendingChildren ||
    a.selectedBehaviorId !== b.selectedBehaviorId ||
    a.hasMoreBehaviors !== b.hasMoreBehaviors ||
    a.kind !== b.kind ||
    a.width !== b.width ||
    a.height !== b.height
  ) {
    return false
  }
  if (next.type === 'feature') {
    const prevBehaviors = Array.isArray(a.behaviors) ? a.behaviors : undefined
    const nextBehaviors = Array.isArray(b.behaviors) ? b.behaviors : []
    return areBehaviorListsEqual(prevBehaviors, nextBehaviors)
  }
  return true
}

function FeatureFlowCanvasInner({
  nodes,
  positions,
  collapsedIds,
  selectedNodeIds,
  fitViewNonce,
  viewport,
  skeleton = false,
  isGenerating = false,
  pendingArea = false,
  rootSubtitle,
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
  const userInteractedViewportRef = useRef(false)
  const activeFitTimerRef = useRef<number | null>(null)
  const lastFitNonceRef = useRef(fitViewNonce)
  const onSelectNodesRef = useRef(onSelectNodes)
  useEffect(() => {
    onSelectNodesRef.current = onSelectNodes
  }, [onSelectNodes])

  const handleSelectBehavior = useCallback((behaviorId: string) => {
    onSelectNodesRef.current([behaviorId], true)
  }, [])
  const handleViewAllBehaviors = useCallback((featureId: string) => {
    setViewAllFeatureId(featureId)
  }, [])

  const [projectionCache] = useState(() => {
    let prevNodes = new Map<string, Node>()
    let prevEdges = new Map<string, Edge>()
    return {
      reconcileNodes(result: Node[], replace: (node: Node) => Node): Node[] {
        const nextMap = new Map<string, Node>()
        const reconciled = result.map((candidate) => {
          const previous = prevNodes.get(candidate.id)
          const chosen =
            previous && areFlowNodesEquivalent(previous, candidate) ? previous : replace(candidate)
          nextMap.set(chosen.id, chosen)
          return chosen
        })
        prevNodes = nextMap
        return reconciled
      },
      reconcileEdges(result: Edge[]): Edge[] {
        const nextMap = new Map<string, Edge>()
        const reconciled = result.map((candidate) => {
          const previous = prevEdges.get(candidate.id)
          const chosen =
            previous &&
            previous.source === candidate.source &&
            previous.target === candidate.target &&
            previous.style?.opacity === candidate.style?.opacity
              ? previous
              : candidate
          nextMap.set(chosen.id, chosen)
          return chosen
        })
        prevEdges = nextMap
        return reconciled
      },
    }
  })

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
    let rootNodePosition: NodePosition | null = null
    for (const node of visibleNodes) {
      if (node.kind === 'subfeature') {
        continue
      }
      const pos = positions[node.id] ?? { x: 0, y: 0 }
      const branchCounts = computeNodeBranchCounts(nodes, node.id)
      const isSelected = selectedSet.has(node.id)

      if (node.kind === 'project') {
        rootNodePosition = pos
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
            ...(rootSubtitle !== undefined ? { subtitle: rootSubtitle } : {}),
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
            isPendingChildren: isGenerating && branchCounts.featureCount === 0,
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
          isPendingChildren: isGenerating && branchCounts.subfeatureCount === 0,
          isCollapsed,
          isSelected,
          selectedBehaviorId,
          onToggleCollapse,
          onSelectBehavior: handleSelectBehavior,
          onViewAllBehaviors: handleViewAllBehaviors,
        },
      })
    }

    if (pendingArea && counts.moduleCount === 0 && rootNodePosition) {
      result.push({
        id: PENDING_AREA_NODE_ID,
        type: 'skeleton',
        position: {
          x: rootNodePosition.x + NODE_DIMENSIONS_BY_KIND.project.width + 80,
          y: rootNodePosition.y,
        },
        draggable: false,
        selectable: false,
        focusable: false,
        data: {
          kind: 'module',
          width: NODE_DIMENSIONS_BY_KIND.module.width,
          height: NODE_DIMENSIONS_BY_KIND.module.height,
        },
      })
    }

    return projectionCache.reconcileNodes(result, (node) => keepMeasuredSize(node, reactFlow))
  }, [
    projectionCache,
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
    isGenerating,
    pendingArea,
    rootSubtitle,
    onToggleCollapse,
    handleSelectBehavior,
    handleViewAllBehaviors,
    reactFlow,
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
    let rootId: string | null = null
    for (const node of visibleProjection.visibleNodes) {
      kindById.set(node.id, node.kind)
      if (node.kind === 'project') rootId = node.id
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
    if (pendingArea && counts.moduleCount === 0 && rootId) {
      result.push({
        id: `e_${rootId}__${PENDING_AREA_NODE_ID}`,
        source: rootId,
        target: PENDING_AREA_NODE_ID,
        type: 'default',
        selectable: false,
        focusable: false,
        style: {
          stroke: 'var(--canvas-edge)',
          strokeWidth: 1.5,
          opacity: 0.55,
        },
      })
    }

    return projectionCache.reconcileEdges(result)
  }, [
    projectionCache,
    visibleProjection.visibleNodes,
    visibleProjection.edges,
    skeletonSpec,
    pendingArea,
    counts,
  ])

  const cancelPendingFit = useCallback(() => {
    pendingFitRef.current = null
    if (activeFitTimerRef.current !== null) {
      clearTimeout(activeFitTimerRef.current)
      activeFitTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (fitViewNonce === lastFitNonceRef.current) {
      return
    }
    lastFitNonceRef.current = fitViewNonce
    if (fitViewNonce > 0 && !userInteractedViewportRef.current) {
      pendingFitRef.current = 'accepted'
    }
  }, [fitViewNonce])

  // Wait until React Flow's store actually holds and has measured the current
  // nodes before fitting once. User pan/zoom cancels any pending programmatic
  // fit immediately so incoming progressive nodes never steal the viewport.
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
    if (!mode || flowNodeCount === 0 || userInteractedViewportRef.current) {
      return undefined
    }
    if (mode === 'accepted' && skeleton) {
      return undefined
    }
    let cancelled = false
    let attempts = 0
    const currentNodes = flowNodesRef.current
    const flowIds = new Set(currentNodes.map((node) => node.id))
    const applyFit = () => {
      if (cancelled || userInteractedViewportRef.current) return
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
    const schedule = (fn: () => void, ms: number) => {
      activeFitTimerRef.current = window.setTimeout(fn, ms)
    }
    const tryFit = () => {
      if (cancelled || userInteractedViewportRef.current) return
      const storeNodes = reactFlow.getNodes()
      const ready =
        storeNodes.length === currentNodes.length &&
        storeNodes.every((node) => flowIds.has(node.id))
      if (!ready) {
        attempts += 1
        if (attempts < 60) {
          schedule(tryFit, 50)
        }
        return
      }
      // Node adoption can precede measurement by a frame. Fit after the
      // ResizeObserver pass, then repeat once to correct any early bounds.
      schedule(() => {
        applyFit()
        if (!userInteractedViewportRef.current) {
          schedule(applyFit, 250)
        }
      }, 120)
    }
    schedule(tryFit, 0)
    return () => {
      cancelled = true
      if (activeFitTimerRef.current !== null) {
        clearTimeout(activeFitTimerRef.current)
        activeFitTimerRef.current = null
      }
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
    userInteractedViewportRef.current = true
    cancelPendingFit()
    const nextZoom = Math.min(MAX_CANVAS_ZOOM, Number((zoom + 0.15).toFixed(2)))
    setZoom(nextZoom)
    void reactFlow.zoomTo(nextZoom, { duration: 150 })
  }, [cancelPendingFit, reactFlow, zoom])

  const handleZoomOut = useCallback(() => {
    userInteractedViewportRef.current = true
    cancelPendingFit()
    const nextZoom = Math.max(MIN_CANVAS_ZOOM, Number((zoom - 0.15).toFixed(2)))
    setZoom(nextZoom)
    void reactFlow.zoomTo(nextZoom, { duration: 150 })
  }, [cancelPendingFit, reactFlow, zoom])

  const handleSelectZoomPreset = useCallback(
    (preset: number) => {
      userInteractedViewportRef.current = true
      cancelPendingFit()
      const clamped = Math.max(MIN_CANVAS_ZOOM, Math.min(MAX_CANVAS_ZOOM, preset))
      setZoom(clamped)
      void reactFlow.zoomTo(clamped, { duration: 150 })
    },
    [cancelPendingFit, reactFlow],
  )

  const handleFitToView = useCallback(() => {
    userInteractedViewportRef.current = true
    cancelPendingFit()
    void reactFlow.fitView({ padding: FIT_PADDING, maxZoom: 1.2, duration: 220 })
  }, [cancelPendingFit, reactFlow])

  const handleZoomToSelection = useCallback(() => {
    if (selectedNodeIds.length === 0) {
      return
    }
    userInteractedViewportRef.current = true
    cancelPendingFit()
    void reactFlow.fitView({
      nodes: selectedNodeIds.map((id) => ({ id })),
      padding: FIT_PADDING,
      maxZoom: 1.25,
      duration: 220,
    })
  }, [cancelPendingFit, reactFlow, selectedNodeIds])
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
        onMoveStart={(event) => {
          if (event) {
            userInteractedViewportRef.current = true
            cancelPendingFit()
          }
        }}
        onMoveEnd={(_event, nextViewport) => {
          setZoom(nextViewport.zoom)
          if (!skeleton && userInteractedViewportRef.current) {
            onViewportChange(nextViewport)
          }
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
