// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ComposerPerimeter } from '@/features/landing/components/composer-perimeter'
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function stubMatchMedia(reducedMotion = false) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  )
}

function installCanvasMock() {
  const gradient = { addColorStop: vi.fn() }
  const fillRect = vi.fn()
  const ctx = {
    globalCompositeOperation: 'source-over',
    lineWidth: 0,
    lineCap: 'butt',
    strokeStyle: '',
    fillStyle: '#000000',
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillRect,
    createRadialGradient: vi.fn(() => gradient),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  )
  return { ctx, fillRect }
}

function installAnimationMock() {
  const frames: FrameRequestCallback[] = []
  const request = vi.fn((callback: FrameRequestCallback) => {
    frames.push(callback)
    return frames.length
  })
  const cancel = vi.fn()
  vi.stubGlobal('requestAnimationFrame', request)
  vi.stubGlobal('cancelAnimationFrame', cancel)

  return { frames, request, cancel }
}

function installObserverMock() {
  const resizeCallbacks: ResizeObserverCallback[] = []
  const disconnect = vi.fn()
  class ResizeObserverMock {
    constructor(callback: ResizeObserverCallback) {
      resizeCallbacks.push(callback)
    }
    observe() {}
    unobserve() {}
    disconnect = disconnect
  }
  class IntersectionObserverMock {
    constructor() {}
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
  vi.stubGlobal('ResizeObserver', ResizeObserverMock)
  vi.stubGlobal('IntersectionObserver', IntersectionObserverMock)

  return { resizeCallbacks, disconnect }
}

function renderPerimeter(preference: 'light' | 'dark' = 'light') {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => {
    root.render(
      <ThemeProvider defaultPreference={preference}>
        <ComposerPerimeter />
      </ThemeProvider>,
    )
  })
  return { container, root }
}

function runFrames(frames: FrameRequestCallback[], count: number, start: number) {
  act(() => {
    for (let i = 0; i < count; i++) {
      const frame = frames.shift()
      if (!frame) break
      frame(start + i * 16)
    }
  })
}

describe('composer perimeter', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.body.replaceChildren()
  })

  it('renders one decorative canvas overlay and no legacy SVG trace', () => {
    stubMatchMedia(false)
    installCanvasMock()
    installAnimationMock()
    installObserverMock()
    const { container, root } = renderPerimeter()

    const perimeter = container.querySelector('[data-testid="composer-perimeter"]')
    expect(perimeter).not.toBeNull()
    expect(perimeter?.getAttribute('aria-hidden')).toBe('true')
    expect(perimeter?.className).toContain('pointer-events-none')
    expect(perimeter?.querySelectorAll('canvas')).toHaveLength(1)
    expect(perimeter?.querySelector('svg')).toBeNull()
    expect(container.querySelector('.composer-perimeter-trace')).toBeNull()
    expect(perimeter?.querySelector('button')).toBeNull()

    const canvas = perimeter?.querySelector('canvas')
    expect(canvas?.getAttribute('aria-hidden')).toBe('true')
    expect(canvas?.className).toContain('pointer-events-none')

    act(() => {
      root.unmount()
    })
  })

  it('tracks responsive dimensions and moves the single light clockwise', () => {
    stubMatchMedia(false)
    const { ctx, fillRect } = installCanvasMock()
    const { frames } = installAnimationMock()
    const { resizeCallbacks } = installObserverMock()
    const { container, root } = renderPerimeter()

    const perimeter = container.querySelector('[data-testid="composer-perimeter"]') as HTMLElement
    Object.defineProperty(perimeter, 'offsetWidth', { configurable: true, value: 780 })
    Object.defineProperty(perimeter, 'offsetHeight', { configurable: true, value: 180 })
    act(() => {
      resizeCallbacks[0]?.([], undefined as never)
    })

    const start = performance.now()
    runFrames(frames, 1, start)
    const canvas = perimeter.querySelector('canvas') as HTMLCanvasElement
    expect(canvas.width).toBe(876)
    expect(canvas.height).toBe(276)

    runFrames(frames, 60, start + 16)
    const firstHeadX = fillRect.mock.calls.at(-1)?.[0] as number
    runFrames(frames, 10, start + 16 * 62)
    const nextHeadX = fillRect.mock.calls.at(-1)?.[0] as number

    expect(ctx.globalCompositeOperation).toBe('source-over')
    expect(nextHeadX).toBeGreaterThan(firstHeadX)

    act(() => {
      root.unmount()
    })
  })

  it('uses additive compositing on dark surfaces', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    stubMatchMedia(false)
    const { ctx } = installCanvasMock()
    const { frames } = installAnimationMock()
    const { resizeCallbacks } = installObserverMock()
    const { container, root } = renderPerimeter('dark')

    const perimeter = container.querySelector('[data-testid="composer-perimeter"]') as HTMLElement
    Object.defineProperty(perimeter, 'offsetWidth', { configurable: true, value: 780 })
    Object.defineProperty(perimeter, 'offsetHeight', { configurable: true, value: 180 })
    act(() => {
      resizeCallbacks[0]?.([], undefined as never)
    })
    const start = performance.now()
    runFrames(frames, 2, start)

    expect(ctx.globalCompositeOperation).toBe('lighter')

    act(() => {
      root.unmount()
    })
  })

  it('keeps the overlay but stops travelling under reduced motion', () => {
    stubMatchMedia(true)
    const { fillRect } = installCanvasMock()
    const { frames, request } = installAnimationMock()
    installObserverMock()
    const { container, root } = renderPerimeter()

    const perimeter = container.querySelector('[data-testid="composer-perimeter"]') as HTMLElement
    const canvas = perimeter.querySelector('canvas')
    expect(canvas).not.toBeNull()

    runFrames(frames, 1, performance.now())
    expect(request).toHaveBeenCalled()
    expect(frames).toHaveLength(0)
    expect(fillRect).not.toHaveBeenCalled()

    act(() => {
      root.unmount()
    })
  })

  it('disposes the animation loop and observers on unmount', () => {
    stubMatchMedia(false)
    installCanvasMock()
    const { cancel } = installAnimationMock()
    const { disconnect } = installObserverMock()
    const { root } = renderPerimeter()

    act(() => {
      root.unmount()
    })

    expect(cancel).toHaveBeenCalled()
    expect(disconnect).toHaveBeenCalled()
  })
})
