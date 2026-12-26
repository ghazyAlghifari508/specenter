import { createContext, useContext, type ReactNode } from 'react'
import type { SessionSnapshot, SessionUser } from '@/schemas/auth-onboarding'

/**
 * Request-scoped session state for the public chrome.
 *
 * The `_public` route resolves the snapshot on the server (and on client
 * navigation) and passes it down as loader data. Rendering from that value
 * means the first paint already matches the real session: no unauthenticated
 * flash and no hydration mismatch, because the same value is serialized to the
 * browser.
 *
 * `undefined` means "not resolved" — treated as unauthenticated for rendering,
 * which grants nothing: the server re-checks every protected operation.
 */
const PublicSessionContext = createContext<SessionSnapshot | null | undefined>(undefined)

export function PublicSessionProvider({
  snapshot,
  children,
}: {
  snapshot: SessionSnapshot | null | undefined
  children: ReactNode
}) {
  return <PublicSessionContext.Provider value={snapshot}>{children}</PublicSessionContext.Provider>
}

export interface PublicSessionState {
  /** True only for a resolved, authenticated snapshot. */
  authenticated: boolean
  /** False while the snapshot has not been resolved. */
  resolved: boolean
  user: SessionUser | null
}

export function usePublicSession(): PublicSessionState {
  const snapshot = useContext(PublicSessionContext)
  return {
    authenticated: Boolean(snapshot),
    resolved: snapshot !== undefined,
    user: snapshot?.user ?? null,
  }
}
