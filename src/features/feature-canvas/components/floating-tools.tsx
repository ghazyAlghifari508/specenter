import { Hand, MousePointer2 } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { CanvasToolMode } from '../store/feature-canvas-store'

export interface FloatingToolsProps {
  toolMode: CanvasToolMode
  onChangeToolMode: (mode: CanvasToolMode) => void
}

export function FloatingTools({ toolMode, onChangeToolMode }: FloatingToolsProps) {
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
        aria-pressed={toolMode === 'select'}
        onClick={() => onChangeToolMode('select')}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
          toolMode === 'select'
            ? 'bg-accent-soft text-accent'
            : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
        )}
      >
        <MousePointer2 className="size-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        aria-label="Pan tool"
        title="Pan (H)"
        aria-pressed={toolMode === 'pan'}
        onClick={() => onChangeToolMode('pan')}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-[7px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
          toolMode === 'pan'
            ? 'bg-accent-soft text-accent'
            : 'text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
        )}
      >
        <Hand className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
