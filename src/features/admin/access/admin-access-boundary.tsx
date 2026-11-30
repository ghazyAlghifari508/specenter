import { useNavigate, useRouterState } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { sanitizeInternalRedirect } from '@/schemas/auth-onboarding'
import { useMockSessionHydration, useMockSessionStore } from '@/stores/mock-session'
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
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-5 text-foreground-secondary">
        <div className="flex items-center gap-2.5 text-[14px]">
          <Loader2 className="size-4 motion-safe:animate-spin text-accent" aria-hidden="true" />
          <span>Resolving administrative access...</span>
        </div>
      </div>
    )
  }

  if (access.state === 'denied') {
    return <AccessDenied />
  }

  return <>{children}</>
}
