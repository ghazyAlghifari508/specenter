import { Outlet, createFileRoute } from '@tanstack/react-router'
import { PublicLayout } from '@/components/layout/public/public-layout'
import { PublicNotFound } from '@/features/errors/public-not-found'

export const Route = createFileRoute('/_public')({
  component: PublicLayoutRoute,
  notFoundComponent: PublicNotFound,
})

function PublicLayoutRoute() {
  return (
    <PublicLayout>
      <Outlet />
    </PublicLayout>
  )
}
