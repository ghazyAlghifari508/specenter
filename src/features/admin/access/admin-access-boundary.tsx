import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useState, type ReactNode } from 'react'
import { sanitizeInternalRedirect } from '@/schemas/auth-onboarding'
import { useMockSessionHydration, useMockSessionStore } from '@/stores/mock-session'
import { GenerationStateScreen } from '@/components/brand'
import { AccessDenied } from './access-denied'
import { resolveMockAdminAccess } from './admin-access-policy'

/**
 * Administrative route boundary. The access decision resolves before any
 * administrative page child mounts, so Overview content is never briefly shown
 * to a denied account or rendered behind an overlay. This is a UX boundary;
 * production authorization must be enforced by the backend.
 */
export function AdminAccessBoundary({ children }: { children: ReactNode }) {
  useMockSessionHydration()
  const navigate = useNavigate()
  const status = useMockSessionStore((state) => state.status)
  const user = useMockSessionStore((state) => state.user)
  const locationHref = useRouterState({ select: (state) => state.location.href })
  const access = resolveMockAdminAccess({ sessionStatus: status, user })
  // Capture the intended administrative destination once. After the boundary
  // navigates to /login, recomputing from the new location would replace the
  // redirect with the fallback.
  const [safeRedirect] = useState(() => sanitizeInternalRedirect(locationHref) ?? '/admin')

  useEffect(() => {
    if (access.state !== 'unauthenticated') {
      return
    }
    void navigate({ to: '/login', search: { redirect: safeRedirect }, replace: true })
  }, [access.state, navigate, safeRedirect])

  if (access.state === 'loading' || access.state === 'unauthenticated') {
    return <GenerationStateScreen label="Checking your access" />
  }

  if (access.state === 'denied') {
    return <AccessDenied />
  }

  return <>{children}</>
}
