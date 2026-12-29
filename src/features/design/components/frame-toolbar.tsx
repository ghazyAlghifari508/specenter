import { Code, Eye, Focus } from 'lucide-react'

export interface FrameToolbarProps {
  screenName: string
  /** Omitted while the frame has no generated content. */
  onPreview?: () => void
  onCode?: () => void
  onFocus: () => void
}

const toolbarButtonClass =
  'inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent'

/**
 * Contextual toolbar for the selected frame: Preview, Code, Focus — nothing
 * else. Device switching lives in the shared canvas toolbar. Rendered inside
 * the screen-space overlay so it keeps one constant readable size at every
 * zoom and stays attached to its frame through pan/zoom/drag.
 */
export function FrameToolbar({ screenName, onPreview, onCode, onFocus }: FrameToolbarProps) {
  return (
    <div
      data-testid="frame-toolbar"
      role="toolbar"
      aria-label={`Frame actions for ${screenName}`}
      className="relative z-40 flex items-center gap-0.5 rounded-[10px] border border-border bg-canvas-surface p-1 shadow-[var(--shadow-composer)]"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {onPreview ? (
        <button
          type="button"
          aria-label={`Preview ${screenName}`}
          title="Preview"
          onClick={onPreview}
          className={toolbarButtonClass}
        >
          <Eye className="size-3.5" aria-hidden="true" />
          <span className="hidden xl:inline">Preview</span>
        </button>
      ) : null}

      {onCode ? (
        <button
          type="button"
          aria-label={`View HTML code for ${screenName}`}
          title="Code"
          onClick={onCode}
          className={toolbarButtonClass}
        >
          <Code className="size-3.5" aria-hidden="true" />
          <span className="hidden xl:inline">Code</span>
        </button>
      ) : null}

      <button
        type="button"
        aria-label={`Focus ${screenName}`}
        title="Focus frame"
        onClick={onFocus}
        className={toolbarButtonClass}
      >
        <Focus className="size-3.5" aria-hidden="true" />
        <span className="hidden xl:inline">Focus</span>
      </button>
    </div>
  )
}
