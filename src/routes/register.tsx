import { createFileRoute } from '@tanstack/react-router'
import { AuthPage } from '@/features/auth/auth-page'

export interface RegisterRouteSearch {
  redirect?: string
  error?: string
}

export const Route = createFileRoute('/register')({
  validateSearch: (search: Record<string, unknown>): RegisterRouteSearch => ({
    ...(typeof search.redirect === 'string' && search.redirect.length > 0
      ? { redirect: search.redirect }
      : {}),
    ...(typeof search.error === 'string' && search.error.length > 0 ? { error: search.error } : {}),
  }),
  head: () => ({
    meta: [
      { title: 'Create account — Specenter' },
      {
        name: 'description',
        content: 'Create your Specenter account and start planning software architecture.',
      },
    ],
  }),
  component: RegisterRoute,
})

function RegisterRoute() {
  const { redirect } = Route.useSearch()
  return <AuthPage mode="register" redirectParam={redirect} />
}
