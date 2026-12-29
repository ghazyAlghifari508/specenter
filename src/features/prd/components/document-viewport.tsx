import { ArrowDown } from 'lucide-react'
import type { ReactNode, RefObject, UIEventHandler } from 'react'

export interface DocumentViewportProps {
  /** Document header banner (shared `DocumentHeaderBanner`). */
  banner: ReactNode
  /** Document body, typically a `PrdDocumentFrame`. */
  children: ReactNode
  /** Compact outline control rendered above the document on narrow widths. */
  outlinePicker?: ReactNode
  /** Flat, sticky outline rendered beside the document on wide widths. */
  tocContent?: ReactNode
  scrollRef?: RefObject<HTMLDivElement | null>
  onScroll?: UIEventHandler<HTMLDivElement>
  scrollTestId?: string
  /** Set while newer generated content is out of view. */
  onJumpToLatest?: () => void
  /** Message below the document; it never displaces what is being read. */
  notice?: ReactNode
}

/**
 * Shared document workspace viewport.
 *
 * The single scroll owner is the document region; the sticky outline lives
 * inside it, so wheel/trackpad input over a short outline chains to the document
 * and a long outline only scrolls once it reaches its own boundary.
 *
 * PRD and Acceptance Criteria use this same layout so document width, padding,
 * top spacing, outline column and scroll ownership stay identical.
 */
export function DocumentViewport({
  banner,
  children,
  outlinePicker,
  tocContent,
  scrollRef,
  onScroll,
  scrollTestId,
  onJumpToLatest,
  notice,
}: DocumentViewportProps) {
  return (
    <div className="@container flex min-h-0 flex-1 flex-col overflow-hidden">
      {outlinePicker ? (
        <div className="shrink-0 px-6 pt-4 @min-[900px]:hidden">{outlinePicker}</div>
      ) : null}

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          data-testid={scrollTestId}
          onScroll={onScroll}
          className="document-scroll-region min-h-0 flex-1 overflow-y-auto"
        >
          <div className="mx-auto grid w-full grid-cols-1 gap-x-8 px-6 pt-8 pb-24 @min-[900px]:grid-cols-[minmax(0,800px)_210px] @min-[900px]:justify-center @min-[900px]:pt-14 @min-[1100px]:gap-x-[52px] @min-[1100px]:px-12">
            <div className="min-w-0">
              {banner}
              {children}
            </div>

            {tocContent ? (
              <div className="document-scroll-region sticky top-6 hidden max-h-[calc(100dvh-7rem)] self-start overflow-y-auto pb-6 @min-[900px]:block">
                {tocContent}
              </div>
            ) : null}
          </div>
        </div>
        {onJumpToLatest ? (
          <button
            type="button"
            aria-label="Jump to latest content"
            title="Jump to latest content"
            onClick={onJumpToLatest}
            className="absolute bottom-4 left-1/2 z-10 inline-flex size-8 -translate-x-1/2 items-center justify-center rounded-full bg-surface-elevated text-foreground-secondary shadow-sm hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
          >
            <ArrowDown className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {notice}
    </div>
  )
}
