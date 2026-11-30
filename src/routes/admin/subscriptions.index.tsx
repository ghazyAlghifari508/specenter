import { createFileRoute } from '@tanstack/react-router'
import {
  AdminSubscriptionsSearchSchema,
  normalizeAdminPage,
  parseAdminSearch,
  type AdminSubscriptionsSearch,
} from '@/features/admin/domain/admin-schema'
import { normalizeAdminPageSize } from '@/features/admin/domain/admin-paging'
import { AdminSubscriptionsPage } from '@/features/admin/subscriptions/admin-subscriptions-page'

export const Route = createFileRoute('/admin/subscriptions/')({
  validateSearch: (search: Record<string, unknown>): AdminSubscriptionsSearch =>
    parseAdminSearch(AdminSubscriptionsSearchSchema, {
      ...search,
      page: search.page === undefined ? undefined : normalizeAdminPage(search.page),
      pageSize: search.pageSize === undefined ? undefined : normalizeAdminPageSize(search.pageSize),
    }),
  head: () => ({ meta: [{ title: 'Subscriptions — Specenter Admin' }] }),
  component: AdminSubscriptionsIndexRoute,
})

function AdminSubscriptionsIndexRoute() {
  const { filter, search, plan, status, expiration, sort, page, pageSize } = Route.useSearch()

  return (
    <AdminSubscriptionsPage
      initialFilter={{
        search: search ?? '',
        planId: plan ?? null,
        status: filter === 'ending' ? 'ending' : (status ?? null),
        expiration: expiration ?? 'any',
        sort: sort ?? 'recently-updated',
      }}
      initialPage={page ?? 1}
      initialPageSize={pageSize}
    />
  )
}
