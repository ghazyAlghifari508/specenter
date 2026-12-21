import { useState } from 'react'
import { useSessionStore } from '@/stores/session'
import { adminService as defaultAdminService } from '@/services/admin-client'
import type { AdminOverviewPeriod } from '../domain/admin-schema'
import { useAdminOverviewQuery, type AdminOverviewReader } from '../hooks/use-admin-overview'
import { DataUnavailable } from './data-unavailable'
import { EmptyPlatform } from './empty-platform'
import { OverviewLoading } from './overview-loading'
import { OverviewMetrics } from './overview-metrics'
import { OverviewPeriodSelector } from './overview-period-selector'
import { RecentTransactions } from './recent-transactions'
import { RevenueChart } from './revenue-chart'
import { NeedsAttention } from './needs-attention'

export function AdminOverviewPage({
  adminService = defaultAdminService,
}: {
  adminService?: AdminOverviewReader
}) {
  const user = useSessionStore((state) => state.user)
  const [period, setPeriod] = useState<AdminOverviewPeriod>('this-month')
  const query = useAdminOverviewQuery(user?.id ?? null, period, adminService)

  // A response is only used when it belongs to the current identity and the
  // current selection; older period responses cannot overwrite a newer choice.
  const snapshot =
    query.data && query.data.accountId === user?.id && query.data.period === period
      ? query.data
      : null

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h1 className="text-[22px] leading-[30px] font-medium text-foreground">Overview</h1>
        <OverviewPeriodSelector period={period} onPeriodChange={setPeriod} />
      </div>

      {query.isPending ? (
        <OverviewLoading />
      ) : query.isError ? (
        <DataUnavailable
          isRetrying={query.isFetching}
          onRetry={() => {
            void query.refetch()
          }}
        />
      ) : snapshot?.platformEmpty ? (
        <EmptyPlatform />
      ) : snapshot ? (
        <>
          <OverviewMetrics snapshot={snapshot} />

          <div className="grid gap-5 lg:grid-cols-[minmax(0,664fr)_minmax(0,460fr)]">
            <RevenueChart buckets={snapshot.revenueSeries} />
            <NeedsAttention attention={snapshot.attention} />
          </div>

          <RecentTransactions transactions={snapshot.recentTransactions} />
        </>
      ) : (
        <OverviewLoading />
      )}
    </div>
  )
}
