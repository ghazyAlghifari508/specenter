import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { copyText } from '@/lib/clipboard'
import type { MermaidErrorStage } from './mermaid-runtime'
import type { SpecDiagram } from '../domain/spec-diagrams'

const controlClass =
  'rounded-md px-2 py-1 text-xs text-foreground-secondary hover:bg-surface-hover aria-pressed:bg-surface-selected aria-pressed:text-foreground focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40'

function Canvas({
  svg,
  zoom,
  setZoom,
  fit,
  setFit,
  expanded,
  pan,
  fitRequest,
}: {
  svg: string
  zoom: number
  setZoom: (zoom: number) => void
  fit: boolean
  setFit: (fit: boolean) => void
  expanded: boolean
  pan: RefObject<{ left: number; top: number }>
  fitRequest: number
}) {
  const region = useRef<HTMLDivElement>(null)
  const artwork = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const [size, setSize] = useState({ width: 1, height: 1 })
  useLayoutEffect(() => {
    const viewBox = artwork.current
      ?.querySelector('svg')
      ?.getAttribute('viewBox')
      ?.split(/[ ,]+/)
      .map(Number)
    const width = viewBox?.[2] ?? 0
    const height = viewBox?.[3] ?? 0
    const element = region.current
    if (!element || width <= 0 || height <= 0) return
    setSize({ width, height })
    const update = () => {
      if (fit)
        setZoom(
          Math.min(
            1,
            Math.max(
              0.05,
              Math.min((element.clientWidth - 24) / width, (element.clientHeight - 24) / height),
            ),
          ),
        )
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [svg, fit, setZoom, fitRequest])
  useLayoutEffect(() => {
    if (!region.current) return
    region.current.scrollLeft = pan.current.left
    region.current.scrollTop = pan.current.top
  }, [pan, size.width, size.height, fitRequest])

  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.pointerType === 'touch' && !expanded)) return
    const element = event.currentTarget
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: element.scrollLeft,
      top: element.scrollTop,
    }
    element.setPointerCapture(event.pointerId)
    setFit(false)
  }

  function movePan(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    event.currentTarget.scrollLeft = drag.current.left + drag.current.x - event.clientX
    event.currentTarget.scrollTop = drag.current.top + drag.current.y - event.clientY
  }

  return (
    <div
      ref={region}
      role="region"
      aria-label="Diagram viewport. Drag or use arrow keys to pan."
      tabIndex={0}
      className={`min-w-0 overflow-hidden bg-canvas-background cursor-grab active:cursor-grabbing ${expanded ? 'touch-none' : 'touch-pan-y'} focus-visible:outline-2 focus-visible:outline-accent ${expanded ? 'h-[65vh]' : 'h-[340px]'}`}
      onScroll={(event) => {
        pan.current = { left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop }
      }}
      onPointerDown={startPan}
      onPointerMove={movePan}
      onPointerUp={() => {
        drag.current = null
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
      onLostPointerCapture={() => {
        drag.current = null
      }}
      onKeyDown={(event) => {
        const delta = {
          ArrowUp: [0, -40],
          ArrowDown: [0, 40],
          ArrowLeft: [-40, 0],
          ArrowRight: [40, 0],
        }[event.key]
        if (!delta) return
        event.preventDefault()
        setFit(false)
        event.currentTarget.scrollBy(delta[0] ?? 0, delta[1] ?? 0)
      }}
    >
      <div
        className="flex min-h-full min-w-full items-center justify-center p-3"
        style={{
          width: Math.max(size.width * zoom + 24, 1),
          height: Math.max(size.height * zoom + 24, 1),
        }}
      >
        <div
          ref={artwork}
          role="img"
          aria-label="Technical diagram. Structured details and Mermaid source are available."
          className="shrink-0 [&_svg]:block [&_svg]:h-full [&_svg]:w-full [&_svg]:max-w-none"
          style={{ width: size.width * zoom, height: size.height * zoom }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </div>
  )
}

export function InteractiveSpecDiagram({
  diagram,
  svg,
  pending,
  renderError,
  retry,
  sourceValid,
  onInspect,
}: {
  diagram: SpecDiagram
  svg: string | null
  pending: boolean
  renderError: MermaidErrorStage | null
  retry: () => void
  sourceValid: boolean
  onInspect?: (item: string) => void
}) {
  const [mode, setMode] = useState<'visual' | 'source'>('visual')
  const [expanded, setExpanded] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [fit, setFit] = useState(true)
  const [fitRequest, setFitRequest] = useState(0)
  const inlinePan = useRef({ left: 0, top: 0 })
  const expandedPan = useRef({ left: 0, top: 0 })
  const inlineViewport = useRef({ zoom: 1, fit: true })
  const expandButton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [inlineHeight, setInlineHeight] = useState(340)
  const openExpanded = () => {
    inlineViewport.current = { zoom, fit }
    expandedPan.current = { ...inlinePan.current }
    setInlineHeight(panel.current?.getBoundingClientRect().height || 340)
    setExpanded(true)
  }
  const closeExpanded = () => {
    setExpanded(false)
    setZoom(inlineViewport.current.zoom)
    setFit(inlineViewport.current.fit)
    requestAnimationFrame(() => expandButton.current?.focus({ preventScroll: true }))
  }
  const [selected, setSelected] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const detail = diagram.details.find((item) => item.label === selected)
  const source = diagram.source
  const changeZoom = (value: number) => {
    setFit(false)
    setZoom(Math.min(3, Math.max(0.05, value)))
  }
  const toolbar = (
    <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 border-b border-border bg-surface-subtle">
      <button
        type="button"
        className={controlClass}
        aria-pressed={mode === 'visual'}
        onClick={() => setMode('visual')}
      >
        Visual
      </button>
      {sourceValid && source ? (
        <button
          type="button"
          className={controlClass}
          aria-pressed={mode === 'source'}
          onClick={() => setMode('source')}
        >
          Mermaid
        </button>
      ) : null}
      <div className="flex-1" />
      {sourceValid && source ? (
        <button
          type="button"
          className={controlClass}
          onClick={async () => {
            try {
              await copyText(source)
              setCopyStatus('Source copied.')
            } catch {
              setCopyStatus('Could not copy source.')
            }
          }}
        >
          Copy source
        </button>
      ) : null}
      {!expanded && svg ? (
        <button type="button" ref={expandButton} className={controlClass} onClick={openExpanded}>
          Expand
        </button>
      ) : null}
    </div>
  )
  const body = (
    <>
      {toolbar}
      {mode === 'source' && sourceValid && source ? (
        <pre className="max-h-[65vh] overflow-auto whitespace-pre p-3 font-mono text-xs">
          <code>{source}</code>
        </pre>
      ) : svg ? (
        <>
          <Canvas
            svg={svg}
            zoom={zoom}
            setZoom={setZoom}
            fit={fit}
            setFit={setFit}
            expanded={expanded}
            pan={expanded ? expandedPan : inlinePan}
            fitRequest={fitRequest}
          />
          <div className="flex flex-wrap items-center gap-1 border-t border-border p-2">
            <button
              type="button"
              aria-label="Zoom out"
              className={controlClass}
              onClick={() => changeZoom(zoom / 1.2)}
              disabled={zoom <= 0.05}
            >
              −
            </button>
            <span className="text-xs tabular-nums" aria-live="polite">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              className={controlClass}
              onClick={() => changeZoom(zoom * 1.2)}
              disabled={zoom >= 3}
            >
              +
            </button>
            <button
              type="button"
              className={controlClass}
              onClick={() => {
                const pan = expanded ? expandedPan : inlinePan
                pan.current = { left: 0, top: 0 }
                setFit(true)
                setFitRequest((value) => value + 1)
              }}
            >
              Fit
            </button>
          </div>
        </>
      ) : (
        <div className="p-4 text-xs text-foreground-secondary" role="status">
          {pending
            ? 'Preparing diagram…'
            : (diagram.error ??
              (renderError === 'syntax'
                ? 'Portable diagram source did not pass Mermaid syntax validation. The specification tables remain available.'
                : renderError === 'source'
                  ? 'This diagram source is unsupported or exceeds renderer limits. The specification tables remain available.'
                  : 'Diagram could not be rendered.'))}
          {renderError === 'render' && source ? (
            <button type="button" className={controlClass} onClick={retry}>
              Retry rendering
            </button>
          ) : null}
        </div>
      )}
      {diagram.details.length ? (
        <div className="border-t border-border p-2 text-xs">
          <label className="flex flex-wrap items-center gap-2">
            Inspect
            <select
              className="max-w-full rounded-md border border-border bg-surface p-1 text-foreground"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">Choose an item</option>
              {diagram.details.map((item) => (
                <option key={item.label} value={item.label}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {detail && onInspect ? (
            <button
              type="button"
              className={controlClass}
              onClick={() => {
                if (expanded) closeExpanded()
                onInspect(detail.label)
              }}
            >
              Edit with AI
            </button>
          ) : null}
          {detail ? (
            <ul className="mt-2 space-y-1 break-words">
              {detail.lines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <span className="sr-only" role="status">
        {copyStatus}
      </span>
      {copyStatus ? (
        <p className="px-3 pb-2 text-xs text-foreground-secondary">{copyStatus}</p>
      ) : null}
    </>
  )
  return (
    <div
      contentEditable={false}
      className="my-4 min-w-0 max-w-full rounded-lg border border-border bg-surface text-foreground"
      aria-label={diagram.title}
    >
      <div ref={panel} style={expanded ? { minHeight: inlineHeight } : undefined}>
        {expanded ? null : body}
      </div>
      <Dialog
        open={expanded}
        onOpenChange={(open) => {
          if (!open) closeExpanded()
        }}
      >
        <DialogContent className="w-[min(1100px,calc(100vw-2rem))] max-h-[95vh] overflow-auto">
          <DialogTitle>{diagram.title}</DialogTitle>
          {expanded ? body : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
