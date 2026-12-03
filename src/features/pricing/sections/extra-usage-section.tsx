import { ArrowRight, Check } from 'lucide-react'
import { PublicContainer } from '@/components/layout/public/public-container'
import { EXTRA_USAGE_PACKAGES } from '@/features/billing/domain/billing-catalog'
import { PlanIcon } from '@/features/pricing/components/plan-icon'

const BENEFITS = ['One-time purchases', 'No automatic top-ups', 'No recurring charges'] as const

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
 * AI credit top-up: one unified horizontal credit flow that explains
 * consumption order, eligibility, and the illustrative pack sizes. The panel is
 * a static example and the packs carry no prices or purchase actions.
 */
export function ExtraUsageSection() {
  return (
    <section
      aria-labelledby="extra-usage-heading"
      className="border-t border-border-subtle bg-surface-subtle py-14 md:py-16 lg:py-20"
    >
      <PublicContainer>
        <div className="mx-auto max-w-[560px] text-center">
          <h2
            id="extra-usage-heading"
            className="text-[28px] font-normal leading-[1.2] tracking-[-0.02em] text-foreground md:text-[32px] lg:text-[34px]"
          >
            More credits. Same plan.
          </h2>
          <p className="mt-3 text-[15px] leading-[1.6] text-foreground-secondary md:text-[16px]">
            Add extra AI credits without changing your subscription.
          </p>
          <p className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[13px] text-foreground-secondary">
            <span className="flex items-center gap-1.5">
              <PlanIcon planId="pro" />
              <PlanIcon planId="max" />
            </span>
            <span>Available on Pro and Max.</span>
          </p>
        </div>

        {/* One static horizontal flow: consumption order plus the pack sizes */}
        <div
          data-testid="extra-credit-flow"
          className="mx-auto mt-10 max-w-[880px] rounded-[12px] border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[13px] font-medium text-foreground">How extra credits work</h3>
            <span className="text-[10px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
              Example
            </span>
          </div>

          <div className="mt-5">
            <div className="flex items-baseline justify-between gap-4 text-[12px] text-foreground">
              <p>Monthly credits</p>
              <p>Extra credits</p>
            </div>

            <div
              aria-hidden="true"
              className="mt-2 flex h-9 overflow-hidden rounded-[6px] border border-border-subtle"
            >
              <div className="flex w-[55%] items-center justify-center bg-border-subtle text-[11px] text-foreground-muted">
                Used up
              </div>
              <div className="flex w-[45%] items-center justify-center border-l border-border-subtle bg-accent text-[11px] font-medium text-accent-foreground tabular-nums">
                100 available
              </div>
            </div>

            <div className="mt-3 flex items-center gap-3 text-[11px] tracking-[0.06em] text-foreground-muted uppercase">
              <span>Used first</span>
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
              <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Used next</span>
            </div>

            <p className="sr-only">
              Your monthly credit allowance is used first. Extra credits are used next, once your
              monthly allowance runs out.
            </p>
          </div>

          <div className="mt-6 border-t border-border-subtle pt-6">
            <p className="text-[12px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
              Extra credit packs
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {EXTRA_USAGE_PACKAGES.map((extraPackage) => (
                <div
                  key={extraPackage.id}
                  className="flex items-center gap-3 sm:flex-col sm:gap-2 sm:text-center"
                >
                  <CreditPackIcon modules={CREDIT_PACK_MODULES[extraPackage.quantity] ?? 2} />
                  <div>
                    <p className="font-mono text-[18px] font-medium text-foreground tabular-nums">
                      +{extraPackage.quantity}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-[1.45] text-foreground-secondary">
                      AI credits
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <ul className="mx-auto mt-6 flex max-w-[880px] flex-wrap items-center justify-center gap-x-6 gap-y-2">
          {BENEFITS.map((benefit) => (
            <li
              key={benefit}
              className="flex items-center gap-2 text-[13px] leading-[1.5] text-foreground"
            >
              <Check className="size-3.5 shrink-0 text-foreground-secondary" aria-hidden="true" />
              <span>{benefit}</span>
            </li>
          ))}
        </ul>
      </PublicContainer>
    </section>
  )
}
