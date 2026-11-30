import { createFileRoute } from '@tanstack/react-router'
import {
  AdminTransactionsSearchSchema,
  normalizeAdminPage,
  parseAdminSearch,
  type AdminTransactionsSearch,
} from '@/features/admin/domain/admin-schema'
import { normalizeAdminPageSize } from '@/features/admin/domain/admin-paging'
import { AdminTransactionsPage } from '@/features/admin/transactions/admin-transactions-page'

export const Route = createFileRoute('/admin/transactions/')({
  validateSearch: (search: Record<string, unknown>): AdminTransactionsSearch =>
    parseAdminSearch(AdminTransactionsSearchSchema, {
      ...search,
      page: search.page === undefined ? undefined : normalizeAdminPage(search.page),
      pageSize: search.pageSize === undefined ? undefined : normalizeAdminPageSize(search.pageSize),
    }),
  head: () => ({ meta: [{ title: 'Transactions — Specenter Admin' }] }),
  component: AdminTransactionsIndexRoute,
})

function AdminTransactionsIndexRoute() {
  const { status, search, kind, dateRange, sort, page, pageSize } = Route.useSearch()

  return (
    <AdminTransactionsPage
      initialFilter={{
        search: search ?? '',
        status: status ?? null,
        kind: kind ?? null,
        dateRange: dateRange ?? 'any',
        sort: sort ?? 'newest',
      }}
      initialPage={page ?? 1}
      initialPageSize={pageSize}
    />
  )
}
