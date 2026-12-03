import { Check } from 'lucide-react'
import { useState } from 'react'
import { PublicContainer } from '@/components/layout/public/public-container'
import {
  DEFAULT_EXTRA_USAGE_PACKAGE_ID,
  EXTRA_USAGE_PACKAGES,
} from '@/features/billing/domain/billing-catalog'
import { PlanIcon } from '@/features/pricing/components/plan-icon'
import { cn } from '@/lib/cn'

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
          stroke="#0b0b0f"
          strokeWidth="1.75"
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
 * Illustrative starting point of the balance preview: the monthly allowance is
 * already spent, so the preview only shows what the selected pack adds.
 */
const MONTHLY_CREDITS_LEFT = 0

/**
 * AI credit top-up configurator: three selectable pack sizes with an
 * illustrative balance preview. Selection is local UI state and the preview
 * never touches an account balance, a price, or a purchase.
 */
export function ExtraUsageSection() {
  const [selectedPackageId, setSelectedPackageId] = useState(DEFAULT_EXTRA_USAGE_PACKAGE_ID)
  const selectedPackage =
    EXTRA_USAGE_PACKAGES.find((item) => item.id === selectedPackageId) ?? EXTRA_USAGE_PACKAGES[0]!
  const extraCredits = selectedPackage.quantity
  const availableCredits = MONTHLY_CREDITS_LEFT + extraCredits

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

        <div
          data-testid="extra-credit-configurator"
          className="mx-auto mt-10 max-w-[880px] rounded-[12px] border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[13px] font-medium text-foreground">Extra credit packs</h3>
            <span className="text-[10px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
              Preview
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Extra credit pack"
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {EXTRA_USAGE_PACKAGES.map((extraPackage) => {
              const isSelected = extraPackage.id === selectedPackageId

              return (
                <label
                  key={extraPackage.id}
                  data-testid={`credit-pack-${extraPackage.quantity}`}
                  className={cn(
                    'flex cursor-pointer flex-col gap-3 rounded-[10px] border bg-surface px-4 py-4 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                    isSelected ? 'border-accent' : 'border-border hover:border-border-strong',
                  )}
                >
                  <input
                    type="radio"
                    name="credit-pack"
                    value={extraPackage.id}
                    checked={isSelected}
                    onChange={() => setSelectedPackageId(extraPackage.id)}
                    className="sr-only"
                  />

                  <span className="flex items-start justify-between gap-3">
                    <CreditPackIcon modules={CREDIT_PACK_MODULES[extraPackage.quantity] ?? 2} />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center rounded-full border',
                        isSelected
                          ? 'border-accent bg-accent text-accent-foreground'
                          : 'border-border-strong',
                      )}
                    >
                      {isSelected ? <Check className="size-3" strokeWidth={3} /> : null}
                    </span>
                  </span>

                  <span className="block">
                    <span className="block font-mono text-[24px] font-medium leading-none text-foreground tabular-nums">
                      {extraPackage.quantity}
                    </span>
                    <span className="mt-1 block text-[12px] leading-[1.4] text-foreground-secondary">
                      AI credits
                    </span>
                  </span>
                </label>
              )
            })}
          </div>

          <div className="mt-6 border-t border-border-subtle pt-6">
            <p className="text-[13px] font-medium text-foreground">Example balance after top-up</p>

            <div className="mt-4 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-end gap-x-3 gap-y-2">
              <p className="text-[12px] leading-tight text-foreground-secondary">Monthly credits</p>
              <span aria-hidden="true" />
              <p className="text-[12px] leading-tight text-foreground-secondary">Extra credits</p>
              <span aria-hidden="true" />
              <p className="text-[12px] leading-tight text-foreground-secondary">Available</p>

              <p
                data-testid="credit-preview-monthly"
                className="text-[24px] font-medium leading-none text-foreground tabular-nums"
              >
                {MONTHLY_CREDITS_LEFT}
              </p>
              <span aria-hidden="true" className="pb-0.5 text-[16px] text-foreground-muted">
                +
              </span>
              <p
                data-testid="credit-preview-extra"
                className="text-[24px] font-medium leading-none text-foreground tabular-nums"
              >
                {extraCredits}
              </p>
              <span aria-hidden="true" className="pb-0.5 text-[16px] text-foreground-muted">
                =
              </span>
              <p
                data-testid="credit-preview-available"
                className="text-[24px] font-medium leading-none text-foreground tabular-nums"
              >
                {availableCredits}
              </p>
            </div>

            <p className="mt-5 text-[13px] leading-[1.5] text-foreground-secondary">
              Monthly credits are used first. Extra credits are used after they run out.
            </p>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
