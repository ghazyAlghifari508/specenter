import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SettingsResponsiveNavigation } from '@/components/layout/settings/settings-navigation'
import { getDemoMonthlyAllowance, formatMoney } from '@/features/billing/domain/billing-catalog'
import { buildCheckoutQuote } from '@/features/billing/domain/checkout-quote'
import { readCheckoutIntent, type CheckoutIntent } from '@/features/billing/domain/checkout-intent'
import type { CheckoutQuote } from '@/features/billing/domain/billing-schema'
import {
  useBillingQuery,
  useCreateCheckoutPaymentMutation,
} from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { mockBillingService } from '@/services/mock/billing'
import { useMockSessionStore } from '@/stores/mock-session'
import { BillingTopbar } from './billing-topbar'

function purposeActionLabel(intent: CheckoutIntent): string {
  if (intent.purpose === 'subscribe') return 'Subscribe'
  if (intent.purpose === 'upgrade') return 'Confirm upgrade'
  if (intent.purpose === 'renew') return 'Renew subscription'
  return 'Complete purchase'
}

function OrderSummaryRows({ intent, quote }: { intent: CheckoutIntent; quote: CheckoutQuote }) {
  return (
    <dl className="flex flex-col gap-3 text-[13px] leading-[18px]">
      {intent.purpose === 'extra-usage' ? (
        <>
          <div className="flex items-start justify-between gap-3">
            <dt className="text-foreground-secondary">Extra usage package</dt>
            <dd className="text-right font-medium text-foreground">
              {quote.extraUsageQuantity} AI usage
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="text-foreground-secondary">Purchase type</dt>
            <dd className="font-medium text-foreground">One-time purchase</dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="text-foreground-secondary">Subtotal</dt>
            <dd className="font-medium text-foreground">{formatMoney(quote.subtotal)}</dd>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <dt className="text-foreground-secondary">Selected plan</dt>
            <dd className="text-right font-medium text-foreground">
              {quote.targetPlanId === 'max' ? 'Max' : 'Pro'} plan (
              {quote.billingInterval === 'yearly' ? 'Yearly' : 'Monthly'})
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="text-foreground-secondary">Billing period</dt>
            <dd className="font-medium text-foreground">
              {quote.billingInterval === 'yearly' ? 'Yearly subscription' : 'Monthly subscription'}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="text-foreground-secondary">Monthly AI usage</dt>
            <dd className="text-right font-medium text-foreground">
              {getDemoMonthlyAllowance(quote.targetPlanId ?? 'pro')} AI usage / mo
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="text-foreground-secondary">
              {quote.billingInterval === 'yearly' ? 'Yearly total' : 'Monthly price'}
            </dt>
            <dd className="font-medium text-foreground">{formatMoney(quote.subtotal)}</dd>
          </div>
        </>
      )}
      <div className="flex items-start justify-between gap-3">
        <dt className="text-foreground-secondary">Applicable tax</dt>
        <dd className="font-medium text-foreground">{formatMoney(quote.tax)}</dd>
      </div>
    </dl>
  )
}

function CheckoutContent({
  intent,
  quote,
  billingService,
}: {
  intent: CheckoutIntent
  quote: CheckoutQuote
  billingService: BillingService
}) {
  const user = useMockSessionStore((state) => state.user)
  const navigate = useNavigate()
  const createPayment = useCreateCheckoutPaymentMutation(user?.id ?? 'anonymous', billingService)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleSubmit() {
    setErrorMessage(null)
    try {
      const result = await createPayment.mutateAsync(intent)
      void navigate({
        to: '/settings/billing/payments/$paymentId',
        params: { paymentId: result.payment.id },
      })
    } catch {
      setErrorMessage("Couldn't start the simulated payment. No charge was made.")
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,520px)_372px] lg:gap-7">
      <section
        aria-labelledby="payment-details-heading"
        className="flex flex-col gap-4 rounded-[12px] border border-border bg-surface p-5 md:p-6"
      >
        <h2
          id="payment-details-heading"
          className="text-[17px] font-semibold leading-[22px] text-foreground"
        >
          Payment details
        </h2>

        <div className="flex items-center justify-between gap-3 rounded-[9px] border border-accent bg-accent/[0.06] px-3.5 py-3">
          <div className="flex flex-col gap-0.5">
            <p className="text-[13px] font-medium text-foreground">Hosted checkout</p>
            <p className="text-[12px] leading-[18px] text-foreground-secondary">
              Simulated payment provider session
            </p>
          </div>
          <span className="rounded-[5px] bg-accent px-2 py-1 text-[11px] font-semibold text-accent-foreground">
            Selected
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <p className="text-[12px] font-medium text-foreground-muted">Billing account</p>
          <p className="text-[14px] font-medium text-foreground">{user?.displayName ?? '—'}</p>
          <p className="text-[12px] leading-[18px] text-foreground-secondary">
            {user?.email ?? '—'}
          </p>
        </div>

        <p className="rounded-[8px] border border-border bg-surface-subtle px-3.5 py-3 text-[12px] leading-[18px] text-foreground-secondary">
          This is a prototype checkout. No real payment will be taken, no card details are
          collected, and no payment-provider account is created.
        </p>
      </section>

      <section
        aria-labelledby="order-summary-heading"
        className="flex h-fit flex-col gap-4 rounded-[12px] border border-border bg-surface p-5 md:p-6"
      >
        <h2
          id="order-summary-heading"
          className="text-[17px] font-semibold leading-[22px] text-foreground"
        >
          Order summary
        </h2>

        <OrderSummaryRows intent={intent} quote={quote} />

        <Separator className="bg-border-subtle" />

        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[14px] font-medium text-foreground">Total due</p>
          <p className="text-[18px] font-semibold text-foreground">
            {formatMoney(quote.total)}
            {intent.purpose === 'extra-usage' ? (
              <span className="ml-1 text-[12px] font-normal text-foreground-muted">(One-time)</span>
            ) : null}
          </p>
        </div>

        {errorMessage ? (
          <p role="alert" className="text-[12px] leading-[18px] text-danger-text">
            {errorMessage}
          </p>
        ) : null}

        <Button
          className="w-full"
          disabled={createPayment.isPending}
          aria-busy={createPayment.isPending || undefined}
          onClick={() => {
            void handleSubmit()
          }}
        >
          {createPayment.isPending ? 'Starting simulated payment...' : purposeActionLabel(intent)}
        </Button>
        <p className="text-[11px] leading-4 text-foreground-muted">
          Simulated checkout using approved plan prices. No real charge is made.
        </p>
      </section>
    </div>
  )
}

export function CheckoutPage({
  billingService = mockBillingService,
}: {
  billingService?: BillingService
}) {
  const user = useMockSessionStore((state) => state.user)
  const navigate = useNavigate()
  const query = useBillingQuery(user?.id, billingService)
  const intent = user ? readCheckoutIntent(user.id) : null
  const quoteResult =
    intent && query.data ? buildCheckoutQuote({ intent, billing: query.data }) : null

  const backTo = intent?.purpose === 'extra-usage' ? '/settings/billing' : '/settings/billing/plans'
  const backLabel = intent?.purpose === 'extra-usage' ? 'Back to billing' : 'Back to plans'

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <BillingTopbar backTo={backTo} backLabel={backLabel} />
      <SettingsResponsiveNavigation />
      <main className="mx-auto flex w-full max-w-[920px] flex-col gap-6 px-4 py-6 md:px-6 md:py-8 lg:px-0 lg:py-10">
        <header className="flex flex-col gap-1.5">
          <h1 className="text-[22px] font-semibold leading-[29px] tracking-[-0.02em] text-foreground md:text-[26px] md:leading-[34px]">
            Checkout
          </h1>
          <p className="text-[13px] leading-[19px] text-foreground-secondary md:text-[14px] md:leading-[21px]">
            Review the simulated payment details before continuing.
          </p>
        </header>

        {query.isPending ? (
          <div className="rounded-[12px] border border-border bg-surface p-6">
            <p role="status" className="text-[13px] text-foreground-secondary">
              Loading checkout…
            </p>
          </div>
        ) : query.isError ? (
          <div role="alert" className="rounded-[12px] border border-border bg-surface p-6">
            <h2 className="text-[17px] font-semibold text-foreground">
              Couldn&apos;t load checkout.
            </h2>
            <p className="mt-1 text-[13px] text-foreground-secondary">
              Return to billing and try again.
            </p>
          </div>
        ) : !intent ? (
          <div className="rounded-[12px] border border-border bg-surface p-6">
            <h2 className="text-[17px] font-semibold text-foreground">No checkout in progress.</h2>
            <p className="mt-1 text-[13px] text-foreground-secondary">
              Start a plan change or extra usage selection from Plan &amp; billing.
            </p>
          </div>
        ) : !quoteResult || !quoteResult.ok ? (
          <div role="alert" className="rounded-[12px] border border-border bg-surface p-6">
            <h2 className="text-[17px] font-semibold text-foreground">
              Checkout is unavailable for this selection.
            </h2>
            <p className="mt-1 text-[13px] leading-[18px] text-foreground-secondary">
              This checkout selection is no longer valid. No amount was charged and no payment was
              created.
            </p>
            <div className="mt-4">
              <Button
                variant="secondary"
                onClick={() => {
                  void navigate({ to: backTo })
                }}
              >
                {backLabel}
              </Button>
            </div>
          </div>
        ) : (
          <CheckoutContent
            intent={intent}
            quote={quoteResult.quote}
            billingService={billingService}
          />
        )}
      </main>
    </div>
  )
}
