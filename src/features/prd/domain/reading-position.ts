import { findCurrentSection, findSection, sectionIdOf, sectionOffset } from './document-sections'

interface ReadingPosition {
  sectionId: string | null
  offset: number
  atEnd: boolean
}

/**
 * The draft and the saved document are different screens. This carries the
 * reader's place between them by section identity, because content above the
 * section can change when the final document is saved.
 */
const POSITIONS = new Map<string, ReadingPosition>()

export function readingPositionKey(projectId: string, artifact: 'prd' | 'ac'): string {
  return `${projectId}:${artifact}`
}

export function rememberReadingPosition(
  key: string,
  container: HTMLElement,
  sectionSelector: string,
  atEnd: boolean,
): void {
  const section = container.scrollTop > 0 ? findCurrentSection(container, sectionSelector) : null
  POSITIONS.set(key, {
    sectionId: section ? sectionIdOf(section) : null,
    offset: section ? sectionOffset(container, section) : 0,
    atEnd,
  })
}

/**
 * Restores and consumes a remembered position. Returns `end` when the reader was
 * following the newest content, `section` when a place in the document was
 * restored, and null when there is nothing to restore.
 */
export function restoreReadingPosition(
  key: string,
  container: HTMLElement,
  sectionSelector: string,
): 'end' | 'section' | null {
  const position = POSITIONS.get(key)
  if (!position) return null
  POSITIONS.delete(key)
  const section = position.sectionId ? findSection(container, position.sectionId) : null
  if (section?.matches(sectionSelector)) {
    container.scrollTop += sectionOffset(container, section) - position.offset
  }
  return position.atEnd ? 'end' : 'section'
}
