import { ArrowDown, Check } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { EXTRA_USAGE_PACKAGES } from '@/features/billing/domain/billing-catalog'

/**
 * Extra AI usage: what it is, when it applies, and how the purchase works.
 *
 * Package quantities come from the configured billing catalog. Final package
 * prices are not approved yet, so none are displayed here and no checkout is
 * started from the marketing page.
 */
export function ExtraUsageSection() {
  return (
    <section
      aria-labelledby="extra-usage-heading"
      className="border-t border-border-subtle bg-surface-subtle py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="mx-auto max-w-[620px] text-center">
          <h2
            id="extra-usage-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px] lg:text-[34px]"
          >
            Need more AI usage?
          </h2>
          <p className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary md:text-[16px]">
            Add extra usage when you need it, without changing your subscription.
          </p>
        </div>

        {/* Consumption order */}
        <div className="mx-auto mt-9 max-w-[720px] rounded-[12px] border border-border bg-surface p-5 sm:p-6">
          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_auto_1fr]">
            <div>
              <p className="text-[14px] font-medium text-foreground">Monthly allowance</p>
              <p className="mt-1 text-[13px] leading-[1.5] text-foreground-secondary">
                Used first, and resets each month. Unused allowance does not roll over.
              </p>
            </div>

            <div
              aria-hidden="true"
              className="flex items-center justify-center text-foreground-muted"
            >
              <ArrowDown className="size-4 sm:-rotate-90" />
            </div>

            <div>
              <p className="text-[14px] font-medium text-foreground">Purchased extra usage</p>
              <p className="mt-1 text-[13px] leading-[1.5] text-foreground-secondary">
                Used only after the monthly allowance runs out.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-2 border-t border-border-subtle pt-5 sm:grid-cols-2">
            {[
              'Available for active Pro and Max subscribers',
              'Monthly allowance is always used first',
              'One-time purchase — no extra subscription',
              'No automatic top-up and no pay-as-you-go billing',
            ].map((item) => (
              <p
                key={item}
                className="flex items-start gap-2 text-[13px] leading-[1.5] text-foreground"
              >
                <Check
                  className="mt-0.5 size-3.5 shrink-0 text-foreground-secondary"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </p>
            ))}
          </div>
        </div>

        {/* Package sizes from the configured catalog */}
        <div className="mx-auto mt-8 max-w-[720px]">
          <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            Available package sizes
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {EXTRA_USAGE_PACKAGES.map((extraPackage) => (
              <div
                key={extraPackage.id}
                className="rounded-[10px] border border-border bg-surface px-4 py-3.5"
              >
                <p className="font-mono text-[15px] font-medium tabular-nums text-foreground">
                  +{extraPackage.quantity}
                </p>
                <p className="mt-0.5 text-[12px] leading-[1.45] text-foreground-secondary">
                  AI usage · one-time purchase
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] leading-[1.5] text-foreground-muted">
            Package pricing is not published yet. Purchases are made from Plan &amp; billing once
            paid checkout opens.
          </p>
        </div>
      </PublicContainer>
    </section>
  )
}
