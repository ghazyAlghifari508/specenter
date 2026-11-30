import { createFileRoute } from '@tanstack/react-router'
import {
  AdminUsersSearchSchema,
  normalizeAdminPage,
  parseAdminSearch,
  type AdminUsersSearch,
} from '@/features/admin/domain/admin-schema'
import { normalizeAdminPageSize } from '@/features/admin/domain/admin-paging'
import { AdminUsersPage } from '@/features/admin/users/admin-users-page'

export const Route = createFileRoute('/admin/users/')({
  validateSearch: (search: Record<string, unknown>): AdminUsersSearch =>
    parseAdminSearch(AdminUsersSearchSchema, {
      ...search,
      page: search.page === undefined ? undefined : normalizeAdminPage(search.page),
      pageSize: search.pageSize === undefined ? undefined : normalizeAdminPageSize(search.pageSize),
    }),
  head: () => ({ meta: [{ title: 'Users — Specenter Admin' }] }),
  component: AdminUsersIndexRoute,
})

function AdminUsersIndexRoute() {
  const { search, plan, status, sort, page, pageSize } = Route.useSearch()

  return (
    <AdminUsersPage
      initialFilter={{
        search: search ?? '',
        planId: plan ?? null,
        accountStatus: status ?? null,
        sort: sort ?? 'newest',
      }}
      initialPage={page ?? 1}
      initialPageSize={pageSize}
    />
  )
}
