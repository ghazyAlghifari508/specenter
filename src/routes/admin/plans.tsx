import { createFileRoute } from '@tanstack/react-router'
import { AdminPlansPage } from '@/features/admin/plans/admin-plans-page'

export const Route = createFileRoute('/admin/plans')({
  head: () => ({ meta: [{ title: 'Plans & Pricing — Specenter Admin' }] }),
  component: AdminPlansPage,
})
