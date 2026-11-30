import { ADMIN_OVERVIEW_PERIOD_LABELS, type AdminOverviewSnapshot } from '../domain/admin-schema'
import { formatAdminCount, formatAdminMoney } from './admin-format'

/**
 * The four approved metric cards. Total users and active paid subscribers are
 * all-time/current metrics and do not change with the reporting period.
 */
export function OverviewMetrics({ snapshot }: { snapshot: AdminOverviewSnapshot }) {
  const periodLabel = ADMIN_OVERVIEW_PERIOD_LABELS[snapshot.period].toLowerCase()
  const metrics = [
    {
      id: 'total-users',
      label: 'Total users',
      mobileLabel: 'Total users',
      value: formatAdminCount(snapshot.totalUsers),
      hint: 'All time',
    },
    {
      id: 'active-paid',
      label: 'Active paid subscribers',
      mobileLabel: 'Active paid subscribers',
      value: formatAdminCount(snapshot.activePaidSubscribers),
      hint: 'Currently active',
    },
    {
      id: 'revenue',
      label: 'Revenue',
      mobileLabel: `Revenue (${ADMIN_OVERVIEW_PERIOD_LABELS[snapshot.period]})`,
      value: snapshot.revenue ? formatAdminMoney(snapshot.revenue) : '—',
      hint: 'Selected period',
    },
    {
      id: 'new-users',
      label: 'New users',
      mobileLabel: `New users (${ADMIN_OVERVIEW_PERIOD_LABELS[snapshot.period]})`,
      value: formatAdminCount(snapshot.newUsers),
      hint: 'Selected period',
    },
  ]

  return (
    <section
      aria-label={`Platform metrics for ${periodLabel}`}
      className="grid grid-cols-1 overflow-hidden rounded-[12px] border border-border bg-surface md:grid-cols-4"
    >
      {metrics.map((metric, index) => (
        <div
          key={metric.id}
          className={`flex items-center justify-between gap-3 px-5 py-[18px] md:block ${
            index > 0 ? 'border-t border-border md:border-t-0 md:border-l' : ''
          }`}
        >
          <p className="text-[12px] leading-[16px] text-foreground-secondary md:hidden">
            {metric.mobileLabel}
          </p>
          <p className="hidden text-[12px] leading-[16px] text-foreground-secondary md:block">
            {metric.label}
          </p>
          <p className="text-[15px] leading-[20px] font-medium text-foreground md:mt-1 md:text-[24px] md:leading-[30px]">
            {metric.value}
          </p>
          <p className="hidden text-[11px] leading-[16px] text-foreground-muted md:block">
            {metric.hint}
          </p>
        </div>
      ))}
    </section>
  )
}
