import { useQuery } from '@tanstack/react-query'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useState, type ReactNode } from 'react'
import { sanitizeInternalRedirect } from '@/schemas/auth-onboarding'
import { fetchAdminAccessFn } from '@/services/auth-functions'
import { useSessionStore } from '@/stores/session'
import { GenerationStateScreen } from '@/components/brand'
import { AccessDenied } from './access-denied'

export const adminAccessQueryKey = (accountId: string | null) =>
  ['admin-access', accountId ?? 'anonymous'] as const

/**
 * Administrative route boundary.
 *
 * Access is decided by the server from the authenticated account's persisted
 * role, never from a configurable client list or mutable client state. The
 * boundary resolves before any administrative page child mounts, so Overview
 * content is never briefly shown to a denied account.
 *
 * This is a UX boundary only. Every administrative read or write must also be
 * authorized on the server; changing this component cannot grant access.
 */
export function AdminAccessBoundary({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const status = useSessionStore((state) => state.status)
  const accountId = useSessionStore((state) => state.user?.id ?? null)
  const authenticated = status === 'authenticated'
  const locationHref = useRouterState({ select: (state) => state.location.href })

  const accessQuery = useQuery({
    queryKey: adminAccessQueryKey(accountId),
    queryFn: () => fetchAdminAccessFn(),
    enabled: authenticated,
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  })

  // Capture the intended administrative destination once. After the boundary
  // navigates to /login, recomputing from the new location would replace the
  // redirect with the fallback.
  const [safeRedirect] = useState(() => sanitizeInternalRedirect(locationHref) ?? '/admin')

  const access = !authenticated
    ? status === 'initializing'
      ? 'loading'
      : 'unauthenticated'
    : accessQuery.isPending
      ? 'loading'
      : accessQuery.data === 'allowed'
        ? 'allowed'
        : accessQuery.data === 'denied'
          ? 'denied'
          : 'unauthenticated'

  useEffect(() => {
    if (access !== 'unauthenticated') {
      return
    }
    void navigate({ to: '/login', search: { redirect: safeRedirect }, replace: true })
  }, [access, navigate, safeRedirect])

  if (access === 'loading' || access === 'unauthenticated') {
    return <GenerationStateScreen label="Checking your access" />
  }

  if (access === 'denied') {
    return <AccessDenied />
  }

  return <>{children}</>
}
