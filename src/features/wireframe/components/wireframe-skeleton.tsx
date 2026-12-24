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
import { CanvasToolbar } from '@/features/feature-canvas/components/canvas-toolbar'
import type { CanvasToolMode } from '@/features/feature-canvas/store/feature-canvas-store'
import {
  classifyWheelGesture,
  isCanvasControlTarget,
  normalizeWheelDelta,
} from '@/features/design/domain/canvas-gesture'
import type { CanvasView } from '@/features/design/domain/canvas-layout'
import {
  computeWireframeFitViewport,
  computeWireframeFrameSize,
  computeWireframePositions,
} from '../domain/wireframe-composer'
import type { WireframeDevice, WireframeLayoutType } from '../domain/wireframe-schema'
import {
  clampWireframeZoom,
  computeWireframeInitialFocusView,
  WIREFRAME_MAX_ZOOM,
  WIREFRAME_MIN_ZOOM,
  zoomWireframeViewAtPoint,
} from '../domain/wireframe-viewport'

const FRAME_HEADER = 28

interface SkeletonPage {
  pageId: string
  device: WireframeDevice
  layout: WireframeLayoutType
}

function skeletonPages(device: WireframeDevice): SkeletonPage[] {
  return [
    { pageId: 'skeleton-page-1', device, layout: 'dashboard' },
    { pageId: 'skeleton-page-2', device, layout: 'table-list' },
    { pageId: 'skeleton-page-3', device, layout: 'form' },
  ]
}

function SkeletonFrame({
  page,
  position,
}: {
  page: SkeletonPage
  position: { x: number; y: number }
}) {
  const size = computeWireframeFrameSize(page.device, page.layout)
  const compact = page.device === 'mobile'
  return (
    <div
      aria-hidden="true"
      data-wireframe-skeleton-frame={page.layout}
      style={{
        position: 'absolute',
        left: position.x,
        top: position.y,
        width: size.width,
        height: size.height + FRAME_HEADER,
      }}
      className="scope-skeleton-node overflow-hidden rounded-[8px] border border-border bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
    >
      <div className="flex h-[28px] items-center justify-between border-b border-border bg-surface-muted px-3">
        <span className="scope-skeleton-bar h-2 w-[34%] rounded-full" />
        <span className="scope-skeleton-bar h-2 w-[12%] rounded-full" />
      </div>
      <div className="flex h-[calc(100%-28px)] min-h-0">
        {!compact ? (
          <div className="flex w-[18%] shrink-0 flex-col gap-2 border-r border-border bg-surface-muted/60 p-3">
            <span className="scope-skeleton-bar h-2 w-[72%] rounded-full" />
            <span className="scope-skeleton-bar h-2 w-[58%] rounded-full" />
            <span className="scope-skeleton-bar h-2 w-[66%] rounded-full" />
            <span className="scope-skeleton-bar h-2 w-[48%] rounded-full" />
          </div>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-3">
          <div className="flex items-center gap-2">
            <span className="scope-skeleton-bar h-3 w-[30%] rounded-full" />
            <span className="scope-skeleton-bar ml-auto h-3 w-[16%] rounded-full" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((item) => (
              <span
                key={item}
                className="scope-skeleton-bar h-10 rounded-[5px] border border-border/60"
              />
            ))}
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            {[0, 1, 2, 3].map((row) => (
              <span key={row} className="scope-skeleton-bar h-5 w-full rounded-[4px]" />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export interface WireframeSkeletonCanvasProps {
  device: WireframeDevice
}

/**
 * Artifact-specific Wireframe placeholder. Reuses the canonical frame
 * dimensions, device presentation, frame spacing, viewport logic, grid, and
 * toolbar. It is presentation-only and never enters canonical state.
 */
export function WireframeSkeletonCanvas({ device }: WireframeSkeletonCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [view, setView] = useState<CanvasView | null>(null)
  const [toolMode, setToolMode] = useState<CanvasToolMode>('select')
  const [panning, setPanning] = useState(false)
  const viewRef = useRef(view)
  viewRef.current = view
  const panRef = useRef<{ x: number; y: number; start: { x: number; y: number } } | null>(null)
  const sizeRef = useRef(size)
  sizeRef.current = size

  const pages = useMemo(() => skeletonPages(device), [device])
  const positions = useMemo(() => computeWireframePositions(pages), [pages])

  useLayoutEffect(() => {
    const element = containerRef.current
    if (!element) return undefined
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const fitView = useCallback((): CanvasView | null => {
    const currentSize = sizeRef.current
    if (currentSize.width <= 0 || currentSize.height <= 0) return null
    const fit = computeWireframeFitViewport(
      pages.map((page) => ({ ...page, position: positions[page.pageId] ?? { x: 96, y: 96 } })),
      currentSize.width,
      currentSize.height,
    )
    return { zoom: fit.zoom, pan: { x: fit.x, y: fit.y } }
  }, [pages, positions])

  useEffect(() => {
    if (view || size.width <= 0 || size.height <= 0) return
    const bounds = pages.map((page) => {
      const frame = computeWireframeFrameSize(page.device, page.layout)
      const position = positions[page.pageId] ?? { x: 96, y: 96 }
      return { ...position, width: frame.width, height: frame.height + FRAME_HEADER }
    })
    setView(computeWireframeInitialFocusView(bounds, size))
  }, [pages, positions, size, view])

  useEffect(() => {
    const element = containerRef.current
    if (!element) return undefined
    const host = element
    function handleWheel(event: WheelEvent) {
      if (isCanvasControlTarget(event.target)) return
      const current = viewRef.current
      if (!current) return
      event.preventDefault()
      const rect = host.getBoundingClientRect()
      if (classifyWheelGesture(event) === 'zoom') {
        const delta = normalizeWheelDelta(event.deltaY, event.deltaMode, rect.height)
        const factor = Math.exp(-delta * 0.0015)
        setView(
          zoomWireframeViewAtPoint(
            current,
            { x: event.clientX - rect.left, y: event.clientY - rect.top },
            current.zoom * factor,
          ),
        )
        return
      }
      const dx = normalizeWheelDelta(event.deltaX, event.deltaMode, rect.width)
      const dy = normalizeWheelDelta(event.deltaY, event.deltaMode, rect.height)
      setView({ zoom: current.zoom, pan: { x: current.pan.x - dx, y: current.pan.y - dy } })
    }
    host.addEventListener('wheel', handleWheel, { passive: false })
    return () => host.removeEventListener('wheel', handleWheel)
  }, [])

  const zoomAtCenter = (nextZoom: number) => {
    const current = viewRef.current
    const currentSize = sizeRef.current
    if (!current || currentSize.width <= 0) return
    setView(
      zoomWireframeViewAtPoint(
        current,
        { x: currentSize.width / 2, y: currentSize.height / 2 },
        nextZoom,
      ),
    )
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.button !== 1) return
    if (isCanvasControlTarget(event.target)) return
    const current = viewRef.current
    if (!current) return
    panRef.current = {
      x: current.pan.x,
      y: current.pan.y,
      start: { x: event.clientX, y: event.clientY },
    }
    setPanning(true)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const pan = panRef.current
    const current = viewRef.current
    if (!pan || !current) return
    setView({
      zoom: current.zoom,
      pan: {
        x: pan.x + (event.clientX - pan.start.x),
        y: pan.y + (event.clientY - pan.start.y),
      },
    })
  }

  function handlePointerEnd() {
    panRef.current = null
    setPanning(false)
  }

  const currentZoom = view?.zoom ?? 1
  return (
    <div
      ref={containerRef}
      data-testid="wireframe-skeleton-canvas"
      className={`wireframe-canvas-surface relative h-full w-full overflow-hidden ${
        panning ? 'cursor-grabbing' : ''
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
        {pages.map((page) => (
          <SkeletonFrame
            key={page.pageId}
            page={page}
            position={positions[page.pageId] ?? { x: 96, y: 96 }}
          />
        ))}
      </div>
      <div
        className="pointer-events-none absolute bottom-4 left-1/2 z-20 w-max max-w-[calc(100%-24px)] -translate-x-1/2"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="pointer-events-auto">
          <CanvasToolbar
            ariaLabel="Wireframe canvas tools"
            toolMode={toolMode}
            onToolModeChange={setToolMode}
            zoom={currentZoom}
            minZoom={WIREFRAME_MIN_ZOOM}
            maxZoom={WIREFRAME_MAX_ZOOM}
            hasSelection={false}
            selectedDevice={null}
            onZoomIn={() => zoomAtCenter(currentZoom + 0.15)}
            onZoomOut={() => zoomAtCenter(currentZoom - 0.15)}
            onSelectZoomPreset={(preset) =>
              zoomAtCenter(Math.max(WIREFRAME_MIN_ZOOM, Math.min(WIREFRAME_MAX_ZOOM, preset)))
            }
            onFitToView={() => {
              const next = fitView()
              if (next) setView({ zoom: clampWireframeZoom(next.zoom), pan: next.pan })
            }}
            onZoomToSelection={() => undefined}
          />
        </div>
      </div>
    </div>
  )
}

export function resolveSkeletonDevice(input: {
  platform?: string | null
  savedDevice?: WireframeDevice | null
}): WireframeDevice {
  if (input.savedDevice) return input.savedDevice
  if (input.platform === 'mobile') return 'mobile'
  if (input.platform === 'multi-platform') return 'tablet'
  return 'desktop'
}
