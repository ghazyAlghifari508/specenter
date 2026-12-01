// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeIconToggle, ThemeOptionList } from '@/components/shared/theme-toggle'
import {
  THEME_STORAGE_KEY,
  ThemeProvider,
  getPreHydrationThemeScript,
  parseThemePreference,
  readStoredThemePreference,
  resolveTheme,
  useTheme,
  writeStoredThemePreference,
} from '@/lib/theme'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function createMockMatchMedia(initialMatches: boolean) {
  let matches = initialMatches
  const listeners = new Set<(event: MediaQueryListEvent) => void>()

  const mql = {
    get matches() {
      return matches
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addEventListener: vi.fn((_type: string, cb: (event: MediaQueryListEvent) => void) => {
      listeners.add(cb)
    }),
    removeEventListener: vi.fn((_type: string, cb: (event: MediaQueryListEvent) => void) => {
      listeners.delete(cb)
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList

  return {
    mql,
    listeners,
    setMatches(next: boolean) {
      matches = next
      const event = { matches: next, media: '(prefers-color-scheme: dark)' } as MediaQueryListEvent
      for (const cb of listeners) {
        cb(event)
      }
    },
  }
}

function installViewTransitionMock({ failReady = false } = {}) {
  let resolveFinished!: () => void
  let rejectFinished!: (reason?: unknown) => void
  const finished = new Promise<void>((resolve, reject) => {
    resolveFinished = resolve
    rejectFinished = reject
  })
  const ready = failReady ? Promise.reject(new Error('View Transition failed')) : Promise.resolve()
  const cancel = vi.fn()
  const animate = vi.fn(() => ({ cancel }) as unknown as Animation)
  Object.defineProperty(document.documentElement, 'animate', {
    configurable: true,
    value: animate,
  })
  const startViewTransition = vi.fn((callback: () => void) => {
    callback()
    return {
      ready,
      finished,
      updateCallbackDone: ready,
      skipTransition: vi.fn(),
      types: new Set(),
    } as unknown as ViewTransition
  })
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: startViewTransition,
  })

  return { startViewTransition, animate, cancel, resolveFinished, rejectFinished }
}

function ThemeProbe() {
  const { preference, resolvedTheme } = useTheme()
  return (
    <div>
      <span data-testid="pref">{preference}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <ThemeIconToggle />
      <ThemeOptionList />
    </div>
  )
}

describe('theme foundation', () => {
  let container: HTMLDivElement

  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    document.documentElement.style.colorScheme = ''
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    container.remove()
    Reflect.deleteProperty(document, 'startViewTransition')
    Reflect.deleteProperty(document.documentElement, 'animate')
    delete document.documentElement.dataset.magicuiThemeVt
    document.documentElement.style.removeProperty('--magicui-theme-toggle-vt-duration')
    document.documentElement.style.removeProperty('--magicui-theme-vt-clip-from')
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('parses valid preferences and falls back to system for invalid inputs', () => {
    expect(parseThemePreference('light')).toBe('light')
    expect(parseThemePreference('dark')).toBe('dark')
    expect(parseThemePreference('system')).toBe('system')
    expect(parseThemePreference('midnight')).toBe('system')
    expect(parseThemePreference(null)).toBe('system')
  })

  it('resolves explicit and system preferences accurately', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })

  it('handles unavailable or throwing browser storage without crashing', () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }

    expect(readStoredThemePreference(throwingStorage)).toBe('system')
    expect(() => writeStoredThemePreference('dark', throwingStorage)).not.toThrow()
  })

  it('pre-hydration script applies OS dark mode without overwriting stored system choice', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'system')
    const mock = createMockMatchMedia(true)
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mock.mql),
    )

    // Execute generated pre-hydration inline script
    new Function(getPreHydrationThemeScript())()

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
  })
  it('applies the canonical preference immediately when View Transitions are unsupported', () => {
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) =>
        query.includes('prefers-reduced-motion') ? { matches: false, media: query } : mock.mql,
      ),
    )

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const darkBtn = container.querySelector(
      'button[aria-label="Switch to dark theme"]',
    ) as HTMLButtonElement
    act(() => {
      darkBtn.click()
    })

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(localStorage.getItem('theme')).toBeNull()
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(document.documentElement.dataset.magicuiThemeVt).toBeUndefined()

    act(() => {
      root.unmount()
    })
  })

  it('reveals dark from the clicked toggle with the circular clip-path transition', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) =>
        query.includes('prefers-reduced-motion') ? { matches: false, media: query } : mock.mql,
      ),
    )
    const { startViewTransition, animate, cancel, resolveFinished } = installViewTransitionMock()

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const darkBtn = container.querySelector(
      'button[aria-label="Switch to dark theme"]',
    ) as HTMLButtonElement
    vi.spyOn(darkBtn, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 50,
      width: 34,
      height: 34,
      x: 100,
      y: 50,
      right: 134,
      bottom: 84,
      toJSON: () => ({}),
    } as DOMRect)

    act(() => {
      darkBtn.click()
    })

    const rootEl = document.documentElement
    expect(startViewTransition).toHaveBeenCalledOnce()
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(rootEl.classList.contains('dark')).toBe(true)
    expect(rootEl.style.colorScheme).toBe('dark')
    expect(rootEl.dataset.magicuiThemeVt).toBe('active')
    expect(rootEl.style.getPropertyValue('--magicui-theme-toggle-vt-duration')).toBe('400ms')
    expect(rootEl.style.getPropertyValue('--magicui-theme-vt-clip-from')).toBe(
      'circle(0% at 11.42578125% 8.723958333333332%)',
    )

    await act(async () => {
      await Promise.resolve()
    })

    expect(animate).toHaveBeenCalledOnce()
    expect(animate).toHaveBeenCalledWith(
      {
        clipPath: [
          'circle(0% at 11.42578125% 8.723958333333332%)',
          expect.stringContaining('circle('),
        ],
      },
      expect.objectContaining({
        duration: 400,
        easing: 'ease-in-out',
        fill: 'forwards',
        pseudoElement: '::view-transition-new(root)',
      }),
    )

    await act(async () => {
      resolveFinished()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(cancel).toHaveBeenCalled()
    expect(rootEl.dataset.magicuiThemeVt).toBeUndefined()
    expect(rootEl.style.getPropertyValue('--magicui-theme-toggle-vt-duration')).toBe('')
    expect(rootEl.style.getPropertyValue('--magicui-theme-vt-clip-from')).toBe('')

    act(() => {
      root.unmount()
    })
  })

  it('reveals light from the clicked toggle when switching back from dark', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    document.documentElement.classList.add('dark')
    const mock = createMockMatchMedia(true)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) =>
        query.includes('prefers-reduced-motion') ? { matches: false, media: query } : mock.mql,
      ),
    )
    const { startViewTransition, resolveFinished } = installViewTransitionMock()

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const lightBtn = container.querySelector(
      'button[aria-label="Switch to light theme"]',
    ) as HTMLButtonElement
    act(() => {
      lightBtn.click()
    })

    expect(startViewTransition).toHaveBeenCalledOnce()
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(document.documentElement.dataset.magicuiThemeVt).toBe('active')

    resolveFinished()
    act(() => {
      root.unmount()
    })
  })

  it('uses one reveal for option selections and skips it when the appearance is unchanged', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) =>
        query.includes('prefers-reduced-motion') ? { matches: false, media: query } : mock.mql,
      ),
    )
    const { startViewTransition, resolveFinished } = installViewTransitionMock()

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const options = () => container.querySelectorAll('button[role="radio"]')
    const systemOption = options()[2] as HTMLButtonElement
    act(() => {
      systemOption.click()
    })

    // Light -> System while the OS is light keeps the same appearance.
    expect(startViewTransition).not.toHaveBeenCalled()
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')

    const darkOption = options()[1] as HTMLButtonElement
    act(() => {
      darkOption.click()
    })

    expect(startViewTransition).toHaveBeenCalledOnce()
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    resolveFinished()
    act(() => {
      root.unmount()
    })
  })

  it('persists preferences, responds to OS changes in system mode, and cleans up listeners', () => {
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mock.mql),
    )

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const prefEl = () => container.querySelector('[data-testid="pref"]')?.textContent
    const resolvedEl = () => container.querySelector('[data-testid="resolved"]')?.textContent

    expect(prefEl()).toBe('system')
    expect(resolvedEl()).toBe('light')

    // OS switches to dark while preference is 'system'
    act(() => {
      mock.setMatches(true)
    })
    expect(prefEl()).toBe('system')
    expect(resolvedEl()).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    // User clicks Light option
    const lightBtn = container.querySelector('button[role="radio"]') as HTMLButtonElement
    act(() => {
      lightBtn.click()
    })
    expect(prefEl()).toBe('light')
    expect(resolvedEl()).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    // Toggle via navbar Sun/Moon button switches to dark
    const toggleBtn = container.querySelector(
      'button[aria-label="Switch to dark theme"]',
    ) as HTMLButtonElement
    act(() => {
      toggleBtn.click()
    })
    expect(prefEl()).toBe('dark')
    expect(resolvedEl()).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

    // Unmount removes matchMedia event listener cleanly
    act(() => {
      root.unmount()
    })
    expect(mock.mql.removeEventListener).toHaveBeenCalledTimes(1)
  })

  it('skips the circular reveal when reduced motion is requested', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) =>
        query.includes('prefers-reduced-motion')
          ? { matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }
          : mock.mql,
      ),
    )
    const { startViewTransition } = installViewTransitionMock()

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const darkBtn = container.querySelector(
      'button[aria-label="Switch to dark theme"]',
    ) as HTMLButtonElement
    act(() => {
      darkBtn.click()
    })

    expect(startViewTransition).not.toHaveBeenCalled()
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(document.documentElement.dataset.magicuiThemeVt).toBeUndefined()
    expect(
      document.documentElement.style.getPropertyValue('--magicui-theme-toggle-vt-duration'),
    ).toBe('')

    act(() => {
      root.unmount()
    })
  })

  it('cleans transition state when the View Transition is cancelled', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) =>
        query.includes('prefers-reduced-motion') ? { matches: false, media: query } : mock.mql,
      ),
    )
    const { rejectFinished } = installViewTransitionMock()

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const darkBtn = container.querySelector(
      'button[aria-label="Switch to dark theme"]',
    ) as HTMLButtonElement
    act(() => {
      darkBtn.click()
    })
    expect(document.documentElement.dataset.magicuiThemeVt).toBe('active')

    await act(async () => {
      rejectFinished(new Error('cancelled'))
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(document.documentElement.dataset.magicuiThemeVt).toBeUndefined()
    expect(
      document.documentElement.style.getPropertyValue('--magicui-theme-toggle-vt-duration'),
    ).toBe('')
    expect(document.documentElement.style.getPropertyValue('--magicui-theme-vt-clip-from')).toBe('')

    act(() => {
      root.unmount()
    })
  })

  it('cleans transition state when the reveal cannot start', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) =>
        query.includes('prefers-reduced-motion') ? { matches: false, media: query } : mock.mql,
      ),
    )
    const { resolveFinished } = installViewTransitionMock({ failReady: true })

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const darkBtn = container.querySelector(
      'button[aria-label="Switch to dark theme"]',
    ) as HTMLButtonElement
    act(() => {
      darkBtn.click()
    })

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.dataset.magicuiThemeVt).toBeUndefined()

    resolveFinished()
    act(() => {
      root.unmount()
    })
  })

  it('applies the theme immediately when starting the View Transition throws', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) =>
        query.includes('prefers-reduced-motion') ? { matches: false, media: query } : mock.mql,
      ),
    )
    const startViewTransition = vi.fn(() => {
      throw new Error('unsupported')
    })
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: startViewTransition,
    })

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const darkBtn = container.querySelector(
      'button[aria-label="Switch to dark theme"]',
    ) as HTMLButtonElement
    act(() => {
      darkBtn.click()
    })

    expect(startViewTransition).toHaveBeenCalledOnce()
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.dataset.magicuiThemeVt).toBeUndefined()

    act(() => {
      root.unmount()
    })
  })

  it('applies rapid repeated clicks without nesting View Transitions', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) =>
        query.includes('prefers-reduced-motion') ? { matches: false, media: query } : mock.mql,
      ),
    )
    const { startViewTransition, resolveFinished } = installViewTransitionMock()

    const root = createRoot(container)
    act(() => {
      root.render(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const darkBtn = container.querySelector(
      'button[aria-label="Switch to dark theme"]',
    ) as HTMLButtonElement
    act(() => {
      darkBtn.click()
    })
    const lightBtn = container.querySelector(
      'button[aria-label="Switch to light theme"]',
    ) as HTMLButtonElement
    act(() => {
      lightBtn.click()
    })

    expect(startViewTransition).toHaveBeenCalledOnce()
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.dataset.magicuiThemeVt).toBe('active')

    await act(async () => {
      resolveFinished()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(document.documentElement.dataset.magicuiThemeVt).toBeUndefined()

    act(() => {
      root.unmount()
    })
  })
})
