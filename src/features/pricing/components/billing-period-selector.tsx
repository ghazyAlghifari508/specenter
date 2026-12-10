import { SegmentedControl } from '@/components/ui/segmented-control'
import { YEARLY_SAVINGS_LABEL, type BillingPeriod } from '@/features/pricing/pricing-content'
import { cn } from '@/lib/cn'

const BILLING_OPTIONS: { value: BillingPeriod; label: string }[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]

/**
 * Shared Monthly/Yearly selector from the public Pricing page, reused by the
 * pricing modal so both surfaces present identical pricing.
 */
export function BillingPeriodSelector({
  billingPeriod,
  onBillingPeriodChange,
  className,
}: {
  billingPeriod: BillingPeriod
  onBillingPeriodChange: (nextPeriod: BillingPeriod) => void
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-start gap-2 md:items-end', className)}>
      <SegmentedControl
        ariaLabel="Billing period"
        options={BILLING_OPTIONS}
        value={billingPeriod}
        onValueChange={onBillingPeriodChange}
        size="md"
      />
      {billingPeriod === 'yearly' ? (
        <p
          data-testid="billing-savings-note"
          className="text-[12px] leading-[1.45] text-foreground-secondary"
        >
          {YEARLY_SAVINGS_LABEL} with yearly billing
        </p>
      ) : null}
    </div>
  )
}
