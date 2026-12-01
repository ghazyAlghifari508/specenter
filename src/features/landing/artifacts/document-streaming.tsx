import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { ARTIFACT_STAGE_HEIGHT, ArtifactPreviewFrame } from './primitives'
import {
  documentWords,
  type DocumentBlock,
  type DocumentBlockKind,
  type ShowcaseDocument,
} from './document-content'

const HOLD_MS = 5200
const BLOCK_PAUSE_MS: Record<DocumentBlockKind, number> = {
  title: 0,
  h2: 260,
  h3: 180,
  paragraph: 70,
}

interface DocumentBlockLayout {
  readonly block: DocumentBlock
  readonly start: number
  readonly end: number
}

export interface DocumentLayout {
  readonly entries: readonly DocumentBlockLayout[]
  readonly total: number
}

/** Fixed word offsets so the same document always streams through the same blocks. */
export function buildDocumentLayout(blocks: readonly DocumentBlock[]): DocumentLayout {
  let start = 0
  const entries = blocks.map((block) => {
    const count = documentWords(block.text).length
    const entry = { block, start, end: start + count }
    start += count
    return entry
  })
  return { entries, total: start }
}

function nextTick(layout: DocumentLayout, revealed: number, startDelayMs: number) {
  const entry =
    layout.entries.find((candidate) => revealed < candidate.end) ??
    layout.entries[layout.entries.length - 1]
  const step = Math.min(2 + ((revealed * 13) % 3), layout.total - revealed)
  const atBoundary = entry !== undefined && revealed === entry.start
  const baseDelay = 46 + ((revealed * 29) % 46)
  return {
    step: Math.max(step, 1),
    delay:
      (revealed === 0 ? startDelayMs : 0) +
      baseDelay +
      (atBoundary && entry ? BLOCK_PAUSE_MS[entry.block.kind] : 0),
  }
}

interface UseDocumentStreamOptions {
  readonly blocks: readonly DocumentBlock[]
  readonly active: boolean
  readonly paused: boolean
  readonly reducedMotion: boolean
  readonly startDelayMs?: number
}

/**
 * Natural document streaming: a stable shell, growing text, and a synchronized
 * outline. Pausing or leaving the viewport freezes the current position; a
 * completed document holds before the next deterministic pass.
 */
export function useDocumentStream({
  blocks,
  active,
  paused,
  reducedMotion,
  startDelayMs = 700,
}: UseDocumentStreamOptions) {
  const layout = useMemo(() => buildDocumentLayout(blocks), [blocks])
  const [revealed, setRevealed] = useState(0)
  // Reduced motion shows the whole document without resetting the stream state,
  // so turning the preference off resumes from the last generated position.
  const visibleWords = reducedMotion ? layout.total : revealed

  useEffect(() => {
    if (reducedMotion || !active || paused) {
      return
    }
    if (revealed >= layout.total) {
      const hold = window.setTimeout(() => setRevealed(0), HOLD_MS)
      return () => window.clearTimeout(hold)
    }
    const { step, delay } = nextTick(layout, revealed, startDelayMs)
    const timer = window.setTimeout(
      () => setRevealed((current) => Math.min(layout.total, current + step)),
      delay,
    )
    return () => window.clearTimeout(timer)
  }, [active, layout, paused, reducedMotion, revealed, startDelayMs])

  const sections = layout.entries
    .filter((entry) => entry.block.kind === 'h2' && visibleWords > entry.start)
    .map((entry) => ({
      id: entry.block.id,
      label: entry.block.text,
    }))
  const activeSection = sections[sections.length - 1]

  return {
    revealed: visibleWords,
    complete: visibleWords >= layout.total,
    entries: layout.entries,
    sections,
    activeSectionId: activeSection?.id ?? null,
  }
}

function BlockText({
  block,
  entry,
  revealed,
}: {
  block: DocumentBlock
  entry: DocumentBlockLayout
  revealed: number
}) {
  if (revealed <= entry.start) {
    return null
  }
  const words = documentWords(block.text)
  const text = words.slice(0, Math.min(words.length, revealed - entry.start)).join(' ')

  if (block.kind === 'h2') {
    return (
      <h3 className="mt-2.5 text-[11px] leading-[15px] font-medium text-foreground first:mt-0">
        {text}
      </h3>
    )
  }
  if (block.kind === 'h3') {
    return <h4 className="mt-2 text-[10.5px] leading-[14px] font-medium text-foreground">{text}</h4>
  }
  return <p className="mt-1 text-[10px] leading-[14.5px] text-foreground-secondary">{text}</p>
}

/**
 * Document artifact preview shared by the PRD and Acceptance Criteria cards.
 * The document chrome is static; only the body text grows.
 */
export function DocumentIllustration({
  document,
  label,
  active,
  paused,
  reducedMotion,
  startDelayMs,
}: {
  document: ShowcaseDocument
  label: string
  active: boolean
  paused: boolean
  reducedMotion: boolean
  startDelayMs?: number
}) {
  const { revealed, entries, sections, activeSectionId } = useDocumentStream({
    blocks: document.blocks,
    active,
    paused,
    reducedMotion,
    startDelayMs,
  })
  const scroller = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const node = scroller.current
    if (!node || reducedMotion) {
      return
    }
    node.scrollTop = revealed === 0 ? 0 : node.scrollHeight
  }, [reducedMotion, revealed])

  return (
    <ArtifactPreviewFrame surface="panel">
      <div className={cn('relative', ARTIFACT_STAGE_HEIGHT)}>
        <div
          role="img"
          aria-label={label}
          className="flex h-full w-full flex-col overflow-hidden rounded-[9px] border border-border-subtle bg-background"
        >
          <div className="flex h-[26px] shrink-0 items-center justify-between border-b border-border-subtle px-2.5">
            <span className="text-[11px] font-medium text-foreground">{document.header}</span>
            <span className="font-mono text-[10px] text-foreground-muted">{document.file}</span>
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
                {entries.map((entry) => (
                  <BlockText
                    key={entry.block.id}
                    block={entry.block}
                    entry={entry}
                    revealed={revealed}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ArtifactPreviewFrame>
  )
}
