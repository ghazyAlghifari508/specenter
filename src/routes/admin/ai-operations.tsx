import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/admin/ai-operations')({
  component: AdminLayoutRoute,
})

function AdminLayoutRoute() {
  return <Outlet />
}
