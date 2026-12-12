import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Palette } from 'lucide-react'
import { CanvasZoomControls } from '@/features/feature-canvas/components/canvas-zoom-controls'
import { FloatingTools } from '@/features/feature-canvas/components/floating-tools'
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
  deviceForViewport,
  computeInitialPositions,
  hasOverlappingFrames,
  isLegacySeedLayout,
  labelScaleForZoom,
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
import { DesignFrame } from './design-frame'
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
export function DesignCanvas({ artifact, onPersistLayout }: DesignCanvasProps) {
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

  const initialSelectedId = artifact.canvasState?.selectedScreenId ?? null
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
    for (const screen of effectiveScreens) {
      map.set(
        screen.id,
        resolveScreenHtml({
          screen,
          direction: artifact.designDirection,
          featureTitles: [screen.name],
          criteriaTitles: [],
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

  const [previewId, setPreviewId] = useState<string | null>(null)
  const [codeId, setCodeId] = useState<string | null>(null)
  const [directionOpen, setDirectionOpen] = useState(false)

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

  // ---- Measurement + initial fit ----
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

  useEffect(() => {
    if (view !== null || size.width === 0 || size.height === 0) return
    setView(computeFitView(boundsRef.current, size))
  }, [view, size])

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
   * Explicit Arrange frames (R38.35.1 §7/§11): deterministic
   * non-overlapping arrangement from actual display sizes, persisted
   * layout-only (positions only — no content/version change). Manual
   * drag stays free at all times; this is the recovery path when a
   * resize or older layout leaves frames intersecting.
   */
  const arrangeAllFrames = useCallback(() => {
    const positions = computeInitialPositions(
      effectiveScreens.map((screen) => {
        const size = displaySizes.get(screen.id) ?? resolveScreenViewport(screen)
        return { id: screen.id, width: size.width, height: size.height }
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
    setPositionOverrides(overrides)
    onPersistLayout({ screens: patch })
  }, [displaySizes, effectiveScreens, onPersistLayout])

  // One-time legacy-layout correction (R38.35.1 §7): projects whose
  // frames still sit on the pre-R38.34 automatic seed grid and overlap
  // are arranged once, layout-only. Anything else is treated as
  // intentional manual placement and never rewritten automatically.
  const legacyCorrectedRef = useRef(false)
  useEffect(() => {
    if (legacyCorrectedRef.current) return
    legacyCorrectedRef.current = true
    if (!isLegacySeedLayout(artifact.screens)) return
    if (!hasOverlappingFrames(resolveFrameBounds(artifact.screens, displaySizes))) return
    arrangeAllFrames()
  }, [artifact.screens, arrangeAllFrames, displaySizes])

  const screenById = useMemo(
    () => new Map(effectiveScreens.map((screen) => [screen.id, screen])),
    [effectiveScreens],
  )
  const previewScreen = previewId ? (screenById.get(previewId) ?? null) : null
  const codeScreen = codeId ? (screenById.get(codeId) ?? null) : null
  const currentZoom = view?.zoom ?? 1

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
      <div className="feature-canvas-dot-grid" aria-hidden="true" />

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
              labelScale={labelScaleForZoom(currentZoom)}
              onSelectRequest={() => setSelectedId(bound.screenId)}
              toolbar={
                <FrameToolbar
                  screenName={screen.name}
                  zoom={currentZoom}
                  device={screen.device ?? deviceForViewport(resolveScreenViewport(screen))}
                  onPreview={() => setPreviewId(bound.screenId)}
                  onDeviceChange={(device) => handleDeviceChange(bound.screenId, device)}
                  onCode={() => setCodeId(bound.screenId)}
                  onFocus={() => focusBound(renderedBound)}
                />
              }
            />
          )
        })}
      </div>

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

      {/* Design Direction reference (§26): read-only, inspectable. */}
      <div
        className="absolute bottom-4 left-4 z-30"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Design direction"
          aria-pressed={directionOpen}
          title="Design direction"
          onClick={() => setDirectionOpen((open) => !open)}
          className="inline-flex size-9 items-center justify-center rounded-[10px] border border-border bg-canvas-surface text-foreground shadow-[var(--shadow-composer)] transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Palette className="size-4" aria-hidden="true" />
        </button>
        {directionOpen ? <DesignDirectionPanel direction={artifact.designDirection} /> : null}
      </div>

      <DesignFramePreviewDialog
        screen={previewScreen}
        html={previewScreen ? (htmlByScreenId.get(previewScreen.id) ?? '') : ''}
        onClose={() => setPreviewId(null)}
      />
      <DesignFrameCodeDialog
        screen={codeScreen}
        html={codeScreen ? (htmlByScreenId.get(codeScreen.id) ?? '') : ''}
        onClose={() => setCodeId(null)}
      />
    </div>
  )
}

function DesignDirectionPanel({ direction }: { direction: ProjectDesignDirection }) {
  const palette = [
    ['Primary', direction.colorPalette.primary],
    ['Background', direction.colorPalette.background],
    ['Surface', direction.colorPalette.surface],
    ['On surface', direction.colorPalette.onSurface],
  ] as const
  const tokenEntries = Object.entries(direction.tokens)

  return (
    <section
      aria-label="Design direction"
      className="absolute bottom-14 left-0 w-[320px] max-w-[calc(100vw-2rem)] rounded-[10px] border border-border bg-surface-elevated p-4 shadow-[var(--shadow-composer)]"
    >
      <h2 className="text-[14px] font-semibold text-foreground">Design direction</h2>
      <dl className="mt-3 space-y-2 text-[13px]">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-foreground-secondary">Preset</dt>
          <dd className="font-medium text-foreground">{direction.designSystemPreset}</dd>
          <dd className="text-foreground-secondary">
            ({direction.source === 'selected' ? 'Selected direction' : 'Default direction'})
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-foreground-secondary">Template</dt>
          <dd className="font-medium text-foreground">
            {direction.websiteTemplate ?? 'None recorded'}
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-foreground-secondary">Typography</dt>
          <dd className="text-foreground">
            {direction.typography.primary}
            <span className="text-foreground-secondary">
              {' '}
              · fallback {direction.typography.fallback}
            </span>
          </dd>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <dt className="text-foreground-secondary">Palette</dt>
          {palette.map(([label, value]) => (
            <dd key={label} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block size-3.5 rounded-full border border-border"
                style={{ backgroundColor: value }}
              />
              <span className="text-foreground">
                {label} <span className="text-foreground-secondary">{value}</span>
              </span>
            </dd>
          ))}
        </div>
        {tokenEntries.length > 0 ? (
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-foreground-secondary">Tokens</dt>
            <dd className="text-foreground">
              {tokenEntries.map(([name, value]) => `${name}: ${value}`).join(' · ')}
            </dd>
          </div>
        ) : null}
      </dl>
      {direction.guidelines.length > 0 ? (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-foreground-secondary">
          {direction.guidelines.map((guideline) => (
            <li key={guideline}>{guideline}</li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
