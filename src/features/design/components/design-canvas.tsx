import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ChevronDown, Palette } from 'lucide-react'
import { getButtonClassName } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CanvasZoomControls } from '@/features/feature-canvas/components/canvas-zoom-controls'
import { FloatingTools } from '@/features/feature-canvas/components/floating-tools'
import { AdaptiveGridBackground } from '@/features/feature-canvas/components/adaptive-grid-background'
import type {
  DesignCanvasState,
  DesignDevice,
  DesignScreen,
  ProjectDesignArtifact,
  ProjectDesignDirection,
} from '@/schemas/design'
import {
  clampZoom,
  computeFitView,
  computeFocusView,
  DESIGN_CANVAS_PADDING_PX,
  deviceForViewport,
  computeInitialPositions,
  hasOverlappingFrames,
  computeArrangeView,
  isLegacySeedLayout,
  isObsoleteWrappedLayout,
  headerScaleForZoom,
  resolveFrameBounds,
  resolveScreenViewport,
  screenDeltaToCanvas,
  zoomAtPoint,
  type CanvasPoint,
  type CanvasView,
  type FrameBounds,
} from '../domain/canvas-layout'
import {
  classifyWheelGesture,
  isCanvasControlTarget,
  isEditableTarget,
  normalizeWheelDelta,
} from '../domain/canvas-gesture'
import { resolveFrameDisplaySize, resolveScreenHtml } from '../domain/frame-document'
import {
  buildScreenNavigation,
  createPrototypeSessionId,
  type PrototypePreviewSession,
} from '../domain/prototype-navigation'
import { DesignFrame, DesignFrameScreenOverlay } from './design-frame'
import { FrameToolbar } from './frame-toolbar'
import { DesignFrameCodeDialog, DesignFramePreviewDialog } from './frame-dialogs'

export interface DesignCanvasLayoutPatch {
  screens?: readonly {
    id: string
    position?: CanvasPoint
    device?: DesignDevice
  }[]
  canvasState?: DesignCanvasState
}

export interface DesignCanvasProps {
  artifact: ProjectDesignArtifact
  onPersistLayout: (patch: DesignCanvasLayoutPatch) => void
  initialScreenId?: string
  /** Canonical feature titles for legacy navigation-label resolution. */
  featureTitles?: ReadonlyMap<string, string>
}

type CanvasTool = 'select' | 'hand'

interface PanGesture {
  startClient: CanvasPoint
  startPan: CanvasPoint
}

interface DragGesture {
  screenId: string
  startClient: CanvasPoint
  origin: CanvasPoint
  moved: boolean
}

const PERSIST_DEBOUNCE_MS = 600
const DRAG_THRESHOLD_PX = 3

/**
 * Functional Design Canvas (R38.34): infinite dot-grid surface, live
 * sandboxed HTML frames, Select/Hand tools, pointer-anchored zoom, and
 * trackpad-correct pan/zoom (p3 §5/§13–§17). Interaction state is local;
 * only final frame positions, device preferences, and the canvas viewport
 * are persisted through the existing project record (§25).
 */
export function DesignCanvas({
  artifact,
  onPersistLayout,
  initialScreenId,
  featureTitles,
}: DesignCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  })
  const sizeRef = useRef(size)
  sizeRef.current = size

  const storedViewport = artifact.canvasState?.viewport
  const [view, setView] = useState<CanvasView | null>(() =>
    storedViewport ? { zoom: storedViewport.zoom, pan: { ...storedViewport.pan } } : null,
  )
  const viewRef = useRef(view)
  viewRef.current = view

  const [tool, setTool] = useState<CanvasTool>('select')
  const [spacePan, setSpacePan] = useState(false)
  const panMode = tool === 'hand' || spacePan

  // R38.36 §14: a deep-linked screen (Task Inspector) wins the initial
  // selection; unresolved ids fall back to the stored selection.
  const requestedScreenId =
    initialScreenId && artifact.screens.some((screen) => screen.id === initialScreenId)
      ? initialScreenId
      : null
  const initialSelectedId = requestedScreenId ?? artifact.canvasState?.selectedScreenId ?? null
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    initialSelectedId && artifact.screens.some((screen) => screen.id === initialSelectedId)
      ? initialSelectedId
      : null,
  )
  const selectedRef = useRef(selectedId)
  selectedRef.current = selectedId

  // Local layout overrides keep drag/device commits instant while the
  // persisted record catches up; they never rewrite screen content.
  const [positionOverrides, setPositionOverrides] = useState<Record<string, CanvasPoint>>({})
  const [deviceOverrides, setDeviceOverrides] = useState<Record<string, DesignDevice>>({})

  const effectiveScreens = useMemo<DesignScreen[]>(
    () =>
      artifact.screens.map((screen) => {
        const position = positionOverrides[screen.id] ?? screen.position
        const device = deviceOverrides[screen.id] ?? screen.device
        return {
          ...screen,
          ...(position ? { position } : {}),
          ...(device ? { device } : {}),
        }
      }),
    [artifact.screens, positionOverrides, deviceOverrides],
  )

  const htmlByScreenId = useMemo(() => {
    const map = new Map<string, string>()
    // Legacy screens without stored HTML rebuild from the screen list:
    // every canonical screen feeds the app-shell navigation with its real
    // destination ID (R38.43), so the fallback document is navigable.
    const navigation = buildScreenNavigation(effectiveScreens)
    for (const screen of effectiveScreens) {
      map.set(
        screen.id,
        resolveScreenHtml({
          screen,
          direction: artifact.designDirection,
          featureTitles: [screen.name],
          criteriaTitles: [],
          navigation,
        }),
      )
    }
    return map
  }, [effectiveScreens, artifact.designDirection])

  // Actual rendered size per frame (R38.35.1 Part B): responsive width ×
  // trusted full-page height (document screens) or device viewport height
  // (app-shell screens) — derived from the same canonical document.
  const displaySizes = useMemo(() => {
    const map = new Map<string, { width: number; height: number }>()
    for (const screen of effectiveScreens) {
      map.set(screen.id, resolveFrameDisplaySize(screen, htmlByScreenId.get(screen.id) ?? ''))
    }
    return map
  }, [effectiveScreens, htmlByScreenId])

  const bounds = useMemo(
    () => resolveFrameBounds(effectiveScreens, displaySizes),
    [effectiveScreens, displaySizes],
  )
  const boundsRef = useRef(bounds)
  boundsRef.current = bounds

  const [dragPositions, setDragPositions] = useState<Record<string, CanvasPoint>>({})
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [panning, setPanning] = useState(false)
  const panGestureRef = useRef<PanGesture | null>(null)
  const dragGestureRef = useRef<DragGesture | null>(null)

  const [previewSession, setPreviewSession] = useState<PrototypePreviewSession | null>(null)
  const [codeId, setCodeId] = useState<string | null>(null)
  const [designSystemOpen, setDesignSystemOpen] = useState(false)

  // ---- Canvas viewport persistence (debounced, layout-only) ----
  const persistTimerRef = useRef<number | undefined>(undefined)
  const lastPersistedRef = useRef<string>(
    JSON.stringify({
      viewport: storedViewport ?? null,
      selectedScreenId: initialSelectedId,
    }),
  )
  const persistRef = useRef(onPersistLayout)
  persistRef.current = onPersistLayout

  const flushPersist = useCallback(() => {
    const currentView = viewRef.current
    if (!currentView) return
    const payload = JSON.stringify({
      viewport: { zoom: currentView.zoom, pan: currentView.pan },
      selectedScreenId: selectedRef.current,
    })
    if (payload === lastPersistedRef.current) return
    lastPersistedRef.current = payload
    persistRef.current({
      canvasState: {
        viewport: { zoom: currentView.zoom, pan: { ...currentView.pan } },
        selectedScreenId: selectedRef.current,
      },
    })
  }, [])

  useEffect(() => {
    if (!view) return
    window.clearTimeout(persistTimerRef.current ?? undefined)
    persistTimerRef.current = window.setTimeout(flushPersist, PERSIST_DEBOUNCE_MS)
    return () => window.clearTimeout(persistTimerRef.current ?? undefined)
  }, [view, selectedId, flushPersist])

  useEffect(() => {
    return () => {
      window.clearTimeout(persistTimerRef.current ?? undefined)
      flushPersist()
    }
  }, [flushPersist])

  // ---- Measurement + initial view ----
  useLayoutEffect(() => {
    const element = containerRef.current
    if (!element) return
    const measure = () => {
      setSize({ width: element.clientWidth, height: element.clientHeight })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // R38.36.2 §7: the initial view opens at a comfortable zoom on the
  // beginning of the horizontal row — never an automatic fit-all that
  // shrinks the whole row to a sliver. Stored viewports still win
  // (initialised above); Fit all remains available on request.
  useEffect(() => {
    if (view !== null || size.width === 0 || size.height === 0) return
    const first = boundsRef.current[0]
    setView(
      first
        ? {
            zoom: 1,
            pan: {
              x: DESIGN_CANVAS_PADDING_PX - first.x,
              y: DESIGN_CANVAS_PADDING_PX - first.y,
            },
          }
        : { zoom: 1, pan: { x: 0, y: 0 } },
    )
  }, [view, size])

  const initialFocusAppliedRef = useRef(false)
  // R38.36 §14: focus the deep-linked screen once, after the initial fit, so
  // the requested frame wins without disturbing later user navigation.
  useEffect(() => {
    if (initialFocusAppliedRef.current || !requestedScreenId) return
    if (view === null || size.width === 0 || size.height === 0) return
    const bound = boundsRef.current.find((entry) => entry.screenId === requestedScreenId)
    if (!bound) return
    initialFocusAppliedRef.current = true
    setView(computeFocusView(bound, size))
  }, [requestedScreenId, size, view])

  // ---- Wheel: native non-passive listener (§16) ----
  useEffect(() => {
    const hostElement = containerRef.current
    if (!hostElement) return
    const element: HTMLDivElement = hostElement

    function handleWheel(event: WheelEvent) {
      if (isCanvasControlTarget(event.target)) return
      const current = viewRef.current
      if (!current) return
      const rect = element.getBoundingClientRect()
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      const kind = classifyWheelGesture(event)
      event.preventDefault()

      if (kind === 'zoom') {
        const delta =
          event.deltaMode === 0
            ? event.deltaY
            : normalizeWheelDelta(event.deltaY, event.deltaMode, rect.height)
        const factor = Math.exp(-delta * 0.0015)
        setView(zoomAtPoint(current, point, current.zoom * factor))
      } else {
        const dx = normalizeWheelDelta(event.deltaX, event.deltaMode, rect.width)
        const dy = normalizeWheelDelta(event.deltaY, event.deltaMode, rect.height)
        setView({
          zoom: current.zoom,
          pan: { x: current.pan.x - dx, y: current.pan.y - dy },
        })
      }
    }

    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => element.removeEventListener('wheel', handleWheel)
  }, [])

  // ---- Keyboard: tools + temporary Space pan (§15) ----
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
          setSpacePan(true)
        }
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const key = event.key.toLowerCase()
      if (key === 'v') setTool('select')
      else if (key === 'h') setTool('hand')
      else if (key === 'escape') setSelectedId(null)
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.code === 'Space') setSpacePan(false)
    }

    function handleBlur() {
      setSpacePan(false)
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

  // ---- Pointer gestures: pan, select, drag ----
  function capturePointer(event: ReactPointerEvent<HTMLDivElement>) {
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Capture is a robustness aid; container handlers still receive the
      // gesture stream for all pointer types that reach this surface.
    }
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.button !== 1) return
    if (isCanvasControlTarget(event.target)) return
    const current = viewRef.current
    if (!current) return

    const startClient = { x: event.clientX, y: event.clientY }

    if (panMode || event.button === 1) {
      panGestureRef.current = { startClient, startPan: { ...current.pan } }
      setPanning(true)
      capturePointer(event)
      return
    }

    const frameElement = (event.target as Element).closest?.('[data-frame-id]')
    const screenId = frameElement instanceof HTMLElement ? frameElement.dataset.frameId : undefined

    if (screenId) {
      setSelectedId(screenId)
      const bound = boundsRef.current.find((entry) => entry.screenId === screenId)
      if (bound) {
        dragGestureRef.current = {
          screenId,
          startClient,
          origin: { x: bound.x, y: bound.y },
          moved: false,
        }
        capturePointer(event)
      }
      return
    }

    // Empty canvas: deselect (§13).
    setSelectedId(null)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const panGesture = panGestureRef.current
    if (panGesture) {
      const current = viewRef.current
      if (!current) return
      setView({
        zoom: current.zoom,
        pan: {
          x: panGesture.startPan.x + (event.clientX - panGesture.startClient.x),
          y: panGesture.startPan.y + (event.clientY - panGesture.startClient.y),
        },
      })
      return
    }

    const drag = dragGestureRef.current
    const current = viewRef.current
    if (!drag || !current) return
    const delta = {
      x: event.clientX - drag.startClient.x,
      y: event.clientY - drag.startClient.y,
    }
    if (!drag.moved && Math.hypot(delta.x, delta.y) <= DRAG_THRESHOLD_PX) {
      return
    }
    drag.moved = true
    setDraggingId(drag.screenId)
    const canvasDelta = screenDeltaToCanvas(delta, current.zoom)
    setDragPositions((previous) => ({
      ...previous,
      [drag.screenId]: {
        x: drag.origin.x + canvasDelta.x,
        y: drag.origin.y + canvasDelta.y,
      },
    }))
  }

  function handlePointerEnd() {
    if (panGestureRef.current) {
      panGestureRef.current = null
      setPanning(false)
      return
    }
    const drag = dragGestureRef.current
    if (!drag) return
    dragGestureRef.current = null
    setDraggingId(null)
    if (drag.moved) {
      const finalPosition = dragPositions[drag.screenId]
      if (finalPosition) {
        setPositionOverrides((previous) => ({
          ...previous,
          [drag.screenId]: finalPosition,
        }))
        onPersistLayout({
          screens: [{ id: drag.screenId, position: finalPosition }],
        })
      }
    }
    setDragPositions({})
  }

  // ---- Zoom commands ----
  const zoomAtCenter = useCallback((nextZoom: number) => {
    const current = viewRef.current
    const currentSize = sizeRef.current
    if (!current || currentSize.width === 0) return
    setView(
      zoomAtPoint(
        current,
        { x: currentSize.width / 2, y: currentSize.height / 2 },
        clampZoom(nextZoom),
      ),
    )
  }, [])

  const applyFit = useCallback(() => {
    const currentSize = sizeRef.current
    if (currentSize.width === 0 || currentSize.height === 0) return
    setView(computeFitView(boundsRef.current, currentSize))
  }, [])

  const applyFocusToSelected = useCallback(() => {
    const currentSize = sizeRef.current
    const id = selectedRef.current
    if (!id || currentSize.width === 0 || currentSize.height === 0) return
    const bound = boundsRef.current.find((entry) => entry.screenId === id)
    if (!bound) return
    setView(computeFocusView(bound, currentSize))
  }, [])

  function focusBound(bound: FrameBounds) {
    const currentSize = sizeRef.current
    if (currentSize.width === 0 || currentSize.height === 0) return
    setView(computeFocusView(bound, currentSize))
  }

  function handleDeviceChange(screenId: string, device: DesignDevice) {
    setDeviceOverrides((previous) => ({ ...previous, [screenId]: device }))
    onPersistLayout({ screens: [{ id: screenId, device }] })
  }

  /**
   * Explicit Arrange frames (R38.35.1 §7/§11, viewport recovery
   * R38.37 §2): deterministic single-row arrangement from actual
   * display sizes, persisted layout-only (positions + viewport — no
   * content/version change; screen IDs, names, HTML and device
   * variants are untouched). The viewport is recomputed from the NEW
   * bounds in the same step — never from stale pre-arrangement state —
   * so frames can never be arranged off-screen: the selected frame
   * stays visible, otherwise the view anchors at the row beginning.
   * Manual drag stays free at all times; this is the recovery path
   * when a resize or older layout leaves frames off-screen.
   */
  const arrangeAllFrames = useCallback(() => {
    const positions = computeInitialPositions(
      effectiveScreens.map((screen) => {
        const size = displaySizes.get(screen.id) ?? resolveScreenViewport(screen)
        return { id: screen.id, width: size.width, height: size.height, groupKey: screen.name }
      }),
    )
    const overrides: Record<string, CanvasPoint> = {}
    const patch: { id: string; position: CanvasPoint }[] = []
    for (const screen of effectiveScreens) {
      const position = positions.get(screen.id)
      if (!position) continue
      overrides[screen.id] = position
      patch.push({ id: screen.id, position })
    }
    if (patch.length === 0) return
    setPositionOverrides(overrides)
    const arrangedBounds = resolveFrameBounds(effectiveScreens, displaySizes, positions)
    const nextView = computeArrangeView(arrangedBounds, sizeRef.current, selectedRef.current)
    setView(nextView)
    const canvasState = {
      viewport: { zoom: nextView.zoom, pan: { x: nextView.pan.x, y: nextView.pan.y } },
      selectedScreenId: selectedRef.current,
    }
    // The debounced viewport persist below would send the identical
    // payload once `view` changes; record it so it stays a no-op.
    lastPersistedRef.current = JSON.stringify({
      viewport: canvasState.viewport,
      selectedScreenId: canvasState.selectedScreenId,
    })
    onPersistLayout({ screens: patch, canvasState })
  }, [displaySizes, effectiveScreens, onPersistLayout])

  // One-time automatic-layout correction (R38.35.1 §7, R38.36.2 §6):
  // layouts identifiable as obsolete automatic placement — the
  // pre-R38.34 seed grid when overlapping, or the exact superseded
  // wrapped flow layout — are arranged once, layout-only. Anything
  // else is treated as intentional manual placement and is never
  // rewritten automatically; Arrange frames remains the explicit
  // recovery action for it.
  const layoutCorrectedRef = useRef(false)
  useEffect(() => {
    if (layoutCorrectedRef.current) return
    if (isLegacySeedLayout(artifact.screens)) {
      if (!hasOverlappingFrames(resolveFrameBounds(artifact.screens, displaySizes))) return
      layoutCorrectedRef.current = true
      arrangeAllFrames()
      return
    }
    // The wrapped-layout check needs measured display sizes to
    // recompute the obsolete placement exactly; wait until every
    // frame has been measured before latching the one-time check.
    if (displaySizes.size < artifact.screens.length) return
    layoutCorrectedRef.current = true
    if (isObsoleteWrappedLayout(artifact.screens, displaySizes)) {
      arrangeAllFrames()
    }
  }, [artifact.screens, arrangeAllFrames, displaySizes])

  // Deleted/unavailable frames leave no orphaned overlays (R38.36.3 §5):
  // selection, dialogs, and drag state referencing a screen that no
  // longer exists are cleared as soon as the artifact changes.
  useEffect(() => {
    const ids = new Set(artifact.screens.map((screen) => screen.id))
    if (selectedId && !ids.has(selectedId)) setSelectedId(null)
    if (previewSession && !ids.has(previewSession.activeScreenId)) setPreviewSession(null)
    if (codeId && !ids.has(codeId)) setCodeId(null)
    if (draggingId && !ids.has(draggingId)) {
      setDraggingId(null)
      setDragPositions({})
    }
  }, [artifact.screens, selectedId, previewSession, codeId, draggingId])

  const screenById = useMemo(
    () => new Map(effectiveScreens.map((screen) => [screen.id, screen])),
    [effectiveScreens],
  )
  const codeScreen = codeId ? (screenById.get(codeId) ?? null) : null
  const currentZoom = view?.zoom ?? 1

  const startPreview = useCallback((screenId: string) => {
    setPreviewSession({
      sessionId: createPrototypeSessionId(),
      initialScreenId: screenId,
      activeScreenId: screenId,
    })
  }, [])

  const navigatePreview = useCallback((screenId: string) => {
    setPreviewSession((current) =>
      current && current.activeScreenId !== screenId
        ? { ...current, activeScreenId: screenId }
        : current,
    )
  }, [])

  return (
    <div
      ref={containerRef}
      data-testid="design-canvas"
      data-tool-mode={panMode ? 'pan' : 'select'}
      className={`feature-canvas-surface relative h-full w-full overflow-hidden ${
        panMode ? (panning ? 'cursor-grabbing' : 'cursor-grab') : ''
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
            ? {
                transform: `translate(${view.pan.x}px, ${view.pan.y}px) scale(${view.zoom})`,
              }
            : undefined
        }
      >
        {bounds.map((bound) => {
          const screen = screenById.get(bound.screenId)
          if (!screen) return null
          const dragPosition = dragPositions[bound.screenId]
          const renderedBound: FrameBounds = dragPosition
            ? { ...bound, x: dragPosition.x, y: dragPosition.y }
            : bound
          const selected = selectedId === bound.screenId
          return (
            <DesignFrame
              key={bound.screenId}
              screen={screen}
              bounds={renderedBound}
              html={htmlByScreenId.get(bound.screenId) ?? ''}
              selected={selected}
              dragging={draggingId === bound.screenId}
              panMode={panMode}
            />
          )
        })}
      </div>

      {/* Screen-space frame overlays (R38.36.3 §5): header (device icon +
          screen name, no dimension labels §4) and the selected frame's
          toolbar live OUTSIDE the scaled layer, projected from each
          frame's rendered bounds so they follow pan/zoom/drag exactly
          and disappear when their frame leaves the viewport. */}
      {view ? (
        <div className="pointer-events-none absolute inset-0 z-10">
          {bounds.map((bound) => {
            const screen = screenById.get(bound.screenId)
            if (!screen) return null
            const dragPosition = dragPositions[bound.screenId]
            const renderedBound: FrameBounds = dragPosition
              ? { ...bound, x: dragPosition.x, y: dragPosition.y }
              : bound
            const selected = selectedId === bound.screenId
            return (
              <DesignFrameScreenOverlay
                key={bound.screenId}
                screen={screen}
                bound={renderedBound}
                view={view}
                viewportSize={size}
                selected={selected}
                panMode={panMode}
                headerScale={headerScaleForZoom(view.zoom)}
                onSelectRequest={() => setSelectedId(bound.screenId)}
                toolbar={
                  <FrameToolbar
                    screenName={screen.name}
                    device={screen.device ?? deviceForViewport(resolveScreenViewport(screen))}
                    onPreview={() => startPreview(bound.screenId)}
                    onDeviceChange={(device) => handleDeviceChange(bound.screenId, device)}
                    onCode={() => setCodeId(bound.screenId)}
                    onFocus={() => focusBound(renderedBound)}
                  />
                }
              />
            )
          })}
        </div>
      ) : null}

      {/* Canvas tools (R38.35.1 §12–§14): the shared Feature/Task Canvas
          FloatingTools component itself, at the same top-left position —
          plus the Design-only Arrange frames recovery action. */}
      <div className="pointer-events-none absolute top-4 left-4 z-20">
        <div className="pointer-events-auto" onPointerDown={(event) => event.stopPropagation()}>
          <FloatingTools
            toolMode={panMode ? 'pan' : 'select'}
            onChangeToolMode={(mode) => setTool(mode === 'pan' ? 'hand' : 'select')}
            onArrangeFrames={arrangeAllFrames}
          />
        </div>
      </div>

      {/* Zoom controls (§17, R38.35.1 §12–§14): the shared Feature/Task
          Canvas controls at the same bottom-centre position. */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2">
        <div className="pointer-events-auto" onPointerDown={(event) => event.stopPropagation()}>
          <CanvasZoomControls
            zoom={currentZoom}
            hasSelection={selectedId !== null}
            onZoomIn={() => zoomAtCenter(currentZoom + 0.15)}
            onZoomOut={() => zoomAtCenter(currentZoom - 0.15)}
            onSelectZoomPreset={(preset) => zoomAtCenter(preset)}
            onFitToView={applyFit}
            onZoomToSelection={applyFocusToSelected}
          />
        </div>
      </div>

      {/* Design system reference (R38.35.2): labeled secondary control in the
          stationary canvas overlay; opens the visual design-system popover. */}
      <div className="pointer-events-none absolute top-4 right-4 z-20">
        <div className="pointer-events-auto" onPointerDown={(event) => event.stopPropagation()}>
          <Popover open={designSystemOpen} onOpenChange={setDesignSystemOpen}>
            <PopoverTrigger
              type="button"
              aria-label="Design system"
              className={getButtonClassName({ variant: 'secondary', size: 'sm' })}
            >
              <Palette className="size-4" aria-hidden="true" />
              Design system
              <ChevronDown
                className={`size-3.5 shrink-0 text-foreground-muted transition-transform ${designSystemOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="end"
              sideOffset={8}
              onPointerDown={(event) => event.stopPropagation()}
              className="w-[320px] max-w-[calc(100vw-2rem)] p-4"
            >
              <DesignSystemPanel direction={artifact.designDirection} />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <DesignFramePreviewDialog
        session={previewSession}
        screens={effectiveScreens}
        htmlByScreenId={htmlByScreenId}
        featureTitles={featureTitles}
        onNavigate={navigatePreview}
        onClose={() => setPreviewSession(null)}
      />
      <DesignFrameCodeDialog
        screen={codeScreen}
        html={codeScreen ? (htmlByScreenId.get(codeScreen.id) ?? '') : ''}
        onClose={() => setCodeId(null)}
      />
    </div>
  )
}

/**
 * Human-facing names for recorded design-system presets. Internal preset ids
 * (e.g. `web-app-default`) are never rendered to users (R38.35.2 §1).
 */
const PRESET_DISPLAY_NAMES: Record<string, string> = {
  'web-app-default': 'Web App',
  'mobile-app-default': 'Mobile App',
  'cross-platform-default': 'Cross-Platform',
  'app-default': 'App',
  'commerce-warm': 'Commerce',
  'booking-calm': 'Booking',
  editorial: 'Editorial',
  'finance-steady': 'Finance',
}

function humanizeIdentifier(identifier: string): string {
  const words = identifier
    .replace(/[-_]+/g, ' ')
    .split(' ')
    .map((word) => word.trim())
    .filter((word) => word.length > 0 && word.toLowerCase() !== 'default')
  if (words.length === 0) return 'Design system'
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

function designSystemDisplayName(presetId: string): string {
  return PRESET_DISPLAY_NAMES[presetId] ?? humanizeIdentifier(presetId)
}

/**
 * User-facing source presentation for the recorded direction (§9/§10):
 * never misrepresent an automatically resolved direction as a selected
 * preset, and never render internal preset/template ids raw.
 */
function designSystemSourcePresentation(direction: ProjectDesignDirection): {
  name: string
  caption: string
} {
  if (direction.websiteTemplate) {
    return { name: humanizeIdentifier(direction.websiteTemplate), caption: 'Website reference' }
  }
  if (direction.source === 'deterministic-default') {
    return { name: 'Automatic', caption: 'Project visual direction' }
  }
  return { name: designSystemDisplayName(direction.designSystemPreset), caption: 'Design system' }
}

function DesignSystemPanel({ direction }: { direction: ProjectDesignDirection }) {
  const sourcePresentation = designSystemSourcePresentation(direction)
  const { colorPalette, typography, tokens } = direction
  const fontFamily = typography.fallback
    ? `'${typography.primary}', ${typography.fallback}`
    : `'${typography.primary}', sans-serif`
  const radiusToken = tokens.radius ?? ''
  const radius = /^\d+(\.\d+)?(px|rem|%)$/.test(radiusToken) ? radiusToken : '8px'
  const baseSizeToken = tokens['font-size-base'] ?? ''
  const baseFontSize = /^\d+(\.\d+)?px$/.test(baseSizeToken) ? baseSizeToken : undefined
  const paletteRoles = [
    ['Primary', colorPalette.primary],
    ['Background', colorPalette.background],
    ['Surface', colorPalette.surface],
    ['Text', colorPalette.onSurface],
  ] as const
  const lineColor = `color-mix(in srgb, ${colorPalette.onSurface} 14%, ${colorPalette.surface})`

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[14px] font-semibold text-foreground">Design system</h2>
        <p className="mt-2 text-[15px] leading-5 font-semibold text-foreground">
          {sourcePresentation.name}
        </p>
        <p className="mt-0.5 text-[12px] leading-4 text-foreground-secondary">
          {sourcePresentation.caption}
        </p>
      </div>

      <div className="border-t border-border" aria-hidden="true" />

      <section aria-label="Typography">
        <h3 className="text-[12px] font-medium text-foreground-secondary">Typography</h3>
        <p
          aria-hidden="true"
          className="mt-2 text-[34px] leading-none text-foreground"
          style={{ fontFamily }}
        >
          Aa
        </p>
        <p className="mt-1.5 text-[13px] font-medium text-foreground">{typography.primary}</p>
      </section>

      <div className="border-t border-border" aria-hidden="true" />

      <section aria-label="Color palette">
        <h3 className="text-[12px] font-medium text-foreground-secondary">Color palette</h3>
        <ul className="mt-2 grid grid-cols-4 gap-2">
          {paletteRoles.map(([label, value]) => (
            <li key={label}>
              <span
                aria-hidden="true"
                className="block h-9 rounded-[6px] border border-border"
                style={{ backgroundColor: value }}
              />
              <span className="mt-1 block text-center text-[11px] leading-4 text-foreground-secondary">
                {label}
              </span>
              <span className="block text-center text-[11px] leading-4 text-foreground-muted">
                {value}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="border-t border-border" aria-hidden="true" />

      <section aria-label="Components">
        <h3 className="text-[12px] font-medium text-foreground-secondary">Components</h3>
        <div className="mt-2 flex items-center gap-2">
          <span
            className="inline-flex items-center px-3 py-1.5 text-[13px] leading-4 font-semibold"
            style={{
              fontFamily,
              backgroundColor: colorPalette.primary,
              color: '#ffffff',
              borderRadius: radius,
            }}
          >
            Primary
          </span>
          <span
            className="inline-flex items-center px-3 py-1.5 text-[13px] leading-4 font-semibold"
            style={{
              fontFamily,
              backgroundColor: colorPalette.surface,
              color: colorPalette.onSurface,
              border: `1px solid ${lineColor}`,
              borderRadius: radius,
            }}
          >
            Secondary
          </span>
        </div>
        <div
          aria-hidden="true"
          className="mt-2 px-3 py-2 text-[13px] leading-4"
          style={{
            fontFamily,
            fontSize: baseFontSize,
            backgroundColor: colorPalette.surface,
            color: `color-mix(in srgb, ${colorPalette.onSurface} 55%, ${colorPalette.surface})`,
            border: `1px solid ${lineColor}`,
            borderRadius: radius,
          }}
        >
          Input field
        </div>
      </section>
    </div>
  )
}
