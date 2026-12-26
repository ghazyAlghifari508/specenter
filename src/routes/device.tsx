import { createFileRoute } from '@tanstack/react-router'
import { DeviceApprovalPage } from '@/features/auth/device-approval-page'

export interface DeviceRouteSearch {
  user_code?: string
}

export const Route = createFileRoute('/device')({
  validateSearch: (search: Record<string, unknown>): DeviceRouteSearch =>
    typeof search.user_code === 'string' && search.user_code.length > 0
      ? { user_code: search.user_code }
      : {},
  head: () => ({
    meta: [
      { title: 'Authorize Specenter CLI — Specenter' },
      {
        name: 'description',
        content: 'Approve a Specenter CLI sign-in request from your terminal.',
      },
    ],
  }),
  component: DeviceRoute,
})

function DeviceRoute() {
  const { user_code } = Route.useSearch()
  // Keying by the URL code resets the page's local state when the code changes.
  return <DeviceApprovalPage key={user_code ?? 'no-code'} userCode={user_code ?? null} />
}
