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
  it('applies the canonical preference synchronously without owning a View Transition', () => {
    const mock = createMockMatchMedia(false)
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mock.mql),
    )

    const startTransition = vi.fn()
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: startTransition,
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

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(startTransition).not.toHaveBeenCalled()

    act(() => {
      root.unmount()
    })
    Reflect.deleteProperty(document, 'startViewTransition')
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
})
