import { useSyncExternalStore } from 'react'

function subscribe(callback: () => void): () => void {
  if (typeof document === 'undefined') {
    return () => {}
  }
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

function getSnapshot(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden'
}

function getServerSnapshot(): boolean {
  return true
}

/**
 * Track whether the document is foregrounded so ambient showcase animation can
 * pause while the tab is hidden.
 */
export function useDocumentVisible(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
