import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { attachDocumentFollow, type DocumentFollow } from '../domain/document-follow'
import {
  findCurrentSection,
  findSection,
  scrollSectionIntoContainer,
  sectionIdOf,
} from '../domain/document-sections'
import { rememberReadingPosition, restoreReadingPosition } from '../domain/reading-position'

export interface DocumentNavigationOptions {
  containerRef: RefObject<HTMLElement | null>
  /** Matches the elements that start a section. */
  sectionSelector: string
  /** Content is still being generated into this document. */
  live: boolean
  /** Changes whenever the rendered content changes; null until there is some. */
  contentKey: string | null
  /** Shared by the draft and the saved view of the same artifact. */
  positionKey?: string
  /** Set by the draft view, whose place is taken over by the saved view. */
  remembersPosition?: boolean
  onActiveSectionChange: (sectionId: string | null) => void
}

/**
 * Scrolling behaviour of one document: follows generated content while the
 * reader is at its end, tracks the section being read, and navigates to a
 * section. Listeners are attached once per document, never per update.
 */
export function useDocumentNavigation({
  containerRef,
  sectionSelector,
  live,
  contentKey,
  positionKey,
  remembersPosition = false,
  onActiveSectionChange,
}: DocumentNavigationOptions) {
  const followRef = useRef<DocumentFollow | null>(null)
  const reportSectionRef = useRef<() => void>(() => undefined)
  const [canJumpToLatest, setCanJumpToLatest] = useState(false)
  const onActiveSectionChangeRef = useRef(onActiveSectionChange)
  const liveRef = useRef(live)
  useLayoutEffect(() => {
    onActiveSectionChangeRef.current = onActiveSectionChange
    liveRef.current = live
  }, [live, onActiveSectionChange])

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return undefined
    const follow = attachDocumentFollow(container, setCanJumpToLatest)
    followRef.current = follow
    let frame = 0
    const reportSection = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        // A section chosen by the reader stays selected until they scroll.
        if (follow.isHeld()) return
        const section = findCurrentSection(container, sectionSelector)
        if (section) onActiveSectionChangeRef.current(sectionIdOf(section))
      })
    }
    reportSectionRef.current = reportSection
    container.addEventListener('scroll', reportSection, { passive: true })
    return () => {
      container.removeEventListener('scroll', reportSection)
      cancelAnimationFrame(frame)
      follow.destroy()
      followRef.current = null
      reportSectionRef.current = () => undefined
    }
  }, [containerRef, sectionSelector])

  const hasContent = contentKey !== null
  useLayoutEffect(() => {
    const container = containerRef.current
    const follow = followRef.current
    if (!positionKey || !hasContent || !container || !follow) return undefined
    const restored = restoreReadingPosition(positionKey, container, sectionSelector)
    if (restored === 'end' && liveRef.current) follow.resume()
    else if (restored) follow.release()
    if (!remembersPosition) return undefined
    return () =>
      rememberReadingPosition(positionKey, container, sectionSelector, follow.isFollowing())
  }, [containerRef, hasContent, positionKey, remembersPosition, sectionSelector])

  useLayoutEffect(() => {
    followRef.current?.setLive(live)
  }, [live])

  useEffect(() => {
    reportSectionRef.current()
  }, [contentKey])

  const navigateToSection = useCallback(
    (sectionId: string) => {
      const container = containerRef.current
      const section = container ? findSection(container, sectionId) : null
      if (!container || !section) return
      followRef.current?.hold()
      onActiveSectionChangeRef.current(sectionId)
      scrollSectionIntoContainer(container, section)
    },
    [containerRef],
  )
  const jumpToLatest = useCallback(() => followRef.current?.resume(), [])

  return { navigateToSection, jumpToLatest, canJumpToLatest }
}
