import { createFileRoute } from '@tanstack/react-router'
import {
  AdminSystemHealthSearchSchema,
  parseAdminSearch,
  type AdminSystemHealthSearch,
} from '@/features/admin/domain/admin-schema'
import { AdminSystemHealthPage } from '@/features/admin/health/admin-system-health-page'

export const Route = createFileRoute('/admin/system-health')({
  validateSearch: (search: Record<string, unknown>): AdminSystemHealthSearch =>
    parseAdminSearch(AdminSystemHealthSearchSchema, search),
  head: () => ({ meta: [{ title: 'System Health — Specenter Admin' }] }),
  component: AdminSystemHealthRoute,
})

function AdminSystemHealthRoute() {
  const { issue } = Route.useSearch()
  return <AdminSystemHealthPage initialIssue={issue === 'cli-sync' ? 'cli-sync' : null} />
}
