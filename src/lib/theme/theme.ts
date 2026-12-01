export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'specenter.theme'

const VALID_THEME_PREFERENCES = new Set<ThemePreference>(['light', 'dark', 'system'])

export function parseThemePreference(value: unknown): ThemePreference {
  if (typeof value === 'string' && VALID_THEME_PREFERENCES.has(value as ThemePreference)) {
    return value as ThemePreference
  }
  return 'system'
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'light' || preference === 'dark') {
    return preference
  }
  return systemPrefersDark ? 'dark' : 'light'
}

export function readStoredThemePreference(
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): ThemePreference {
  if (!storage) {
    return 'system'
  }
  try {
    return parseThemePreference(storage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'system'
  }
}

export function writeStoredThemePreference(
  preference: ThemePreference,
  storage: Pick<Storage, 'setItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): void {
  if (!storage) {
    return
  }
  try {
    storage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Ignore storage unavailability or quota restrictions.
  }
}

export function getSystemPrefersDark(
  matchMediaFn: ((query: string) => MediaQueryList) | undefined = typeof window !== 'undefined'
    ? window.matchMedia?.bind(window)
    : undefined,
): boolean {
  if (!matchMediaFn) {
    return false
  }
  try {
    return matchMediaFn('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

export function applyResolvedThemeToDocument(
  resolved: ResolvedTheme,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined,
): void {
  if (!doc?.documentElement) {
    return
  }
  const root = doc.documentElement
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
}

/**
 * Inline script executed in <head> before hydration to eliminate Light/Dark flash.
 * Reads stored preference without overwriting `system` with the resolved OS value.
 */
export function getPreHydrationThemeScript(): string {
  return `(function(){try{var k='${THEME_STORAGE_KEY}';var raw=null;try{raw=window.localStorage.getItem(k)}catch(e){}var pref=raw==='light'||raw==='dark'||raw==='system'?raw:'system';var dark=pref==='dark'||(pref==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);var root=document.documentElement;if(dark){root.classList.add('dark');root.style.colorScheme='dark';}else{root.classList.remove('dark');root.style.colorScheme='light';}}catch(e){}})();`
}

/**
 * Applies a theme change with a short crossfade when the browser supports the
 * View Transition API and the user has not asked for reduced motion. The
 * callback only swaps tokens, so no application state is touched.
 */
export function runThemeTransition(apply: () => void): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    apply()
    return
  }

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (typeof document.startViewTransition === 'function' && !prefersReducedMotion) {
    document.startViewTransition(apply)
    return
  }

  apply()
}
