import { Outlet, createFileRoute, useNavigate, useRouterState } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useEffect } from 'react'
import { AccountRestrictionGate } from '@/features/admin/restriction/account-restriction-gate'
import { sanitizeInternalRedirect } from '@/schemas/auth-onboarding'
import { useMockSessionHydration, useMockSessionStore } from '@/stores/mock-session'

export const Route = createFileRoute('/_user')({
  component: UserProtectedLayoutRoute,
})

function UserProtectedLayoutRoute() {
  useMockSessionHydration()
  const navigate = useNavigate()
  const locationHref = useRouterState({ select: (state) => state.location.href })

  const status = useMockSessionStore((state) => state.status)
  const user = useMockSessionStore((state) => state.user)
  const onboardingStatus = useMockSessionStore((state) => state.onboardingStatus)
  const safeRedirect = sanitizeInternalRedirect(locationHref) ?? '/app'

  useEffect(() => {
    if (status === 'initializing') {
      return
    }
    if (status === 'unauthenticated') {
      void navigate({
        to: '/login',
        search: { redirect: safeRedirect },
        replace: true,
      })
      return
    }
    if (onboardingStatus !== 'completed' && onboardingStatus !== 'skipped') {
      void navigate({
        to: '/onboarding',
        search: { redirect: safeRedirect },
        replace: true,
      })
    }
  }, [navigate, onboardingStatus, safeRedirect, status])

  if (status === 'initializing') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground-secondary">
        <div className="flex items-center gap-2.5 text-[14px]">
          <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading workspace...</span>
        </div>
      </div>
    )
  }

  if (
    status !== 'authenticated' ||
    (onboardingStatus !== 'completed' && onboardingStatus !== 'skipped')
  ) {
    return null
  }

  return (
    <AccountRestrictionGate accountId={user?.id ?? null}>
      <Outlet />
    </AccountRestrictionGate>
  )
}
