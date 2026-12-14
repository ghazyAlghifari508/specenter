import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { Separator } from '@/components/ui/separator'
import { useMockSessionStore } from '@/stores/mock-session'
import type { BillingService } from '@/services/billing'
import { mockBillingService } from '@/services/mock/billing'
import { useBillingQuery } from '../hooks/use-billing'
import { BillingHistorySummary } from './billing-history-summary'
import { BillingLoadingSkeleton, BillingLoadError } from './billing-recovery'
import { CurrentPlanCard } from './current-plan-card'
import { PaymentMethodSummary } from './payment-method-summary'

import { PricingModal } from './pricing-modal'
function BillingPageHeader({ returnTo }: { returnTo?: string }) {
  return (
    <header className="flex flex-col gap-1.5">
      {returnTo ? (
        <a
          href={returnTo}
          className="w-fit rounded-[4px] text-[12px] font-medium text-accent-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Return to workspace
        </a>
      ) : null}
      <h1 className="text-[26px] font-semibold leading-[32px] tracking-[-0.02em] text-foreground lg:text-[28px] lg:leading-9">
        Plan &amp; billing
      </h1>
      <p className="text-[14px] leading-[21px] text-foreground-secondary">
        Manage your subscription, AI usage, and billing history.
      </p>
    </header>
  )
}

function BillingScreen({
  accountId,
  billingService,
  returnTo,
  openPricing = false,
}: {
  accountId: string
  billingService: BillingService
  returnTo?: string
  openPricing?: boolean
}) {
  const navigate = useNavigate()
  const query = useBillingQuery(accountId, billingService)
  const billing = query.data
  const [pricingOpen, setPricingOpen] = useState(openPricing)

  function handlePricingOpenChange(next: boolean) {
    setPricingOpen(next)
    if (!next && openPricing) {
      void navigate({
        to: '/settings/billing',
        search: returnTo ? { returnTo } : {},
        replace: true,
      })
    }
  }

  return (
    <div className="flex w-full flex-col gap-7">
      <BillingPageHeader returnTo={returnTo} />
      <Separator className="bg-border-subtle" />

      {query.isPending ? (
        <BillingLoadingSkeleton />
      ) : query.isError || !billing ? (
        <BillingLoadError
          onRetry={() => {
            void query.refetch()
          }}
          isRetrying={query.isFetching}
        />
      ) : (
        <div className="flex flex-col gap-7">
          <section aria-labelledby="subscription-heading" className="flex flex-col gap-4">
            <h2
              id="subscription-heading"
              className="text-[16px] font-semibold leading-[22px] text-foreground"
            >
              Subscription
            </h2>
            <CurrentPlanCard
              billing={billing}
              billingService={billingService}
              onRetryUsage={() => {
                void query.refetch()
              }}
            />
          </section>

          {billing.paymentMethod &&
          (billing.subscription.status === 'active' || billing.subscription.status === 'ending') ? (
            <PaymentMethodSummary method={billing.paymentMethod} billingService={billingService} />
          ) : null}

          <Separator className="bg-border-subtle" />

          <BillingHistorySummary billing={billing} billingService={billingService} />
        </div>
      )}
      <PricingModal
        open={pricingOpen}
        onOpenChange={handlePricingOpenChange}
        billingService={billingService}
      />
    </div>
  )
}

export function BillingPage({
  billingService = mockBillingService,
  returnTo,
  openPricing = false,
}: {
  billingService?: BillingService
  returnTo?: string
  openPricing?: boolean
}) {
  const user = useMockSessionStore((state) => state.user)

  if (!user) {
    return null
  }

  return (
    <BillingScreen
      key={user.id}
      accountId={user.id}
      billingService={billingService}
      returnTo={returnTo}
      openPricing={openPricing}
    />
  )
}
