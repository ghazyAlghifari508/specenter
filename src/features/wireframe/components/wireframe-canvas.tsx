import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { AdaptiveGridBackground } from '@/features/feature-canvas/components/adaptive-grid-background'
import type { CanvasToolMode } from '@/features/feature-canvas/store/feature-canvas-store'
import {
  classifyWheelGesture,
  isCanvasControlTarget,
  isEditableTarget,
  normalizeWheelDelta,
} from '@/features/design/domain/canvas-gesture'
import type { CanvasView } from '@/features/design/domain/canvas-layout'
import type { WireframeSourceSnapshot } from '../domain/wireframe-source'
import { computeWireframeFitViewport, getWireframePageBounds } from '../domain/wireframe-composer'
import {
  clampWireframeZoom,
  computeWireframeFocusView,
  computeWireframeInitialFocusView,
  isFiniteWireframeViewport,
  isWireframeViewportCompatible,
  WIREFRAME_MAX_ZOOM,
  WIREFRAME_MIN_ZOOM,
  zoomWireframeViewAtPoint,
} from '../domain/wireframe-viewport'
import type {
  ProjectWireframeState,
  WireframeDevice,
  WireframeViewportState,
} from '../domain/wireframe-schema'
import { WireframeFrame } from './wireframe-frame'
import { CanvasToolbar } from '@/features/feature-canvas/components/canvas-toolbar'

interface PanGesture {
  startClient: { x: number; y: number }
  startPan: { x: number; y: number }
  moved: boolean
}

function savedViewFromViewport(
  viewport: WireframeViewportState | null | undefined,
): CanvasView | null {
  if (!isFiniteWireframeViewport(viewport)) return null
  return {
    zoom: clampWireframeZoom(viewport.zoom),
    pan: { x: viewport.x, y: viewport.y },
  }
}

export interface WireframeCanvasProps {
  state: ProjectWireframeState
  snapshot: WireframeSourceSnapshot
  selectedPageId: string | null
  selectedSectionId: string | null
  toolMode: CanvasToolMode
  fitViewNonce: number
  allowDeviceChange: boolean
  onSelectPage: (pageId: string) => void
  onSelectSection: (pageId: string, sectionId: string) => void
  onClearSelection: () => void
  onViewportChange: (viewport: WireframeViewportState) => void
  onToolModeChange: (mode: CanvasToolMode) => void
  onDeviceChange: (device: WireframeDevice) => void
}

export function WireframeCanvas({
  state,
  snapshot,
  selectedPageId,
  selectedSectionId,
  toolMode,
  fitViewNonce,
  allowDeviceChange,
  onSelectPage,
  onSelectSection,
  onClearSelection,
  onViewportChange,
  onToolModeChange,
  onDeviceChange,
}: WireframeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const sizeRef = useRef(size)
  sizeRef.current = size

  const [view, setView] = useState<CanvasView | null>(() =>
    savedViewFromViewport(state.canvasState.viewport),
  )
  const viewRef = useRef(view)
  viewRef.current = view

  const [spacePressed, setSpacePressed] = useState(false)
  const [panning, setPanning] = useState(false)
  const panGestureRef = useRef<PanGesture | null>(null)
  const persistTimerRef = useRef<number | null>(null)
  const initialViewAppliedRef = useRef(false)
  const lastFitNonceRef = useRef(fitViewNonce)

  const onViewportChangeRef = useRef(onViewportChange)
  const onToolModeChangeRef = useRef(onToolModeChange)
  const onClearSelectionRef = useRef(onClearSelection)
  onViewportChangeRef.current = onViewportChange
  onToolModeChangeRef.current = onToolModeChange
  onClearSelectionRef.current = onClearSelection

  const isPanMode = toolMode === 'pan' || spacePressed

  const applyView = useCallback((next: CanvasView) => {
    viewRef.current = next
    setView(next)
  }, [])

  const emitViewport = useCallback((next: CanvasView, viewportSize = sizeRef.current) => {
    onViewportChangeRef.current({
      x: next.pan.x,
      y: next.pan.y,
      zoom: next.zoom,
      ...(viewportSize.width > 0 ? { canvasWidth: viewportSize.width } : {}),
      ...(viewportSize.height > 0 ? { canvasHeight: viewportSize.height } : {}),
    })
  }, [])

  const scheduleEmitViewport = useCallback(
    (next: CanvasView) => {
      window.clearTimeout(persistTimerRef.current ?? undefined)
      persistTimerRef.current = window.setTimeout(() => {
        persistTimerRef.current = null
        emitViewport(next)
      }, 160)
    },
    [emitViewport],
  )

  const sourceByPageId = useMemo(
    () => new Map(snapshot.pages.map((page) => [page.pageId, page])),
    [snapshot],
  )

  const selectedPage = selectedPageId
    ? (state.pages.find((page) => page.pageId === selectedPageId) ?? null)
    : null
  const selectedDevice = selectedPage?.device ?? null

  // Measure the available canvas box; opening the inspector resizes this box
  // without snapping or resetting the user's camera.
  useLayoutEffect(() => {
    const element = containerRef.current
    if (!element) return undefined
    const measure = () => {
      setSize({ width: element.clientWidth, height: element.clientHeight })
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

  useEffect(() => {
    return () => {
      window.clearTimeout(persistTimerRef.current ?? undefined)
      const pending = viewRef.current
      if (persistTimerRef.current !== null && pending) {
        emitViewport(pending)
      }
      persistTimerRef.current = null
    }
  }, [emitViewport])

  // 1. A valid, compatible saved viewport wins and is never overwritten on
  // mount. 2. Otherwise an explicitly requested frame focus wins. 3. Otherwise
  // compute a comfortable initial focus on the primary/first screen. Fit All
  // only runs through its explicit control or action nonce.
  useEffect(() => {
    if (initialViewAppliedRef.current || size.width <= 0 || size.height <= 0) return
    initialViewAppliedRef.current = true
    const savedViewport = state.canvasState.viewport
    if (isWireframeViewportCompatible(savedViewport, size)) {
      if (!viewRef.current) {
        const saved = savedViewFromViewport(savedViewport)
        if (saved) {
          applyView(saved)
          return
        }
      } else {
        return
      }
    }
    const selected = selectedPageId
      ? (state.pages.find((page) => page.pageId === selectedPageId) ?? null)
      : null
    const next: CanvasView = selected
      ? computeWireframeFocusView(getWireframePageBounds(selected), size)
      : computeWireframeInitialFocusView(
          state.pages.map((page) => getWireframePageBounds(page)),
          size,
        )
    applyView(next)
    emitViewport(next, size)
  }, [applyView, emitViewport, selectedPageId, size, state.canvasState.viewport, state.pages])

  const computeFitView = useCallback((): CanvasView | null => {
    const currentSize = sizeRef.current
    if (currentSize.width <= 0 || currentSize.height <= 0) return null
    const fit = computeWireframeFitViewport(state.pages, currentSize.width, currentSize.height)
    return { zoom: fit.zoom, pan: { x: fit.x, y: fit.y } }
  }, [state.pages])

  const handleFitAll = useCallback(() => {
    const next = computeFitView()
    if (!next) return
    applyView(next)
    emitViewport(next)
  }, [applyView, computeFitView, emitViewport])

  useEffect(() => {
    if (fitViewNonce === lastFitNonceRef.current) return
    lastFitNonceRef.current = fitViewNonce
    const next = computeFitView()
    if (!next) return
    applyView(next)
    emitViewport(next)
  }, [applyView, computeFitView, emitViewport, fitViewNonce])

  // Native non-passive wheel: ordinary wheel/trackpad pans; Ctrl/Meta+wheel zooms.
  useEffect(() => {
    const element = containerRef.current
    if (!element) return undefined
    const host = element
    function handleWheel(event: WheelEvent) {
      if (isCanvasControlTarget(event.target)) return
      const current = viewRef.current
      if (!current) return
      const rect = host.getBoundingClientRect()
      const point = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      }
      const kind = classifyWheelGesture(event)
      event.preventDefault()
      let next: CanvasView
      if (kind === 'zoom') {
        const delta =
          event.deltaMode === 0
            ? event.deltaY
            : normalizeWheelDelta(event.deltaY, event.deltaMode, rect.height)
        const factor = Math.exp(-delta * 0.0015)
        next = zoomWireframeViewAtPoint(current, point, current.zoom * factor)
      } else {
        const dx = normalizeWheelDelta(event.deltaX, event.deltaMode, rect.width)
        const dy = normalizeWheelDelta(event.deltaY, event.deltaMode, rect.height)
        next = {
          zoom: current.zoom,
          pan: { x: current.pan.x - dx, y: current.pan.y - dy },
        }
      }
      applyView(next)
      scheduleEmitViewport(next)
    }
    host.addEventListener('wheel', handleWheel, { passive: false })
    return () => host.removeEventListener('wheel', handleWheel)
  }, [applyView, scheduleEmitViewport])

  // Keyboard: V select, H hand, Space temporary pan, Escape clear selection.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isEditableTarget(event.target)) return
      if (event.code === 'Space') {
        const target = event.target
        if (
          target instanceof HTMLElement &&
          target.closest('button, a, [role="dialog"], [role="alertdialog"]')
        ) {
          return
        }
        if (!event.repeat) {
          event.preventDefault()
          setSpacePressed(true)
        }
        return
      }
      const key = event.key.toLowerCase()
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (key === 'v') onToolModeChangeRef.current('select')
      else if (key === 'h') onToolModeChangeRef.current('pan')
      else if (key === 'escape') onClearSelectionRef.current()
    }
    function handleKeyUp(event: KeyboardEvent) {
      if (event.code === 'Space') setSpacePressed(false)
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
  }, [])

  const zoomAtCenter = useCallback(
    (nextZoom: number) => {
      const current = viewRef.current
      const currentSize = sizeRef.current
      if (!current || currentSize.width === 0) return
      const next = zoomWireframeViewAtPoint(
        current,
        { x: currentSize.width / 2, y: currentSize.height / 2 },
        nextZoom,
      )
      applyView(next)
      emitViewport(next)
    },
    [applyView, emitViewport],
  )

  const handleZoomToSelection = useCallback(() => {
    if (!selectedPageId) return
    const page = state.pages.find((candidate) => candidate.pageId === selectedPageId)
    const currentSize = sizeRef.current
    if (!page || currentSize.width <= 0 || currentSize.height <= 0) return
    const bound = getWireframePageBounds(page)
    const next = computeWireframeFocusView(bound, currentSize)
    applyView(next)
    emitViewport(next)
  }, [applyView, emitViewport, selectedPageId, state.pages])

  function capturePointer(event: ReactPointerEvent<HTMLDivElement>) {
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Capture is a robustness aid; container handlers still receive the stream.
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.button !== 1) return
    if (isCanvasControlTarget(event.target)) return
    const current = viewRef.current
    if (!current) return
    if (isPanMode || event.button === 1) {
      panGestureRef.current = {
        startClient: { x: event.clientX, y: event.clientY },
        startPan: { ...current.pan },
        moved: false,
      }
      setPanning(true)
      capturePointer(event)
      return
    }
    onClearSelectionRef.current()
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const panGesture = panGestureRef.current
    const current = viewRef.current
    if (!panGesture || !current) return
    const dx = event.clientX - panGesture.startClient.x
    const dy = event.clientY - panGesture.startClient.y
    if (!panGesture.moved && Math.hypot(dx, dy) > 2) {
      panGesture.moved = true
    }
    applyView({
      zoom: current.zoom,
      pan: {
        x: panGesture.startPan.x + dx,
        y: panGesture.startPan.y + dy,
      },
    })
  }

  function handlePointerEnd() {
    if (!panGestureRef.current) return
    const moved = panGestureRef.current.moved
    panGestureRef.current = null
    setPanning(false)
    if (moved && viewRef.current) {
      emitViewport(viewRef.current)
    }
  }

  const currentZoom = view?.zoom ?? 1
  const panModeActive = isPanMode || panning

  return (
    <div
      ref={containerRef}
      data-testid="wireframe-canvas"
      data-tool-mode={panModeActive ? 'pan' : 'select'}
      className={`wireframe-canvas-surface relative h-full w-full overflow-hidden ${
        panModeActive ? (panning ? 'cursor-grabbing' : 'cursor-grab') : ''
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      <AdaptiveGridBackground
        viewport={view ? { x: view.pan.x, y: view.pan.y, zoom: view.zoom } : null}
      />

      <div
        className="absolute top-0 left-0 origin-top-left"
        style={
          view
            ? { transform: `translate(${view.pan.x}px, ${view.pan.y}px) scale(${view.zoom})` }
            : undefined
        }
      >
        {state.pages.map((page) => {
          const source = sourceByPageId.get(page.pageId)
          if (!source) return null
          const selected = selectedPageId === page.pageId
          return (
            <WireframeFrame
              key={page.pageId}
              page={page}
              source={source}
              snapshot={snapshot}
              selected={selected}
              selectedSectionId={selected ? selectedSectionId : null}
              panMode={panModeActive}
              onSelect={onSelectPage}
              onSelectSection={onSelectSection}
            />
          )
        })}
      </div>

      <div
        className="pointer-events-none absolute bottom-4 left-1/2 z-20 w-max max-w-[calc(100%-24px)] -translate-x-1/2"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="pointer-events-auto">
          <CanvasToolbar
            ariaLabel="Wireframe canvas tools"
            toolMode={toolMode}
            onToolModeChange={onToolModeChange}
            zoom={currentZoom}
            minZoom={WIREFRAME_MIN_ZOOM}
            maxZoom={WIREFRAME_MAX_ZOOM}
            hasSelection={Boolean(selectedPageId)}
            deviceControls={allowDeviceChange}
            selectedDevice={selectedDevice}
            onDeviceChange={(device) => {
              if (selectedPageId) onDeviceChange(device)
            }}
            onZoomIn={() => zoomAtCenter(currentZoom + 0.15)}
            onZoomOut={() => zoomAtCenter(currentZoom - 0.15)}
            onSelectZoomPreset={(preset) => zoomAtCenter(preset)}
            onFitToView={handleFitAll}
            onZoomToSelection={handleZoomToSelection}
          />
        </div>
      </div>
    </div>
  )
}
