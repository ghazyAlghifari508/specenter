import { createFileRoute } from '@tanstack/react-router'
import { AuthPage } from '@/features/auth/auth-page'

export interface AuthRouteSearch {
  redirect?: string
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): AuthRouteSearch =>
    typeof search.redirect === 'string' && search.redirect.length > 0
      ? { redirect: search.redirect }
      : {},
  head: () => ({
    meta: [
      { title: 'Sign in — Specenter' },
      {
        name: 'description',
        content: 'Sign in to Specenter with Google or GitHub to continue to your workspace.',
      },
    ],
  }),
  component: LoginRoute,
})

function LoginRoute() {
  const { redirect } = Route.useSearch()
  return <AuthPage mode="login" redirectParam={redirect} />
}
