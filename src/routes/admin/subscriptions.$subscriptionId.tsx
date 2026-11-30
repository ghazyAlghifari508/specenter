import { createFileRoute } from '@tanstack/react-router'
import { AdminSubscriptionDetailPage } from '@/features/admin/subscriptions/admin-subscription-detail-page'

export const Route = createFileRoute('/admin/subscriptions/$subscriptionId')({
  head: () => ({ meta: [{ title: 'Subscription detail — Specenter Admin' }] }),
  component: AdminSubscriptionDetailRoute,
})

function AdminSubscriptionDetailRoute() {
  const { subscriptionId } = Route.useParams()
  return <AdminSubscriptionDetailPage subscriptionId={subscriptionId} />
}
