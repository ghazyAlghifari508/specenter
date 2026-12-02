import { useCallback, useSyncExternalStore } from 'react'

function getServerSnapshot(): boolean {
  return false
}

/**
 * Subscribe to a CSS media query without hydration mismatch. The server
 * snapshot is always `false`, so the first client render matches the markup
 * React hydrates and the real value lands on the following commit.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onStoreChange: () => void): (() => void) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => {}
      }

      const mediaQuery = window.matchMedia(query)

      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', onStoreChange)
        return () => mediaQuery.removeEventListener('change', onStoreChange)
      }

      mediaQuery.addListener(onStoreChange)
      return () => mediaQuery.removeListener(onStoreChange)
    },
    [query],
  )

  const getSnapshot = useCallback((): boolean => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false
    }
    return window.matchMedia(query).matches
  }, [query])

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
