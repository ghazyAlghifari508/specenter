import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/admin/transactions')({
  component: AdminLayoutRoute,
})

function AdminLayoutRoute() {
  return <Outlet />
}
