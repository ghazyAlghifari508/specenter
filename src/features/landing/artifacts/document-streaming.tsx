import { useEffect, useMemo, useRef } from 'react'
import { cn } from '@/lib/cn'
import {
  buildCharacterTimeline,
  nextCharacterStop,
  revealedCharacterCount,
  segmentText,
  type CharacterBound,
  type CharacterSegment,
  type CharacterTimeline,
} from './character-stream'
import type { DocumentBlock, DocumentBlockKind, ShowcaseDocument } from './document-content'
import { usePlaybackClock } from './playback-clock'
import { DOCUMENT_STAGE_HEIGHT } from './primitives'

/**
 * Paragraph boundaries are held a little longer than characters so the document
 * reads as sections instead of one continuous line. The character cadence itself
 * lives in the shared character stream.
 */
const BLOCK_LEAD_MS: Record<DocumentBlockKind, number> = {
  title: 0,
  h2: 240,
  h3: 170,
  paragraph: 90,
}

/** The completed document stays readable this long before the next cycle. */
export const DOCUMENT_READING_HOLD_MS = 2400

/**
 * The internal scroll follows the newest text in line-sized steps rather than on
 * every revealed character, so the viewport tracks the stream without calling a
 * scroll for each one.
 */
const SCROLL_STEP_PX = 15

export interface DocumentBlockEntry {
  readonly block: DocumentBlock
  readonly bound: CharacterBound
}

export interface DocumentLayout {
  readonly timeline: CharacterTimeline
  readonly entries: readonly DocumentBlockEntry[]
  /** Total visible characters, i.e. the whole document. */
  readonly total: number
  /** Elapsed ms at which the last character is visible. */
  readonly durationMs: number
  /** Elapsed ms at which the generation cycle restarts from the first character. */
  readonly restartAtMs: number
}

/**
 * One character timeline for the whole document, with the block offsets kept so
 * each paragraph reveals inside its own stable element. The same document always
 * streams through exactly the same characters in exactly the same order.
 */
export function buildDocumentLayout(blocks: readonly DocumentBlock[]): DocumentLayout {
  const segments: CharacterSegment[] = blocks.map((block) => ({
    text: block.text,
    leadMs: BLOCK_LEAD_MS[block.kind],
  }))
  const timeline = buildCharacterTimeline(segments)
  const entries = blocks.flatMap((block, index) => {
    const bound = timeline.bounds[index]
    return bound ? [{ block, bound }] : []
  })

  return {
    timeline,
    entries,
    total: timeline.total,
    durationMs: timeline.durationMs,
    restartAtMs: timeline.durationMs + DOCUMENT_READING_HOLD_MS,
  }
}

interface UseDocumentStreamOptions {
  readonly blocks: readonly DocumentBlock[]
  readonly active: boolean
  readonly reducedMotion: boolean
  readonly startDelayMs?: number
}

/**
 * Natural document streaming: a stable shell, text that accumulates character by
 * character, and a synchronized outline. Leaving the viewport freezes the current
 * position; the completed document holds for a short reading pause and then the
 * same generation runs again from the first character.
 */
export function useDocumentStream({
  blocks,
  active,
  reducedMotion,
  startDelayMs = 700,
}: UseDocumentStreamOptions) {
  const layout = useMemo(() => buildDocumentLayout(blocks), [blocks])
  const schedule = useMemo(
    () => (elapsedMs: number) => ({
      nextStopMs: nextCharacterStop(layout.timeline, elapsedMs, layout.restartAtMs),
      restartAtMs: layout.restartAtMs,
    }),
    [layout],
  )
  const { elapsedMs, cycle } = usePlaybackClock({
    active,
    reducedMotion,
    schedule,
    startDelayMs,
  })

  // Reduced motion resolves to Infinity, which reveals the whole document without
  // touching the stream state, so turning the preference off resumes where the
  // random-access clock already stands.
  const revealed = revealedCharacterCount(layout.timeline, elapsedMs)

  const sections = layout.entries
    .filter((entry) => entry.block.kind === 'h2' && revealed > entry.bound.start)
    .map((entry) => ({
      id: entry.block.id,
      label: entry.block.text,
    }))
  const activeSection = sections[sections.length - 1]

  return {
    revealed,
    entries: layout.entries,
    timeline: layout.timeline,
    sections,
    activeSectionId: activeSection?.id ?? null,
    cycle,
  }
}

function BlockText({ block, text }: { block: DocumentBlock; text: string }) {
  if (text === '') {
    return null
  }

  // The document body is decorative and exposed as a single image, so its
  // section labels stay plain text instead of joining the heading outline.
  if (block.kind === 'h2') {
    return (
      <p className="mt-2.5 text-[11px] leading-[15px] font-medium text-foreground first:mt-0">
        {text}
      </p>
    )
  }
  if (block.kind === 'h3') {
    return <p className="mt-2 text-[10.5px] leading-[14px] font-medium text-foreground">{text}</p>
  }
  return <p className="mt-1 text-[10px] leading-[14.5px] text-foreground-secondary">{text}</p>
}

/**
 * Document artifact preview shared by the PRD and Acceptance Criteria cards.
 * The document chrome, outline, and frame are static; only the body text grows.
 */
export function DocumentIllustration({
  document,
  label,
  active,
  reducedMotion,
  startDelayMs,
}: {
  document: ShowcaseDocument
  label: string
  active: boolean
  reducedMotion: boolean
  startDelayMs?: number
}) {
  const { revealed, entries, timeline, sections, activeSectionId } = useDocumentStream({
    blocks: document.blocks,
    active,
    reducedMotion,
    startDelayMs,
  })
  const scroller = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const node = scroller.current
    if (!node || reducedMotion) {
      return
    }
    if (revealed === 0) {
      node.scrollTop = 0
      return
    }
    // Follow the newest line only once it has actually left the viewport: the
    // page itself never scrolls, and the document never jitters per character.
    const target = node.scrollHeight - node.clientHeight
    if (target - node.scrollTop < SCROLL_STEP_PX) {
      return
    }
    node.scrollTop = target
  }, [reducedMotion, revealed])

  return (
    <div className={cn('w-full', DOCUMENT_STAGE_HEIGHT)}>
      <div
        role="img"
        aria-label={label}
        className="flex h-full w-full flex-col overflow-hidden rounded-[10px] border border-border-subtle bg-background"
      >
        <div className="flex h-[28px] shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-2.5">
          <span dir="ltr" className="font-mono text-[10.5px] font-medium text-foreground">
            {document.file}
          </span>
          <span className="min-w-0 truncate text-[10px] text-foreground-muted">
            {document.project}
          </span>
        </div>

        <div className="flex min-h-0 flex-1" aria-hidden="true">
          <aside className="w-[112px] shrink-0 border-r border-border-subtle p-2 sm:w-[124px]">
            <p className="text-[8.5px] font-medium tracking-[0.08em] text-foreground-muted uppercase">
              Contents
            </p>
            <ul className="mt-1.5 space-y-0.5">
              {sections.map((section) => (
                <li key={section.id}>
                  <span
                    className={cn(
                      'flex h-[18px] items-center rounded-[5px] px-1.5 text-[9.5px] leading-[18px] transition-colors duration-200',
                      activeSectionId === section.id
                        ? 'bg-surface-selected font-medium text-foreground'
                        : 'text-foreground-secondary',
                    )}
                  >
                    <span className="truncate">{section.label}</span>
                  </span>
                </li>
              ))}
            </ul>
          </aside>

          <div
            ref={scroller}
            className="min-w-0 flex-1 overflow-y-auto px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <p className="text-[12px] leading-[15px] font-medium text-foreground">
              {document.title}
            </p>
            <div className="mt-1.5">
              {entries.map((entry, index) => (
                <BlockText
                  key={entry.block.id}
                  block={entry.block}
                  text={segmentText(timeline, index, revealed)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
