import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  THEME_STORAGE_KEY,
  applyResolvedThemeToDocument,
  getSystemPrefersDark,
  readStoredThemePreference,
  resolveTheme,
  runThemeTransition,
  writeStoredThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from './theme'

export interface ThemeContextValue {
  preference: ThemePreference
  resolvedTheme: ResolvedTheme
  setPreference: (preference: ThemePreference) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

const preferenceListeners = new Set<() => void>()

function emitPreferenceChange() {
  for (const listener of preferenceListeners) {
    listener()
  }
}

function subscribePreference(listener: () => void) {
  preferenceListeners.add(listener)

  const handleStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) {
      listener()
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage)
  }

  return () => {
    preferenceListeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage)
    }
  }
}

function subscribeSystemDark(listener: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {}
  }

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  mediaQuery.addEventListener('change', listener)
  return () => {
    mediaQuery.removeEventListener('change', listener)
  }
}

export interface ThemeProviderProps {
  children: ReactNode
  defaultPreference?: ThemePreference
}

export function ThemeProvider({ children, defaultPreference = 'system' }: ThemeProviderProps) {
  const preference = useSyncExternalStore(
    subscribePreference,
    readStoredThemePreference,
    () => defaultPreference,
  )

  const systemPrefersDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemPrefersDark,
    () => false,
  )

  const resolvedTheme = useMemo(
    () => resolveTheme(preference, systemPrefersDark),
    [preference, systemPrefersDark],
  )

  useEffect(() => {
    applyResolvedThemeToDocument(resolvedTheme)
  }, [resolvedTheme])

  const setPreference = useCallback((next: ThemePreference) => {
    writeStoredThemePreference(next)

    runThemeTransition(() => {
      applyResolvedThemeToDocument(resolveTheme(next, getSystemPrefersDark()))
    })

    emitPreferenceChange()
  }, [])

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, resolvedTheme, setPreference }),
    [preference, resolvedTheme, setPreference],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}
