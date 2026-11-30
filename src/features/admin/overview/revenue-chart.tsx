import type { AdminRevenueBucket } from '../domain/admin-schema'
import { formatAdminMoney } from './admin-format'

/**
 * Four representative monthly bars. Heights use a zero-based scale against the
 * largest actual bucket; a genuine zero bucket renders no bar height. Values are
 * visible text, not hover-only tooltips.
 */
export function RevenueChart({ buckets }: { buckets: readonly AdminRevenueBucket[] }) {
  const maxAmount = buckets.reduce(
    (maximum, bucket) => Math.max(maximum, bucket.amount.amountMinor),
    0,
  )

  return (
    <section
      aria-labelledby="admin-revenue-heading"
      className="flex min-h-[226px] flex-col gap-3.5 rounded-[12px] border border-border bg-surface p-5"
    >
      <h2
        id="admin-revenue-heading"
        className="text-[15px] leading-[20px] font-medium text-foreground"
      >
        Revenue
      </h2>

      {buckets.length === 0 ? (
        <p className="text-[13px] leading-[18px] text-foreground-secondary">
          Revenue data unavailable.
        </p>
      ) : (
        <ul
          aria-label="Monthly revenue"
          className="flex flex-1 items-end justify-between gap-4 px-1"
        >
          {buckets.map((bucket) => {
            const heightPercent =
              maxAmount === 0 ? 0 : Math.round((bucket.amount.amountMinor / maxAmount) * 100)

            return (
              <li
                key={bucket.monthKey}
                className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
              >
                <span className="text-[11px] leading-[14px] text-foreground-muted">
                  {formatAdminMoney(bucket.amount)}
                </span>
                <span className="flex h-[132px] w-full max-w-[44px] items-end" aria-hidden="true">
                  <span
                    className="w-full rounded-[2px] bg-accent"
                    style={{ height: `${heightPercent}%` }}
                  />
                </span>
                <span className="text-[12px] leading-[16px] text-foreground-secondary">
                  {bucket.label}
                </span>
                <span className="sr-only">
                  {`${bucket.label}: ${formatAdminMoney(bucket.amount)}`}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
