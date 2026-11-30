import { createFileRoute } from '@tanstack/react-router'
import { AdminAuditLogsPage } from '@/features/admin/audit/admin-audit-logs-page'

export const Route = createFileRoute('/admin/audit-logs')({
  head: () => ({ meta: [{ title: 'Audit Logs — Specenter Admin' }] }),
  component: AdminAuditLogsPage,
})
