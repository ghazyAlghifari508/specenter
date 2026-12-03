import { Check } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { EXTRA_USAGE_PACKAGES } from '@/features/billing/domain/billing-catalog'
import { PlanIcon } from '@/features/pricing/components/plan-icon'

const BENEFITS = [
  'One-time credit purchases',
  'No automatic top-ups',
  'Keep your existing subscription',
] as const

/** Approved illustration geometry: 36×21 modules, stacked +5/−5 from x5,y21. */
const CREDIT_MODULE = {
  width: 36,
  height: 21,
  radius: 3,
  startX: 5,
  startY: 21,
  offset: 5,
} as const

/** Module counts referenced by the proposed +50 / +100 / +250 pack sizes. */
const CREDIT_PACK_MODULES: Record<number, number> = {
  50: 2,
  100: 3,
  250: 4,
}

function CreditPackIcon({ modules }: { modules: number }) {
  const topIndex = modules - 1
  const topX = CREDIT_MODULE.startX + topIndex * CREDIT_MODULE.offset
  const topY = CREDIT_MODULE.startY - topIndex * CREDIT_MODULE.offset

  return (
    <svg
      viewBox="0 0 64 44"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className="h-11 w-16 shrink-0 text-foreground-muted"
    >
      {Array.from({ length: modules }, (_, index) => (
        <rect
          key={index}
          x={CREDIT_MODULE.startX + index * CREDIT_MODULE.offset}
          y={CREDIT_MODULE.startY - index * CREDIT_MODULE.offset}
          width={CREDIT_MODULE.width}
          height={CREDIT_MODULE.height}
          rx={CREDIT_MODULE.radius}
          fill={index === topIndex ? 'var(--accent)' : 'currentColor'}
        />
      ))}
      <path
        d={`M${topX + 8} ${topY + 8}H${topX + 28}M${topX + 8} ${topY + 14}H${topX + 22}`}
        stroke="var(--accent-foreground)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

/**
 * AI credit top-up: product-oriented explanation of one-time extra credits,
 * eligibility, and consumption order. The balance panel is a static example and
 * the pack sizes carry no prices or purchase actions.
 */
export function ExtraUsageSection() {
  return (
    <section
      aria-labelledby="extra-usage-heading"
      className="border-t border-border-subtle bg-surface-subtle py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start lg:gap-12">
          <div className="max-w-[560px]">
            <h2
              id="extra-usage-heading"
              className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px] lg:text-[34px]"
            >
              Extra AI credits, whenever you need them.
            </h2>
            <p className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary md:text-[16px]">
              Keep your current plan and add more credits when your projects need them.
            </p>

            <ul className="mt-6 space-y-2.5">
              {BENEFITS.map((benefit) => (
                <li
                  key={benefit}
                  className="flex items-start gap-2.5 text-[14px] leading-[1.5] text-foreground"
                >
                  <Check
                    className="mt-0.5 size-3.5 shrink-0 text-foreground-secondary"
                    aria-hidden="true"
                  />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5">
                <PlanIcon planId="pro" />
                <PlanIcon planId="max" />
              </span>
              <p className="text-[13px] text-foreground-secondary">Available on Pro and Max.</p>
            </div>
          </div>

          {/* Static product-style credit balance example */}
          <div
            data-testid="extra-credit-balance"
            className="rounded-[12px] border border-border bg-surface p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[13px] font-medium text-foreground">AI credit balance</h3>
              <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
                Example
              </span>
            </div>

            <div className="mt-5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] text-foreground">Monthly credits</p>
                <p className="text-[12px] text-foreground-muted">Used up</p>
              </div>
              <div
                aria-hidden="true"
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-border"
              />
              <p className="mt-2 text-[12px] leading-[1.45] text-foreground-secondary">
                Renews with your monthly allowance.
              </p>
            </div>

            <div className="mt-5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[13px] text-foreground">Extra credits</p>
                <p className="text-[13px] font-medium tabular-nums text-foreground">100</p>
              </div>
              <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-border">
                <div className="h-full w-full rounded-full bg-accent" />
              </div>
              <p className="mt-2 text-[12px] leading-[1.45] text-foreground-secondary">
                Used after your monthly credits run out.
              </p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4">
              <p className="text-[13px] text-foreground">Available credits</p>
              <p className="text-[15px] font-medium tabular-nums text-foreground">100</p>
            </div>
          </div>
        </div>

        <div className="mt-10">
          <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-foreground-muted">
            Extra credit packs
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {EXTRA_USAGE_PACKAGES.map((extraPackage) => (
              <div
                key={extraPackage.id}
                className="flex flex-col gap-3 rounded-[10px] border border-border bg-surface px-4 py-4"
              >
                <CreditPackIcon modules={CREDIT_PACK_MODULES[extraPackage.quantity] ?? 2} />
                <div>
                  <p className="font-mono text-[18px] font-medium tabular-nums text-foreground">
                    +{extraPackage.quantity}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-[1.45] text-foreground-secondary">
                    AI credits
                  </p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-4 text-[12px] leading-[1.5] text-foreground-muted">
            One-time purchases. No recurring charges.
          </p>
        </div>
      </PublicContainer>
    </section>
  )
}
