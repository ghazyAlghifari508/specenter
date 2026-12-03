/**
 * Character-level reveal shared by the streaming illustrations: the product
 * requirements document, the acceptance criteria document, and every assistant
 * response in the coding-agent transcript.
 *
 * The reveal is elapsed-time based. A timeline stores the moment each grapheme
 * becomes visible, so every consumer only asks "how much of this text is visible
 * now" at the stops its own playback clock reports. One character therefore
 * never owns a timer, revealed characters never change again until the cycle
 * restarts, and the visible text is still rendered as a single string per block
 * instead of one DOM node per character.
 */

/**
 * Base cadence between two visible characters (~83 characters per second). The
 * previous reveal jumped 2-4 whole words per beat at the same overall reading
 * pace; only the granularity changes here.
 */
export const CHARACTER_INTERVAL_MS = 12

/** Slightly longer beat after a sentence so the text reads as written language. */
export const SENTENCE_PAUSE_MS = 100

/** Shorter beat after a comma or a separator inside a sentence. */
export const CLAUSE_PAUSE_MS = 35

const SENTENCE_END = /[.!?…]/
const CLAUSE_END = /[,;:—–]/

/** One stretch of text revealed as a unit, e.g. one document paragraph. */
export interface CharacterSegment {
  readonly text: string
  /** Silence before this segment's first character, e.g. a paragraph boundary. */
  readonly leadMs?: number
}

/** Character offset range of one segment, in source order. */
export interface CharacterBound {
  readonly start: number
  readonly end: number
}

export interface CharacterTimeline {
  /** Grapheme clusters in source order. */
  readonly characters: readonly string[]
  readonly bounds: readonly CharacterBound[]
  /** Elapsed ms at which the character at that index becomes visible. */
  readonly revealTimes: readonly number[]
  readonly total: number
  /** Elapsed ms at which the last character becomes visible. */
  readonly durationMs: number
}

interface GraphemeSegmenter {
  segment(input: string): Iterable<{ segment: string }>
}

type SegmenterConstructor = new (
  locales?: undefined,
  options?: { granularity: 'grapheme' },
) => GraphemeSegmenter

/**
 * `Intl.Segmenter` is missing from this project's TypeScript lib, so the global
 * namespace is read through one named, structurally described handle.
 */
const intlWithSegmenter = Intl as unknown as { readonly Segmenter?: SegmenterConstructor }

let cachedSegmenter: GraphemeSegmenter | null | undefined

/**
 * Grapheme-aware segmentation, so combined marks and emoji are never split into
 * broken characters. Falls back to code points when `Intl.Segmenter` is absent.
 */
export function charactersOf(text: string): readonly string[] {
  if (cachedSegmenter === undefined) {
    const Constructor = intlWithSegmenter.Segmenter
    cachedSegmenter = Constructor ? new Constructor(undefined, { granularity: 'grapheme' }) : null
  }
  if (!cachedSegmenter) {
    return Array.from(text)
  }
  return Array.from(cachedSegmenter.segment(text), (part) => part.segment)
}

function intervalAfter(character: string): number {
  if (SENTENCE_END.test(character)) {
    return CHARACTER_INTERVAL_MS + SENTENCE_PAUSE_MS
  }
  if (CLAUSE_END.test(character)) {
    return CHARACTER_INTERVAL_MS + CLAUSE_PAUSE_MS
  }
  return CHARACTER_INTERVAL_MS
}

/**
 * One timeline per text: segments keep their paragraph boundaries, characters
 * keep their order and whitespace, and every character gets the elapsed time it
 * becomes visible.
 */
export function buildCharacterTimeline(segments: readonly CharacterSegment[]): CharacterTimeline {
  const characters: string[] = []
  const bounds: CharacterBound[] = []
  const revealTimes: number[] = []
  let elapsed = 0

  for (const segment of segments) {
    elapsed += Math.max(0, segment.leadMs ?? 0)
    const start = characters.length
    for (const character of charactersOf(segment.text)) {
      revealTimes.push(elapsed)
      characters.push(character)
      elapsed += intervalAfter(character)
    }
    bounds.push({ start, end: characters.length })
  }

  return {
    characters,
    bounds,
    revealTimes,
    total: characters.length,
    durationMs: revealTimes.at(-1) ?? 0,
  }
}

/** How many characters of the timeline are visible after `elapsedMs`. */
export function revealedCharacterCount(timeline: CharacterTimeline, elapsedMs: number): number {
  const times = timeline.revealTimes
  const first = times[0]
  if (first === undefined || !(elapsedMs >= first)) {
    return 0
  }
  const last = times[times.length - 1]
  if (last !== undefined && elapsedMs >= last) {
    return times.length
  }

  let low = 0
  let high = times.length - 1
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    const time = times[mid]
    if (time !== undefined && time <= elapsedMs) {
      low = mid
    } else {
      high = mid - 1
    }
  }
  return low + 1
}

/** Elapsed ms of the next character reveal after `elapsedMs`. */
export function nextRevealTime(timeline: CharacterTimeline, elapsedMs: number): number {
  return timeline.revealTimes[revealedCharacterCount(timeline, elapsedMs)] ?? timeline.durationMs
}

/** The next moment a character-only loop changes: either a reveal or the restart. */
export function nextCharacterStop(
  timeline: CharacterTimeline,
  elapsedMs: number,
  restartAtMs: number,
): number {
  const reveal = nextRevealTime(timeline, elapsedMs)
  return reveal > elapsedMs ? Math.min(reveal, restartAtMs) : restartAtMs
}

/** The visible text of a character range, joined back into one string. */
export function characterSlice(timeline: CharacterTimeline, start: number, end: number): string {
  return timeline.characters.slice(start, end).join('')
}

/**
 * The visible text of one segment after `revealed` characters of the whole
 * timeline, so a partially revealed heading or paragraph never renders its own
 * bracketed syntax or a broken word.
 */
export function segmentText(timeline: CharacterTimeline, index: number, revealed: number): string {
  const bound = timeline.bounds[index]
  if (!bound) {
    return ''
  }
  const visible = Math.max(0, Math.min(bound.end - bound.start, revealed - bound.start))
  return visible === 0 ? '' : characterSlice(timeline, bound.start, bound.start + visible)
}
