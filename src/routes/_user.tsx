import {
  Outlet,
  createFileRoute,
  useNavigate,
  useParams,
  useRouterState,
} from '@tanstack/react-router'
import { useEffect } from 'react'
import { useAccountRestrictionQuery } from '@/features/admin/hooks/use-account-restriction'
import { AccountRestrictionGate } from '@/features/admin/restriction/account-restriction-gate'
import { useProjectQuery } from '@/features/projects/hooks/use-projects'
import { GenerationStateScreen } from '@/components/brand'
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

  const signedIn = status === 'authenticated'

  // Project destination addressed by the URL. The workspace boot presentation
  // has to keep the branded loader mounted until this record is available, and
  // it resolves before the addressed project page is mounted.
  const projectId = useParams({ from: '/_user/projects/$projectId', shouldThrow: false })?.projectId

  // Same owner resolution as the boundaries below, so both share one cache
  // entry: `AccountRestrictionGate` and the workspace pages read the same keys.
  const accountId = signedIn ? (user?.id ?? null) : null
  const projectOwnerId = signedIn ? (user?.id ?? 'user_demo') : null
  const restrictionQuery = useAccountRestrictionQuery(accountId)
  const projectQuery = useProjectQuery(projectOwnerId, projectId ?? '')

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

  // One boot state for application initialization, the account-access check and
  // project hydration. Because every phase reports into this single condition,
  // the branded loader stays mounted — with its reveal animation uninterrupted
  // — until the needed workspace data is available, and it is never replaced by
  // a second loading screen.
  const accessPending = Boolean(accountId) && restrictionQuery.isPending
  const projectPending = Boolean(projectId) && projectQuery.isLoading && !projectQuery.data
  const workspaceBooting =
    status === 'initializing' || (signedIn && (accessPending || projectPending))

  if (workspaceBooting) {
    return <GenerationStateScreen label="Loading Specenter" />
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
