/**
 * Section lookup shared by the Spec editor, whose headings carry a block id, and
 * the Acceptance Criteria document, whose sections carry a DOM id. Everything is
 * scoped to one scroll container, so ancestors are never scrolled.
 */
const SECTION_TOP_TOLERANCE_PX = 48

export function sectionIdOf(element: HTMLElement): string | null {
  return element.dataset.blockId || element.id || null
}

export function findSection(container: HTMLElement, sectionId: string): HTMLElement | null {
  const value = sectionId.replace(/["\\]/g, '\\$&')
  return container.querySelector<HTMLElement>(`[data-block-id="${value}"],[id="${value}"]`)
}

/** The last section whose start has reached the top of the container. */
export function findCurrentSection(
  container: HTMLElement,
  sectionSelector: string,
): HTMLElement | null {
  const threshold = container.getBoundingClientRect().top + SECTION_TOP_TOLERANCE_PX
  let current: HTMLElement | null = null
  for (const section of container.querySelectorAll<HTMLElement>(sectionSelector)) {
    if (current && section.getBoundingClientRect().top > threshold) break
    current = section
  }
  return current
}

/** Distance from the container's top edge to the section's start. */
export function sectionOffset(container: HTMLElement, section: HTMLElement): number {
  return section.getBoundingClientRect().top - container.getBoundingClientRect().top
}

export function scrollSectionIntoContainer(container: HTMLElement, section: HTMLElement): void {
  const margin = Number.parseFloat(getComputedStyle(section).scrollMarginTop) || 0
  const top = container.scrollTop + sectionOffset(container, section) - margin
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  if (typeof container.scrollTo === 'function') {
    container.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' })
  } else {
    container.scrollTop = top
  }
}
