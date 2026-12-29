// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachDocumentFollow, type DocumentFollow } from '@/features/prd/domain/document-follow'
import {
  rememberReadingPosition,
  restoreReadingPosition,
} from '@/features/prd/domain/reading-position'

const VIEWPORT = 400

let container: HTMLDivElement
let follow: DocumentFollow
let contentHeight: number
let notifyResize: () => void
const onJumpAvailable = vi.fn()

/** jsdom has no layout, so the scroll geometry is modelled explicitly. */
function createScroller(): HTMLDivElement {
  const element = document.createElement('div')
  let top = 0
  Object.defineProperties(element, {
    clientHeight: { get: () => VIEWPORT },
    scrollHeight: { get: () => Math.max(VIEWPORT, contentHeight) },
    scrollTop: {
      get: () => top,
      set: (value: number) => {
        top = Math.max(0, Math.min(value, Math.max(VIEWPORT, contentHeight) - VIEWPORT))
      },
    },
  })
  element.append(document.createElement('div'))
  document.body.append(element)
  return element
}

function scrollTo(top: number) {
  container.scrollTop = top
  container.dispatchEvent(new Event('scroll'))
}

function grow(height: number) {
  contentHeight = height
  notifyResize()
}

const atEnd = () => container.scrollTop === container.scrollHeight - VIEWPORT

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        notifyResize = callback
      }
      observe() {}
      disconnect() {
        notifyResize = () => undefined
      }
    },
  )
  onJumpAvailable.mockReset()
  contentHeight = 100
  container = createScroller()
  follow = attachDocumentFollow(container, onJumpAvailable)
  follow.setLive(true)
})

afterEach(() => {
  follow.destroy()
  container.remove()
  vi.unstubAllGlobals()
})

describe('document follow', () => {
  it('keeps the newest content visible while the reader is at the end', () => {
    grow(900)
    expect(atEnd()).toBe(true)
    grow(1_500)
    expect(atEnd()).toBe(true)
  })

  it('stops following on the smallest upward scroll and never pulls the reader back', () => {
    grow(1_000)
    scrollTo(580)
    grow(2_000)
    expect(container.scrollTop).toBe(580)
    expect(onJumpAvailable).toHaveBeenLastCalledWith(true)
  })

  it('resumes when the reader returns to the end or asks for the latest content', () => {
    grow(2_000)
    scrollTo(300)
    scrollTo(1_590)
    grow(2_600)
    expect(atEnd()).toBe(true)

    scrollTo(300)
    grow(3_000)
    expect(container.scrollTop).toBe(300)
    follow.resume()
    expect(atEnd()).toBe(true)
    grow(3_400)
    expect(atEnd()).toBe(true)
    expect(onJumpAvailable).toHaveBeenLastCalledWith(false)
  })

  it('holds a navigated section even when it lands at the end, until the reader scrolls', () => {
    grow(1_000)
    follow.hold()
    scrollTo(600)
    grow(1_800)
    expect(container.scrollTop).toBe(600)
    expect(follow.isHeld()).toBe(true)

    container.dispatchEvent(new Event('wheel'))
    expect(follow.isHeld()).toBe(false)
    scrollTo(1_400)
    grow(2_200)
    expect(atEnd()).toBe(true)
  })

  it('leaves a finished document alone', () => {
    grow(1_000)
    follow.setLive(false)
    grow(1_600)
    expect(container.scrollTop).toBe(600)
    expect(onJumpAvailable).not.toHaveBeenCalledWith(true)
  })
})

describe('reading position', () => {
  function withSections(tops: Record<string, number>) {
    const scroller = createScroller()
    scroller.getBoundingClientRect = () => new DOMRect(0, 0, 800, VIEWPORT)
    for (const [id, top] of Object.entries(tops)) {
      const section = document.createElement('section')
      section.id = id
      section.getBoundingClientRect = () => new DOMRect(0, top - scroller.scrollTop, 800, 20)
      scroller.append(section)
    }
    return scroller
  }

  it('restores the same section at the same offset after the layout above it changed', () => {
    contentHeight = 3_000
    const draft = withSections({ overview: 0, budgets: 500, reports: 900 })
    draft.scrollTop = 530
    rememberReadingPosition('project:prd', draft, 'section', false)

    const saved = withSections({ overview: 0, scope: 400, budgets: 800, reports: 1_200 })
    expect(restoreReadingPosition('project:prd', saved, 'section')).toBe('section')
    expect(saved.scrollTop).toBe(830)
    // Consumed: a later visit starts at the top again.
    expect(restoreReadingPosition('project:prd', saved, 'section')).toBeNull()
    draft.remove()
    saved.remove()
  })

  it('never applies a position to another project', () => {
    contentHeight = 3_000
    const draft = withSections({ overview: 0, budgets: 500 })
    draft.scrollTop = 530
    rememberReadingPosition('project-a:prd', draft, 'section', false)
    expect(restoreReadingPosition('project-b:prd', draft, 'section')).toBeNull()
    draft.remove()
  })
})
