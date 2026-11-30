import { createFileRoute } from '@tanstack/react-router'
import { AdminOperationDetailPage } from '@/features/admin/operations/admin-operation-detail-page'

export const Route = createFileRoute('/admin/ai-operations/$operationId')({
  head: () => ({ meta: [{ title: 'AI operation detail — Specenter Admin' }] }),
  component: AdminOperationDetailRoute,
})

function AdminOperationDetailRoute() {
  const { operationId } = Route.useParams()
  return <AdminOperationDetailPage operationId={operationId} />
}
