import { createFileRoute } from '@tanstack/react-router'
import { BillingHistoryPage } from '@/features/billing/components/billing-history-page'

export interface BillingHistorySearch {
  page?: number
}

export const Route = createFileRoute('/_user/settings_/billing/history')({
  validateSearch: (search: Record<string, unknown>): BillingHistorySearch => {
    const page = Number(search.page)
    return Number.isFinite(page) && page > 0 ? { page: Math.floor(page) } : {}
  },
  head: () => ({ meta: [{ title: 'Billing history — Specenter' }] }),
  component: BillingHistoryRoute,
})

function BillingHistoryRoute() {
  const { page } = Route.useSearch()
  return <BillingHistoryPage page={page ?? 1} />
}
