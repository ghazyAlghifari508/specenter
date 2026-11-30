import { createFileRoute } from '@tanstack/react-router'
import { AdminTransactionDetailPage } from '@/features/admin/transactions/admin-transaction-detail-page'

export const Route = createFileRoute('/admin/transactions/$transactionId')({
  head: () => ({ meta: [{ title: 'Transaction detail — Specenter Admin' }] }),
  component: AdminTransactionDetailRoute,
})

function AdminTransactionDetailRoute() {
  const { transactionId } = Route.useParams()
  return <AdminTransactionDetailPage transactionId={transactionId} />
}
