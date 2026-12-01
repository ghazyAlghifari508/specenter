// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RotatingHeadline } from '@/features/landing/components/rotating-headline'

// React's test renderer reads this flag from the global object.
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  value: true,
  configurable: true,
})

const HEADLINES = [
  'Plan your app before you write a line of code.',
  'Turn your idea into a plan your coding agent can follow.',
  'Define what to build before implementation begins.',
] as const

function createMatchMediaMock(reducedMotion: boolean) {
  return vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

async function mountHeadline(): Promise<{ container: HTMLElement; unmount: () => Promise<void> }> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root: Root = createRoot(container)

  await act(async () => {
    root.render(<RotatingHeadline id="headline" headlines={HEADLINES} />)
  })

  return {
    container,
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }
}

describe('RotatingHeadline', () => {
  const cleanups: Array<() => Promise<void>> = []

  beforeEach(() => {
    vi.stubGlobal('matchMedia', createMatchMediaMock(false))
  })

  afterEach(async () => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    for (const cleanup of cleanups) {
      await cleanup()
    }
    cleanups.length = 0
  })

  it('renders each complete headline as one animation unit behind a static accessible heading', async () => {
    const app = await mountHeadline()
    cleanups.push(app.unmount)

    const heading = app.container.querySelector('h1')!
    expect(heading.querySelector('.sr-only')?.textContent).toBe(HEADLINES[0])

    const visual = heading.querySelector('[data-testid="rotating-headline"]')!
    expect(visual.getAttribute('aria-hidden')).toBe('true')

    const activeItem = visual.querySelector('[data-testid="rotating-headline-item"]')!
    expect(activeItem.textContent).toBe(HEADLINES[0])
    expect(activeItem.children).toHaveLength(0)

    expect(
      app.container.querySelector('button[aria-label="Pause headline rotation"]'),
    ).not.toBeNull()
  })

  it('advances to the next whole headline and stops while paused', async () => {
    vi.useFakeTimers()
    const app = await mountHeadline()
    cleanups.push(app.unmount)

    const visual = app.container.querySelector('[data-testid="rotating-headline"]')!

    await act(async () => {
      vi.advanceTimersByTime(5700)
    })
    expect(
      Array.from(visual.querySelectorAll('[data-testid="rotating-headline-item"]')).some(
        (item) => item.textContent === HEADLINES[1],
      ),
    ).toBe(true)

    const pauseButton = app.container.querySelector(
      'button[aria-label="Pause headline rotation"]',
    ) as HTMLButtonElement
    await act(async () => {
      pauseButton.click()
    })

    const resumeButton = app.container.querySelector(
      'button[aria-label="Resume headline rotation"]',
    )
    expect(resumeButton).not.toBeNull()

    await act(async () => {
      vi.advanceTimersByTime(17_100)
    })
    expect(
      Array.from(visual.querySelectorAll('[data-testid="rotating-headline-item"]')).some(
        (item) => item.textContent === HEADLINES[2],
      ),
    ).toBe(false)
  })

  it('shows the static primary headline when reduced motion is preferred', async () => {
    vi.stubGlobal('matchMedia', createMatchMediaMock(true))
    const app = await mountHeadline()
    cleanups.push(app.unmount)

    const heading = app.container.querySelector('h1')!
    expect(heading.textContent).toBe(HEADLINES[0])
    expect(heading.querySelector('.sr-only')).toBeNull()
    expect(app.container.querySelector('[data-testid="rotating-headline"]')).toBeNull()
    expect(app.container.querySelector('button')).toBeNull()
  })
})
