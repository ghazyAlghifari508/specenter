import { ChevronDown, Maximize2, Minus, Plus } from 'lucide-react'
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from '../domain/hierarchy-schema'
import { cn } from '@/lib/cn'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.5, 2] as const
export { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM }

export interface CanvasZoomControlsProps {
  zoom: number
  hasSelection: boolean
  minZoom?: number
  maxZoom?: number
  /** Render without the outer floating pill when composed into a larger toolbar. */
  chrome?: boolean
  onZoomIn: () => void
  onZoomOut: () => void
  onSelectZoomPreset: (zoom: number) => void
  onFitToView: () => void
  onZoomToSelection: () => void
}

export function CanvasZoomControls({
  zoom,
  hasSelection,
  minZoom = MIN_CANVAS_ZOOM,
  maxZoom = MAX_CANVAS_ZOOM,
  chrome = true,
  onZoomIn,
  onZoomOut,
  onSelectZoomPreset,
  onFitToView,
  onZoomToSelection,
}: CanvasZoomControlsProps) {
  const percent = Math.round(zoom * 100)

  return (
    <div
      role="group"
      aria-label="Canvas zoom controls"
      className={cn(
        'nodrag nopan nowheel flex items-center gap-0.5',
        chrome
          ? 'h-9 rounded-[10px] border border-border bg-canvas-surface px-1 shadow-[var(--shadow-composer)]'
          : 'h-8',
      )}
    >
      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out"
        disabled={zoom <= minZoom + 0.001}
        onClick={onZoomOut}
        className="inline-flex size-7 items-center justify-center rounded-[7px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Minus className="size-3.5" aria-hidden="true" />
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Zoom level presets"
          className="inline-flex h-7 items-center gap-1 rounded-[7px] px-2 text-[12px] font-medium tabular-nums text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
        >
          <span>{percent}%</span>
          <ChevronDown className="size-3 text-foreground-muted" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="center" sideOffset={8}>
          {ZOOM_PRESETS.map((preset) => (
            <DropdownMenuItem key={preset} onClick={() => onSelectZoomPreset(preset)}>
              {Math.round(preset * 100)}%
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onFitToView}>Fit to view</DropdownMenuItem>
          <DropdownMenuItem disabled={!hasSelection} onClick={onZoomToSelection}>
            Zoom to selection
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        type="button"
        aria-label="Zoom in"
        title="Zoom in"
        disabled={zoom >= maxZoom - 0.001}
        onClick={onZoomIn}
        className="inline-flex size-7 items-center justify-center rounded-[7px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent"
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
