import { Outlet, createFileRoute } from '@tanstack/react-router'
import { PublicLayout } from '@/components/layout/public/public-layout'

export const Route = createFileRoute('/_public')({
  component: PublicLayoutRoute,
})

function PublicLayoutRoute() {
  return (
    <PublicLayout>
      <Outlet />
    </PublicLayout>
  )
}
