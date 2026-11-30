import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/admin/users')({
  component: AdminLayoutRoute,
})

function AdminLayoutRoute() {
  return <Outlet />
}
