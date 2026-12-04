export interface StackLayoutOptions {
  /** Pinned offset between consecutive cards once fully stacked (px). */
  step: number
  /** Vertical gap between cards in natural flow (px). */
  gap: number
  /** Viewport offset at which stacking engages (px). */
  base: number
  /** Document-space top of the timeline container (px). */
  regionTop: number
}

export interface StackLayoutData {
  heights: readonly number[]
  /**
   * Upward translation required for each card to reach its deck slot, computed
   * from measured heights so variable-height entries overlap correctly.
   */
  shift: readonly number[]
  /** Total natural height of the timeline in flow (px). */
  natural: number
  /** Height the timeline occupies once the stack is fully collapsed (px). */
  collapsed: number
  /** ScrollY at which stacking begins (px). */
  startScroll: number
  /** Scroll distance over which the collapse completes (px). */
  span: number
}

export function computeStackLayout(
  heights: readonly number[],
  options: StackLayoutOptions,
): StackLayoutData {
  const { step, gap, base, regionTop } = options
  const n = heights.length
  const shift: number[] = []
  let acc = 0
  for (let i = 0; i < n; i += 1) {
    shift.push(Math.max(0, acc - i * step))
    acc += (heights[i] ?? 0) + gap
  }
  const natural = acc - gap
  const lastIndex = n - 1
  const collapsed = lastIndex * step + (heights[lastIndex] ?? 0)
  const lastShift = shift[lastIndex] ?? 0
  const span = Math.max(1, lastShift)
  return {
    heights,
    shift,
    natural,
    collapsed,
    startScroll: regionTop - base,
    span,
  }
}

export function getStackProgress(scrollY: number, layout: StackLayoutData): number {
  const raw = (scrollY - layout.startScroll) / layout.span
  return Math.min(1, Math.max(0, raw))
}
