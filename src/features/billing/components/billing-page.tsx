import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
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
      <h1 className="text-[22px] font-semibold leading-[29px] tracking-[-0.02em] text-foreground md:text-[26px] md:leading-[34px] lg:text-[28px] lg:leading-9">
        Plan &amp; billing
      </h1>
      <p className="text-[13px] leading-[19px] text-foreground-secondary md:text-[14px] md:leading-[21px]">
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
    <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4 md:gap-[22px]">
      <BillingPageHeader returnTo={returnTo} />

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
        <>
          <CurrentPlanCard
            billing={billing}
            billingService={billingService}
            onRetryUsage={() => {
              void query.refetch()
            }}
          />

          {billing.paymentMethod &&
          (billing.subscription.status === 'active' || billing.subscription.status === 'ending') ? (
            <PaymentMethodSummary method={billing.paymentMethod} billingService={billingService} />
          ) : null}

          <BillingHistorySummary billing={billing} billingService={billingService} />
        </>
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
