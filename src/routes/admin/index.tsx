import { createFileRoute } from '@tanstack/react-router'
import { AdminOverviewPage } from '@/features/admin/overview/admin-overview-page'

export const Route = createFileRoute('/admin/')({
  head: () => ({
    meta: [
      { title: 'Admin overview — Specenter' },
      {
        name: 'description',
        content: 'Platform overview for authorized Specenter administrators.',
      },
    ],
  }),
  component: AdminOverviewRoute,
})

function AdminOverviewRoute() {
  return <AdminOverviewPage />
}
