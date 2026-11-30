import { Outlet, createFileRoute } from '@tanstack/react-router'
import { AdminAccessBoundary } from '@/features/admin/access/admin-access-boundary'
import { AdminShell } from '@/features/admin/shell/admin-shell'

export const Route = createFileRoute('/admin')({
  head: () => ({
    meta: [{ title: 'Admin — Specenter' }],
  }),
  component: AdminLayoutRoute,
})

function AdminLayoutRoute() {
  return (
    <AdminAccessBoundary>
      <AdminShell>
        <Outlet />
      </AdminShell>
    </AdminAccessBoundary>
  )
}
