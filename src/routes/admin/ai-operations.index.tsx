import { createFileRoute } from '@tanstack/react-router'
import {
  AdminAiOperationsSearchSchema,
  parseAdminSearch,
  type AdminAiOperationsSearch,
} from '@/features/admin/domain/admin-schema'
import { AdminOperationsPage } from '@/features/admin/operations/admin-operations-page'

export const Route = createFileRoute('/admin/ai-operations/')({
  validateSearch: (search: Record<string, unknown>): AdminAiOperationsSearch =>
    parseAdminSearch(AdminAiOperationsSearchSchema, search),
  head: () => ({ meta: [{ title: 'AI Operations — Specenter Admin' }] }),
  component: AdminAiOperationsIndexRoute,
})

function AdminAiOperationsIndexRoute() {
  const { status } = Route.useSearch()

  return <AdminOperationsPage initialFilter={{ status: status === 'failed' ? 'failed' : null }} />
}
