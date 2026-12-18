import '@xyflow/react/dist/style.css'
import {
  type Edge,
  MiniMap,
  type NodeMouseHandler,
  type OnNodeDrag,
  type OnNodesChange,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react'
import { Rows3 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useTheme } from '@/lib/theme'
import {
  CanvasZoomControls,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
} from '@/features/feature-canvas/components/canvas-zoom-controls'
import { FloatingTools } from '@/features/feature-canvas/components/floating-tools'
import { ReactFlowAdaptiveGridBackground } from '@/features/feature-canvas/components/react-flow-adaptive-grid-background'
import type { CanvasToolMode } from '@/features/feature-canvas/store/feature-canvas-store'
import type {
  ProjectSitemapState,
  SitemapNodePosition,
  SitemapViewportState,
} from '../domain/sitemap-schema'
import {
  getOrderedSitemapChildren,
  getOrderedSitemapPages,
  getOrderedSitemapSections,
  resolveSitemapPositions,
} from '../domain/sitemap-selectors'
import {
  computeSitemapBounds,
  computeSitemapFitViewport,
  computeSitemapInitialViewport,
  getSitemapReadableZoom,
  hasVisibleSitemapPage,
  isSitemapViewportRestorable,
} from '../domain/sitemap-viewport'
import { getSitemapDescendantIds } from '../domain/sitemap-validation'
import { measureSitemapNodeHeight, SITEMAP_NODE_WIDTH } from '../layout/sitemap-layout'
import { SitemapOrthogonalEdge, type SitemapFlowEdge } from './sitemap-edge'
import {
  SitemapPageCanvasNode,
  type SitemapFlowNode,
  type SitemapPageNodeData,
} from './sitemap-page-node'

const NODE_TYPES = {
  sitemapPage: SitemapPageCanvasNode,
} as const

const EDGE_TYPES = {
  sitemapOrthogonal: SitemapOrthogonalEdge,
} as const

export type SitemapAddSectionResult = { sectionId?: string; error?: string }

export interface SitemapCanvasProps {
  state: ProjectSitemapState
  selectedPageId: string | null
  editable: boolean
  toolMode: CanvasToolMode
  fitViewNonce?: number
  onToolModeChange: (mode: CanvasToolMode) => void
  onSelectPage: (pageId: string | null) => void
  onRenamePage: (pageId: string, name: string) => string | undefined
  onRenameSection: (pageId: string, sectionId: string, title: string) => string | undefined
  onAddSection: (pageId: string) => SitemapAddSectionResult
  onReorderPage: (pageId: string, direction: 'up' | 'down') => void
  onReorderSection: (pageId: string, sectionId: string, direction: 'up' | 'down') => void
  onOpenPageSettings: (pageId: string) => void
  onDeletePage: (pageId: string) => string | undefined
  onDeleteSection: (pageId: string, sectionId: string) => string | undefined
  onMovePagePosition: (positions: Record<string, SitemapNodePosition>) => void
  onViewportChange: (viewport: SitemapViewportState) => void
  onArrange: () => void
  onError: (message: string) => void
}

type DeleteTarget =
  | { kind: 'page'; pageId: string }
  | { kind: 'section'; pageId: string; sectionId: string }
  | null

type EditingTarget =
  | { kind: 'page'; pageId: string }
  | { kind: 'section'; pageId: string; sectionId: string }
  | null

function deleteTargetLabel(state: ProjectSitemapState, target: DeleteTarget): string {
  if (!target) return ''
  const page = state.pages.find((item) => item.id === target.pageId)
  if (!page) return ''
  if (target.kind === 'page') return page.name
  return page.sections.find((section) => section.id === target.sectionId)?.title ?? 'section'
}

function SitemapCanvasInner({
  state,
  selectedPageId,
  editable,
  toolMode,
  fitViewNonce = 0,
  onToolModeChange,
  onSelectPage,
  onRenamePage,
  onRenameSection,
  onAddSection,
  onReorderPage,
  onReorderSection,
  onOpenPageSettings,
  onDeletePage,
  onDeleteSection,
  onMovePagePosition,
  onViewportChange,
  onArrange,
  onError,
}: SitemapCanvasProps) {
  const reactFlow = useReactFlow()
  const { resolvedTheme } = useTheme()
  const [zoom, setZoom] = useState(state.viewport?.zoom ?? 1)
  const [spacePressed, setSpacePressed] = useState(false)
  const [editing, setEditing] = useState<EditingTarget>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [dragPositions, setDragPositions] = useState<Record<string, SitemapNodePosition>>({})
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })
  const [flowReady, setFlowReady] = useState(false)
  const canvasContainerRef = useRef<HTMLDivElement | null>(null)
  const didInitViewportRef = useRef(false)
  const lastCanvasSizeRef = useRef<{ width: number; height: number } | null>(null)
  const editTimerRef = useRef<number | null>(null)

  const scheduleEditing = useCallback((target: EditingTarget) => {
    window.clearTimeout(editTimerRef.current ?? undefined)
    editTimerRef.current = window.setTimeout(() => {
      editTimerRef.current = null
      setEditing(target)
    }, 0)
  }, [])

  useEffect(() => {
    return () => {
      window.clearTimeout(editTimerRef.current ?? undefined)
    }
  }, [])

  useEffect(() => {
    const element = canvasContainerRef.current
    if (!element) {
      return undefined
    }
    const measure = () => {
      const rect = element.getBoundingClientRect()
      const width = Math.round(element.clientWidth || rect.width)
      const height = Math.round(element.clientHeight || rect.height)
      setCanvasSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      )
    }
    measure()
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure)
      observer.observe(element)
      return () => observer.disconnect()
    }
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const isPanMode = toolMode === 'pan' || spacePressed
  const canEdit = editable && !isPanMode
  const positions = useMemo(() => {
    const resolved = resolveSitemapPositions(state)
    return { ...resolved, ...dragPositions }
  }, [state, dragPositions])

  const orderedPages = useMemo(() => getOrderedSitemapPages(state.pages), [state.pages])

  useEffect(() => {
    if (
      editing &&
      !state.pages.some(
        (page) =>
          page.id === editing.pageId &&
          (editing.kind === 'page' ||
            page.sections.some((section) => section.id === editing.sectionId)),
      )
    ) {
      setEditing(null)
    }
  }, [editing, state.pages])

  const flowNodes: SitemapFlowNode[] = useMemo(() => {
    const result: SitemapFlowNode[] = []
    for (const page of orderedPages) {
      const siblings = getOrderedSitemapChildren(state.pages, page.parentPageId)
      const siblingIndex = siblings.findIndex((item) => item.id === page.id)
      const pos = positions[page.id] ?? { x: 0, y: 0 }
      const data: SitemapPageNodeData = {
        pageId: page.id,
        name: page.name,
        slug: page.slug,
        sections: getOrderedSitemapSections(page).map((section) => ({
          id: section.id,
          title: section.title,
        })),
        isSelected: selectedPageId === page.id,
        editable: canEdit,
        canReorderUp: siblingIndex > 0,
        canReorderDown: siblingIndex >= 0 && siblingIndex < siblings.length - 1,
        canReparent: page.parentPageId !== null,
        canDelete: page.parentPageId !== null,
        isEditingName: editing?.kind === 'page' && editing.pageId === page.id,
        editingSectionId:
          editing?.kind === 'section' && editing.pageId === page.id ? editing.sectionId : null,
        actions: {
          onAddSection: (pageId) => {
            const result = onAddSection(pageId)
            if (result.error) {
              onError(result.error)
              return
            }
            if (result.sectionId) {
              scheduleEditing({ kind: 'section', pageId, sectionId: result.sectionId })
            }
          },
          onRenamePage: (pageId) => scheduleEditing({ kind: 'page', pageId }),
          onRenameSection: (pageId, sectionId) =>
            scheduleEditing({ kind: 'section', pageId, sectionId }),
          onReorderPage: (pageId, direction) => onReorderPage(pageId, direction),
          onReorderSection: (pageId, sectionId, direction) =>
            onReorderSection(pageId, sectionId, direction),
          onMovePageTo: (pageId) => onOpenPageSettings(pageId),
          onDeletePage: (pageId) => {
            setDialogError(null)
            setDeleteTarget({ kind: 'page', pageId })
          },
          onDeleteSection: (pageId, sectionId) => {
            setDialogError(null)
            setDeleteTarget({ kind: 'section', pageId, sectionId })
          },
        },
        onStartEditPage: () => setEditing({ kind: 'page', pageId: page.id }),
        onStartEditSection: (sectionId) =>
          setEditing({ kind: 'section', pageId: page.id, sectionId }),
        onCommitPageName: (value) => {
          const error = onRenamePage(page.id, value)
          if (!error) {
            setEditing(null)
          }
          return error
        },
        onCommitSectionTitle: (sectionId, value) => {
          const error = onRenameSection(page.id, sectionId, value)
          if (!error) {
            setEditing(null)
          }
          return error
        },
        onCancelEdit: () => setEditing(null),
        onError,
      }
      result.push({
        id: page.id,
        type: 'sitemapPage',
        position: pos,
        initialWidth: SITEMAP_NODE_WIDTH,
        initialHeight: measureSitemapNodeHeight(page),
        selected: selectedPageId === page.id,
        draggable: canEdit,
        selectable: !isPanMode,
        data,
      })
    }
    return result
  }, [
    canEdit,
    editing,
    isPanMode,
    onAddSection,
    onError,
    onOpenPageSettings,
    onRenamePage,
    onRenameSection,
    onReorderPage,
    onReorderSection,
    orderedPages,
    scheduleEditing,
    positions,
    selectedPageId,
    state.pages,
  ])

  const flowEdges: Edge[] = useMemo(() => {
    const pageIds = new Set(state.pages.map((page) => page.id))
    const edges: SitemapFlowEdge[] = []
    for (const page of orderedPages) {
      if (!page.parentPageId || !pageIds.has(page.parentPageId)) {
        continue
      }
      edges.push({
        id: `edge_${page.parentPageId}__${page.id}`,
        source: page.parentPageId,
        target: page.id,
        type: 'sitemapOrthogonal',
        animated: false,
        selectable: false,
        focusable: false,
      })
    }
    return edges
  }, [orderedPages, state.pages])

  const handleNodeClick: NodeMouseHandler = useCallback(
    (_event, node) => {
      if (isPanMode) {
        return
      }
      onSelectPage(node.id)
    },
    [isPanMode, onSelectPage],
  )

  const handleNodesChange: OnNodesChange<SitemapFlowNode> = useCallback((changes) => {
    const nextPositions: Record<string, SitemapNodePosition> = {}
    for (const change of changes) {
      if (change.type === 'position' && change.position) {
        nextPositions[change.id] = change.position
      }
    }
    if (Object.keys(nextPositions).length > 0) {
      setDragPositions((prev) => ({ ...prev, ...nextPositions }))
    }
  }, [])

  const handleNodeDragStop: OnNodeDrag<SitemapFlowNode> = useCallback(
    (_event, node) => {
      if (!canEdit) {
        return
      }
      onMovePagePosition({ [node.id]: node.position })
      setDragPositions((prev) => {
        if (!(node.id in prev)) return prev
        const next = { ...prev }
        delete next[node.id]
        return next
      })
    },
    [canEdit, onMovePagePosition],
  )

  const fitToContent = useCallback(
    (duration = 0) => {
      const bounds = computeSitemapBounds(orderedPages, positions)
      if (!bounds || canvasSize.width <= 0 || canvasSize.height <= 0) {
        return
      }
      const nextViewport = computeSitemapFitViewport({
        bounds,
        canvasWidth: canvasSize.width,
        canvasHeight: canvasSize.height,
      })
      setZoom(nextViewport.zoom)
      void reactFlow.setViewport(nextViewport, { duration })
    },
    [canvasSize.height, canvasSize.width, orderedPages, positions, reactFlow],
  )

  // Restore the saved Sitemap camera, otherwise fit all loaded nodes using
  // the measured canvas dimensions. This is a one-shot apply: later edits,
  // saves, or viewport changes must never snap the camera back.
  useEffect(() => {
    if (
      didInitViewportRef.current ||
      !flowReady ||
      flowNodes.length === 0 ||
      canvasSize.width <= 0 ||
      canvasSize.height <= 0
    ) {
      return
    }
    didInitViewportRef.current = true
    lastCanvasSizeRef.current = {
      width: canvasSize.width,
      height: canvasSize.height,
    }
    const savedViewport = state.viewport
    if (
      savedViewport &&
      isSitemapViewportRestorable({
        viewport: savedViewport,
        pages: orderedPages,
        positions,
        canvasWidth: canvasSize.width,
        canvasHeight: canvasSize.height,
      })
    ) {
      setZoom(savedViewport.zoom)
      void reactFlow.setViewport(savedViewport, { duration: 0 })
      return
    }
    const initialViewport = computeSitemapInitialViewport({
      pages: orderedPages,
      positions,
      canvasWidth: canvasSize.width,
      canvasHeight: canvasSize.height,
    })
    if (!initialViewport) {
      return
    }
    setZoom(initialViewport.zoom)
    void reactFlow.setViewport(initialViewport, { duration: 0 })
    // Camera initialization runs once prerequisites are ready. Re-running it
    // after interaction would overwrite the user's viewport.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasSize.height, canvasSize.width, flowNodes.length, flowReady, reactFlow])

  useEffect(() => {
    if (fitViewNonce <= 0) {
      return undefined
    }
    const timer = window.setTimeout(() => {
      fitToContent(200)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [fitToContent, fitViewNonce])

  // Significant canvas resizes (rotation, split screen, opening a docked
  // inspector on a narrow screen) keep a readable camera when possible and
  // otherwise reframe on the root. Small resizes and content edits never fit.
  useEffect(() => {
    if (
      !didInitViewportRef.current ||
      canvasSize.width <= 0 ||
      canvasSize.height <= 0 ||
      flowNodes.length === 0
    ) {
      return
    }
    const previous = lastCanvasSizeRef.current
    if (!previous || previous.width <= 0 || previous.height <= 0) {
      lastCanvasSizeRef.current = { ...canvasSize }
      return
    }
    const widthRatio = canvasSize.width / previous.width
    const heightRatio = canvasSize.height / previous.height
    const significant =
      widthRatio < 0.72 || widthRatio > 1.39 || heightRatio < 0.72 || heightRatio > 1.39
    lastCanvasSizeRef.current = { ...canvasSize }
    if (!significant) {
      return
    }
    const currentViewport = reactFlow.getViewport()
    const readable =
      currentViewport.zoom >= getSitemapReadableZoom() &&
      hasVisibleSitemapPage({
        viewport: currentViewport,
        pages: orderedPages,
        positions,
        canvasWidth: canvasSize.width,
        canvasHeight: canvasSize.height,
      })
    if (readable) {
      onViewportChange({
        ...currentViewport,
        canvasWidth: canvasSize.width,
        canvasHeight: canvasSize.height,
      })
      return
    }
    const initialViewport = computeSitemapInitialViewport({
      pages: orderedPages,
      positions,
      canvasWidth: canvasSize.width,
      canvasHeight: canvasSize.height,
    })
    if (!initialViewport) {
      return
    }
    setZoom(initialViewport.zoom)
    void reactFlow.setViewport(initialViewport, { duration: 0 })
  }, [canvasSize, flowNodes.length, onViewportChange, orderedPages, positions, reactFlow])

  // Keyboard: V select, H hand, Space temporary pan, Escape clears selection.
  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) {
        return false
      }
      return (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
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
        onToolModeChange('select')
        return
      }
      if (!isMod && event.key.toLowerCase() === 'h') {
        onToolModeChange('pan')
        return
      }
      if (event.key === 'Escape') {
        setEditing(null)
        if (selectedPageId) {
          onSelectPage(null)
        }
      }
    }
    function handleKeyUp(event: KeyboardEvent) {
      if (event.code === 'Space') {
        setSpacePressed(false)
      }
    }
    function handleBlur() {
      setSpacePressed(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
    }
  }, [onSelectPage, onToolModeChange, selectedPageId])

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
      const nextZoom = Math.max(MIN_CANVAS_ZOOM, Math.min(MAX_CANVAS_ZOOM, preset))
      setZoom(nextZoom)
      void reactFlow.zoomTo(nextZoom, { duration: 150 })
    },
    [reactFlow],
  )

  const handleFitToView = useCallback(() => {
    fitToContent(200)
  }, [fitToContent])

  const handleZoomToSelection = useCallback(() => {
    if (!selectedPageId) {
      return
    }
    void reactFlow.fitView({
      nodes: [{ id: selectedPageId }],
      padding: 0.35,
      maxZoom: 1.25,
      duration: 220,
    })
  }, [reactFlow, selectedPageId])

  const deleteLabel = deleteTargetLabel(state, deleteTarget)
  const deleteDescendantCount =
    deleteTarget?.kind === 'page'
      ? getSitemapDescendantIds(state.pages, deleteTarget.pageId).length
      : 0

  return (
    <div
      ref={canvasContainerRef}
      data-testid="sitemap-canvas"
      data-tool-mode={isPanMode ? 'pan' : 'select'}
      className="sitemap-canvas-surface relative h-full w-full overflow-hidden"
    >
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        forceColorMode={resolvedTheme}
        minZoom={MIN_CANVAS_ZOOM}
        maxZoom={MAX_CANVAS_ZOOM}
        panOnScroll={true}
        zoomOnScroll={false}
        zoomOnPinch={true}
        zoomOnDoubleClick={false}
        panActivationKeyCode="Space"
        zoomActivationKeyCode={['Control', 'Meta']}
        panOnDrag={isPanMode ? true : [1, 2]}
        selectionOnDrag={!isPanMode}
        nodesConnectable={false}
        nodesDraggable={canEdit}
        elementsSelectable={!isPanMode}
        deleteKeyCode={null}
        className="sitemap-flow"
        proOptions={{ hideAttribution: true }}
        onInit={() => setFlowReady(true)}
        onNodesChange={handleNodesChange}
        onNodeClick={handleNodeClick}
        onNodeDragStop={handleNodeDragStop}
        onPaneClick={() => {
          if (!isPanMode) {
            setEditing(null)
            onSelectPage(null)
          }
        }}
        onMove={(_event, viewport) => {
          setZoom(viewport.zoom)
        }}
        onMoveEnd={(_event, viewport) => {
          setZoom(viewport.zoom)
          onViewportChange({
            ...viewport,
            canvasWidth: canvasSize.width,
            canvasHeight: canvasSize.height,
          })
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
            node.id === selectedPageId ? 'var(--accent)' : 'var(--feature-minimap-node-stroke)'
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
            node.id === selectedPageId ? 'var(--accent)' : 'var(--feature-minimap-node)'
          }
          className="hidden sm:block"
        />
      </ReactFlow>

      <div className="pointer-events-none absolute top-4 left-4 z-20">
        <div className="pointer-events-auto">
          <FloatingTools
            toolMode={isPanMode ? 'pan' : 'select'}
            onChangeToolMode={onToolModeChange}
          />
        </div>
      </div>

      {editable ? (
        <div className="pointer-events-none absolute top-14 right-4 z-20 sm:top-4">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="nodrag nopan h-8 gap-1 px-2.5 text-[12px] shadow-[var(--shadow-composer)]"
              onClick={onArrange}
            >
              <Rows3 className="size-3.5" aria-hidden="true" />
              Arrange
            </Button>
          </div>
        </div>
      ) : null}

      <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 -translate-x-1/2">
        <div className="pointer-events-auto">
          <CanvasZoomControls
            zoom={zoom}
            hasSelection={Boolean(selectedPageId)}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onSelectZoomPreset={handleSelectZoomPreset}
            onFitToView={handleFitToView}
            onZoomToSelection={handleZoomToSelection}
          />
        </div>
      </div>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
            setDialogError(null)
          }
        }}
      >
        <DialogContent>
          <div className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>
                {deleteTarget?.kind === 'section' ? 'Delete section?' : 'Delete page?'}
              </DialogTitle>
              <DialogDescription>
                {deleteTarget?.kind === 'section'
                  ? `Delete “${deleteLabel}”? Linked Scope capabilities and requirements stay in the Map.`
                  : deleteDescendantCount > 0
                    ? `Delete “${deleteLabel}” and its ${deleteDescendantCount} nested child page${deleteDescendantCount === 1 ? '' : 's'}? Linked Scope capabilities stay in the Map.`
                    : `Delete “${deleteLabel}”? Linked Scope capabilities stay in the Map.`}
              </DialogDescription>
            </DialogHeader>
            {dialogError ? (
              <p role="alert" className="text-sm text-danger">
                {dialogError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setDeleteTarget(null)
                  setDialogError(null)
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  if (!deleteTarget) return
                  const error =
                    deleteTarget.kind === 'page'
                      ? onDeletePage(deleteTarget.pageId)
                      : onDeleteSection(deleteTarget.pageId, deleteTarget.sectionId)
                  if (error) {
                    setDialogError(error)
                    return
                  }
                  setDeleteTarget(null)
                  setDialogError(null)
                }}
              >
                Delete
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function SitemapCanvas(props: SitemapCanvasProps) {
  return (
    <ReactFlowProvider>
      <SitemapCanvasInner {...props} />
    </ReactFlowProvider>
  )
}
