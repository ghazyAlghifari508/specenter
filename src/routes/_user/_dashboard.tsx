import { Outlet, createFileRoute } from '@tanstack/react-router'
import { DashboardLayout } from '@/components/layout/user/dashboard-layout'

export const Route = createFileRoute('/_user/_dashboard')({
  component: DashboardShellRoute,
})

function DashboardShellRoute() {
  return (
    <DashboardLayout>
      <Outlet />
    </DashboardLayout>
  )
}
