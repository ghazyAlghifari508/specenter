import { Hand, Maximize2, Minus, MousePointer2, Plus } from 'lucide-react'
import { cn } from '@/lib/cn'
import {
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
} from '@/features/feature-canvas/components/canvas-zoom-controls'

export interface SitemapToolbarProps {
  toolMode: 'select' | 'pan'
  zoom: number
  onChangeToolMode: (mode: 'select' | 'pan') => void
  onZoomIn: () => void
  onZoomOut: () => void
  onFitToView: () => void
}

export function SitemapToolbar({
  toolMode,
  zoom,
  onChangeToolMode,
  onZoomIn,
  onZoomOut,
  onFitToView,
}: SitemapToolbarProps) {
  const percent = Math.round(zoom * 100)
  const buttonClass =
    'inline-flex size-7 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent'
  return (
    <div
      role="toolbar"
      aria-label="Sitemap canvas controls"
      className="nodrag nopan nowheel flex h-9 items-center gap-0.5 rounded-[10px] border border-border bg-canvas-surface px-1 shadow-[var(--shadow-composer)]"
    >
      <button
        type="button"
        aria-label="Select tool"
        title="Select (V)"
        aria-pressed={toolMode === 'select'}
        onClick={() => onChangeToolMode('select')}
        className={cn(
          buttonClass,
          toolMode === 'select'
            ? 'bg-accent-soft text-accent'
            : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
        )}
      >
        <MousePointer2 className="size-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Pan tool"
        title="Pan (H)"
        aria-pressed={toolMode === 'pan'}
        onClick={() => onChangeToolMode('pan')}
        className={cn(
          buttonClass,
          toolMode === 'pan'
            ? 'bg-accent-soft text-accent'
            : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
        )}
      >
        <Hand className="size-3.5" aria-hidden="true" />
      </button>

      <div className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />

      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out"
        disabled={zoom <= MIN_CANVAS_ZOOM + 0.001}
        onClick={onZoomOut}
        className={cn(
          buttonClass,
          'text-foreground-secondary hover:bg-surface-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40',
        )}
      >
        <Minus className="size-3.5" aria-hidden="true" />
      </button>

      <span
        aria-label={`Zoom level ${percent}%`}
        className="inline-flex h-7 min-w-[44px] items-center justify-center px-1 text-[12px] font-medium tabular-nums text-foreground"
      >
        {percent}%
      </span>

      <button
        type="button"
        aria-label="Zoom in"
        title="Zoom in"
        disabled={zoom >= MAX_CANVAS_ZOOM - 0.001}
        onClick={onZoomIn}
        className={cn(
          buttonClass,
          'text-foreground-secondary hover:bg-surface-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40',
        )}
      >
        <Plus className="size-3.5" aria-hidden="true" />
      </button>

      <div className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />

      <button
        type="button"
        aria-label="Fit canvas to view"
        title="Fit to view"
        onClick={onFitToView}
        className="inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Maximize2 className="size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Fit</span>
      </button>
    </div>
  )
}
