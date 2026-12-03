// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ClosingWaveBackground } from '@/features/landing/components/closing-wave-background'
import { ThemeProvider, useTheme } from '@/lib/theme'

/**
 * The upstream vendor component is replaced here: its WebGL engine cannot run in
 * jsdom, and this suite verifies the integration contract instead — the approved
 * configuration, the theme colors, and the lifecycle flags it receives. The
 * no-WebGL2 fallback lives in its own file, because the support probe is cached
 * per module instance.
 */
const patternWavesMock = vi.hoisted(() =>
  vi.fn((props: Record<string, unknown>): null => {
    void props
    return null
  }),
)

vi.mock('@/components/ui/pattern-waves', () => ({ default: patternWavesMock }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const themeControl: { setPreference: ((preference: 'light' | 'dark') => void) | null } = {
  setPreference: null,
}

function ThemeControl() {
  const { setPreference } = useTheme()

  useEffect(() => {
    themeControl.setPreference = setPreference
  }, [setPreference])

  return null
}

let container: HTMLElement | null = null
let root: Root | null = null
let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  patternWavesMock.mockClear()
  visibility = 'visible'
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  )
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  })
  // The waves only stream where WebGL2 exists.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (() => ({}) as unknown as RenderingContext) as never,
  )
})

afterEach(async () => {
  if (root) {
    const mounted = root
    await act(async () => {
      mounted.unmount()
    })
  }
  container?.remove()
  container = null
  root = null
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function mount(preference: 'light' | 'dark') {
  container = document.createElement('div')
  document.body.appendChild(container)
  const mounted = createRoot(container)
  root = mounted
  await act(async () => {
    mounted.render(
      <ThemeProvider defaultPreference={preference}>
        <ThemeControl />
        <ClosingWaveBackground />
      </ThemeProvider>,
    )
  })
  return container
}

function lastProps(): Record<string, unknown> {
  const props = patternWavesMock.mock.calls.at(-1)?.[0]
  if (!props) {
    throw new Error('Pattern Waves was never rendered')
  }
  return props
}

describe('closing CTA Pattern Waves background', () => {
  it('renders the approved silk dot configuration behind the CTA', async () => {
    const host = await mount('light')

    const wrapper = host.querySelector('[data-testid="closing-wave-background"]')
    expect(wrapper).not.toBeNull()
    expect(wrapper?.getAttribute('aria-hidden')).toBe('true')
    // The canvas never receives pointer events; the composer keeps every click.
    expect(wrapper?.className).toContain('pointer-events-none')
    expect(wrapper?.className).toContain('absolute inset-0')

    expect(lastProps()).toMatchObject({
      preset: 'silk',
      pattern: 'dot',
      wave: 'silk',
      fade: 'edges',
      spacing: 9,
      markSize: 0.95,
      depth: 0.95,
      light: 0,
      shine: 0.8,
      contrast: 1.2,
      speed: 0.35,
      scale: 1,
      direction: 20,
      fadeSize: 0.5,
      characters: '.:-=+*#%@',
      interactive: true,
      cursorSize: 50,
      cursorStrength: 0.6,
      intro: true,
      // The light surface needs the stronger pass to match the dark field.
      opacity: 0.85,
      backgroundColor: 'rgba(0, 0, 0, 0)',
      paused: false,
    })
  })

  it('follows the theme without remounting the background', async () => {
    const host = await mount('light')
    expect(lastProps().color).toBe('#168BFF')
    expect(lastProps().opacity).toBe(0.85)
    const wrapper = host.querySelector('[data-testid="closing-wave-background"]')

    await act(async () => {
      themeControl.setPreference?.('dark')
    })

    expect(lastProps().color).toBe('#00b8ed')
    expect(lastProps().opacity).toBe(0.5)
    expect(host.querySelector('[data-testid="closing-wave-background"]')).toBe(wrapper)
  })

  it('pauses the waves while the tab is hidden and resumes when it returns', async () => {
    await mount('light')
    expect(lastProps().paused).toBe(false)

    await act(async () => {
      visibility = 'hidden'
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(lastProps().paused).toBe(true)

    await act(async () => {
      visibility = 'visible'
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(lastProps().paused).toBe(false)
  })
})
