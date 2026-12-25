import { Hand, LayoutGrid, MousePointer2, PenLine } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { CanvasToolMode } from '../store/feature-canvas-store'

export interface FloatingToolsProps {
  toolMode: CanvasToolMode
  onChangeToolMode: (mode: CanvasToolMode) => void
  /**
   * Optional canvas-specific recovery action rendered below a divider
   * (Design Canvas "Arrange frames", R38.35.1 §7). Canvases that omit it
   * render exactly the Select/Hand tools.
   */
  onArrangeFrames?: () => void
  /** Optional Design-only element editing tool. */
  editActive?: boolean
  onEditTool?: () => void
}

export function FloatingTools({
  toolMode,
  onChangeToolMode,
  onArrangeFrames,
  editActive = false,
  onEditTool,
}: FloatingToolsProps) {
  // Edit mode is a Design-only third tool. It reuses the selection pointer but
  // must not leave Select looking pressed at the same time.
  const selectActive = toolMode === 'select' && !editActive
  const panActive = toolMode === 'pan' && !editActive
  return (
    <div
      role="toolbar"
      aria-label="Canvas interaction tools"
      className="nodrag nopan nowheel flex w-[40px] flex-col items-center gap-1 rounded-[10px] border border-border bg-canvas-surface p-1 shadow-[var(--shadow-composer)]"
    >
      <button
        type="button"
        aria-label="Select tool"
        title="Select (V)"
        aria-pressed={selectActive}
        onClick={() => onChangeToolMode('select')}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
          selectActive
            ? 'bg-accent-soft text-accent'
            : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
        )}
      >
        <MousePointer2 className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        aria-label="Hand tool"
        title="Hand (H)"
        aria-pressed={panActive}
        onClick={() => onChangeToolMode('pan')}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
          panActive
            ? 'bg-accent-soft text-accent'
            : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
        )}
      >
        <Hand className="size-4" aria-hidden="true" />
      </button>
      {onEditTool ? (
        <button
          type="button"
          aria-label="Edit tool"
          title="Edit elements (E)"
          aria-pressed={editActive}
          onClick={onEditTool}
          data-testid="design-edit-tool"
          className={cn(
            'inline-flex size-8 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
            editActive
              ? 'bg-accent-soft text-accent'
              : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
          )}
        >
          <PenLine className="size-4" aria-hidden="true" />
        </button>
      ) : null}
      {onArrangeFrames ? (
        <>
          <div className="mx-auto h-px w-6 bg-border" aria-hidden="true" />
          <button
            type="button"
            aria-label="Arrange frames"
            title="Arrange frames"
            onClick={onArrangeFrames}
            className="inline-flex size-8 items-center justify-center rounded-[7px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <LayoutGrid className="size-4" aria-hidden="true" />
          </button>
        </>
      ) : null}
    </div>
  )
}
