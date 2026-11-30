import { createFileRoute } from '@tanstack/react-router'
import { AdminUserDetailPage } from '@/features/admin/users/admin-user-detail-page'

export const Route = createFileRoute('/admin/users/$userId')({
  head: () => ({ meta: [{ title: 'User detail — Specenter Admin' }] }),
  component: AdminUserDetailRoute,
})

function AdminUserDetailRoute() {
  const { userId } = Route.useParams()
  return <AdminUserDetailPage userId={userId} />
}
