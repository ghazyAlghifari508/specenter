import { Hand, MousePointer2, Plus } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import type { FeatureNodeKind } from '../domain/hierarchy-schema'
import type { CanvasToolMode } from '../store/feature-canvas-store'

export interface FloatingToolsProps {
  toolMode: CanvasToolMode
  hasModules: boolean
  hasFeatures: boolean
  onChangeToolMode: (mode: CanvasToolMode) => void
  onTriggerAddNode: (kind: Exclude<FeatureNodeKind, 'project'>) => void
}

export function FloatingTools({
  toolMode,
  hasModules,
  hasFeatures,
  onChangeToolMode,
  onTriggerAddNode,
}: FloatingToolsProps) {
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

      <div className="my-0.5 h-px w-5 bg-border" aria-hidden="true" />

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Add node"
          title="Add node"
          className="inline-flex size-8 items-center justify-center rounded-[7px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Plus className="size-4" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start" sideOffset={8}>
          <DropdownMenuItem onClick={() => onTriggerAddNode('module')}>Add module</DropdownMenuItem>
          <DropdownMenuItem disabled={!hasModules} onClick={() => onTriggerAddNode('feature')}>
            Add feature
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!hasFeatures} onClick={() => onTriggerAddNode('subfeature')}>
            Add subfeature
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
