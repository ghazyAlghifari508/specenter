import { createFileRoute } from '@tanstack/react-router'
import { BillingPage } from '@/features/billing/components/billing-page'
import { sanitizeInternalRedirect } from '@/schemas/auth-onboarding'

export interface BillingSearch {
  returnTo?: string
  pricing?: 'open'
}

export const Route = createFileRoute('/_user/settings/billing')({
  validateSearch: (search: Record<string, unknown>): BillingSearch => {
    const returnTo = sanitizeInternalRedirect(
      typeof search.returnTo === 'string' ? search.returnTo : null,
    )
    const pricing = search.pricing === 'open' ? ('open' as const) : undefined
    return {
      ...(returnTo ? { returnTo } : {}),
      ...(pricing ? { pricing } : {}),
    }
  },
  head: () => ({
    meta: [{ title: 'Plan & billing — Specenter' }],
  }),
  component: BillingRoute,
})

function BillingRoute() {
  const { returnTo, pricing } = Route.useSearch()
  return <BillingPage returnTo={returnTo} openPricing={pricing === 'open'} />
}
