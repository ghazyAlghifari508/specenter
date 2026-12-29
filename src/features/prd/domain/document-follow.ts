/** Counts as the very end; absorbs fractional scroll offsets. */
const END_TOLERANCE_PX = 2
/** Scrolling down to within this distance of the end resumes following. */
const RESUME_DISTANCE_PX = 48

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

export interface DocumentFollow {
  /** Following only moves the document while content is being generated. */
  setLive: (live: boolean) => void
  /** Hands the position to a navigation until the reader scrolls again. */
  hold: () => void
  isHeld: () => boolean
  isFollowing: () => boolean
  /** Stops following without holding; reaching the end resumes it. */
  release: () => void
  /** Goes to the newest content and follows it. */
  resume: () => void
  destroy: () => void
}

/**
 * Keeps the newest content of a growing document visible, but only while the
 * reader is at its end. Any upward scroll releases the document immediately;
 * returning to the end, or asking for it, resumes. Movement is instant so
 * repeated updates never queue smooth-scroll animations.
 */
export function attachDocumentFollow(
  container: HTMLElement,
  onJumpAvailable: (available: boolean) => void,
): DocumentFollow {
  let live = false
  let held = false
  let jumpAvailable = false
  let lastTop = container.scrollTop

  const distanceToEnd = () => container.scrollHeight - container.scrollTop - container.clientHeight
  let following = distanceToEnd() <= END_TOLERANCE_PX

  const publish = () => {
    const available = live && !following && distanceToEnd() > RESUME_DISTANCE_PX
    if (available === jumpAvailable) return
    jumpAvailable = available
    onJumpAvailable(available)
  }

  const scrollToEnd = () => {
    container.scrollTop = container.scrollHeight
    lastTop = container.scrollTop
  }

  const handleScroll = () => {
    const top = container.scrollTop
    if (!held) {
      const distance = distanceToEnd()
      if (distance <= END_TOLERANCE_PX) following = true
      else if (top < lastTop) following = false
      else if (top > lastTop && distance <= RESUME_DISTANCE_PX) following = true
    }
    lastTop = top
    publish()
  }

  const handleResize = () => {
    if (live && following && !held) scrollToEnd()
    else if (!held && distanceToEnd() <= END_TOLERANCE_PX) following = true
    publish()
  }

  const releaseHold = () => {
    held = false
  }
  const handleKeyDown = (event: KeyboardEvent) => {
    if (SCROLL_KEYS.has(event.key)) releaseHold()
  }
  const handlePointerDown = (event: PointerEvent) => {
    // The container itself is only hit when its scrollbar is dragged.
    if (event.target === container) releaseHold()
  }

  container.addEventListener('scroll', handleScroll, { passive: true })
  container.addEventListener('wheel', releaseHold, { passive: true })
  container.addEventListener('touchmove', releaseHold, { passive: true })
  container.addEventListener('pointerdown', handlePointerDown)
  container.addEventListener('keydown', handleKeyDown)
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(handleResize)
  observer?.observe(container)
  if (container.firstElementChild) observer?.observe(container.firstElementChild)

  return {
    setLive: (next) => {
      if (next && !live) following = !held && distanceToEnd() <= RESUME_DISTANCE_PX
      live = next
      publish()
    },
    hold: () => {
      held = true
      following = false
      publish()
    },
    isHeld: () => held,
    isFollowing: () => following,
    release: () => {
      following = false
      lastTop = container.scrollTop
      publish()
    },
    resume: () => {
      held = false
      following = true
      scrollToEnd()
      publish()
    },
    destroy: () => {
      container.removeEventListener('scroll', handleScroll)
      container.removeEventListener('wheel', releaseHold)
      container.removeEventListener('touchmove', releaseHold)
      container.removeEventListener('pointerdown', handlePointerDown)
      container.removeEventListener('keydown', handleKeyDown)
      observer?.disconnect()
    },
  }
}
