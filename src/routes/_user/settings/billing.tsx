import { createFileRoute } from '@tanstack/react-router'
import { BillingPage } from '@/features/billing/components/billing-page'
import { sanitizeInternalRedirect } from '@/schemas/auth-onboarding'

export interface BillingSearch {
  returnTo?: string
}

export const Route = createFileRoute('/_user/settings/billing')({
  validateSearch: (search: Record<string, unknown>): BillingSearch => {
    const returnTo = sanitizeInternalRedirect(
      typeof search.returnTo === 'string' ? search.returnTo : null,
    )
    return returnTo ? { returnTo } : {}
  },
  head: () => ({
    meta: [{ title: 'Plan & billing — Specenter' }],
  }),
  component: BillingRoute,
})

function BillingRoute() {
  const { returnTo } = Route.useSearch()
  return <BillingPage returnTo={returnTo} />
}
