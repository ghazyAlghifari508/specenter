/**
 * Capped auto-growth for the shared assistant composer textarea.
 *
 * Height is derived from the rendered content height (`scrollHeight`), so wrapped
 * lines, pasted paragraphs, restored drafts and shortcut prompts are measured the
 * same way. The textarea grows until the effective maximum and only then becomes
 * internally scrollable; the track stays transparent through the scoped
 * `.assistant-composer-textarea` styles.
 */

/** One readable line at the composer's 22px line height. */
export const COMPOSER_TEXTAREA_MIN_HEIGHT = 24
/** Normal maximum textarea height, independent of the panel size. */
export const COMPOSER_TEXTAREA_MAX_HEIGHT = 240
/** Share of the assistant panel height the composer may occupy. */
export const COMPOSER_MAX_HEIGHT_RATIO = 0.4

/**
 * Effective maximum textarea height: the smaller of the normal cap and 40% of
 * the measured assistant panel height, never below one readable line.
 */
export function resolveComposerMaxHeight(panelHeight: number): number {
  if (!Number.isFinite(panelHeight) || panelHeight <= 0) {
    return COMPOSER_TEXTAREA_MAX_HEIGHT
  }
  return Math.max(
    COMPOSER_TEXTAREA_MIN_HEIGHT,
    Math.min(COMPOSER_TEXTAREA_MAX_HEIGHT, Math.round(panelHeight * COMPOSER_MAX_HEIGHT_RATIO)),
  )
}

/**
 * Resizes the textarea to its content height, clamped between the composer
 * minimum and the given maximum. Scrolling is enabled only when the content no
 * longer fits, so no scrollbar appears before the cap is reached.
 */
export function resizeComposerTextarea(
  textarea: HTMLTextAreaElement | null,
  maxHeight: number,
): void {
  if (!textarea) {
    return
  }

  const previousScrollTop = textarea.scrollTop
  const { selectionStart, selectionEnd } = textarea

  textarea.style.height = 'auto'
  const contentHeight = Math.ceil(textarea.scrollHeight)
  const nextHeight = Math.max(COMPOSER_TEXTAREA_MIN_HEIGHT, Math.min(contentHeight, maxHeight))

  textarea.style.height = `${nextHeight}px`
  const overflows = contentHeight > nextHeight
  textarea.style.overflowY = overflows ? 'auto' : 'hidden'

  if (!overflows) {
    textarea.scrollTop = 0
    return
  }

  // Keep the caret visible while typing at the end without moving a reader who is
  // editing in the middle of a long message.
  const caretAtEnd =
    selectionStart === textarea.value.length && selectionEnd === textarea.value.length
  textarea.scrollTop = caretAtEnd ? textarea.scrollHeight : previousScrollTop
}
