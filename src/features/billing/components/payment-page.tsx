import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { Button, getButtonClassName } from '@/components/ui/button'
import { formatMoney } from '@/features/billing/domain/billing-catalog'
import { readCheckoutIntent, refreshCheckoutIntent, writeCheckoutIntent } from '@/features/billing/domain/checkout-intent'
import { findInvoice, findPayment, findQuote } from '@/features/billing/domain/payment-selectors'
import { formatBillingDate } from '@/features/billing/domain/subscription-policy'
import {
  useBillingQuery,
  useCheckPaymentStatusMutation,
  useCreateCheckoutPaymentMutation,
  useFulfillPaymentMutation,
} from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'
import { useSessionStore } from '@/stores/session'
import { BillingTopbar } from './billing-topbar'

function StatusCard({
  title,
  children,
  actions,
  titleRef,
}: {
  title: string
  children: ReactNode
  actions: ReactNode
  titleRef?: Ref<HTMLHeadingElement>
}) {
  return (
    <section className="mx-auto flex w-full max-w-[460px] flex-col gap-4 rounded-[12px] border border-border bg-surface p-6">
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="text-[20px] font-semibold leading-[26px] text-foreground focus:outline-none"
      >
        {title}
      </h1>
      <div className="flex flex-col gap-2 text-[13px] leading-[19px] text-foreground-secondary">
        {children}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">{actions}</div>
    </section>
  )
}

function PaymentPageContent({
  accountId,
  paymentId,
  billingService,
}: {
  accountId: string
  paymentId: string
  billingService: BillingService
}) {
  const navigate = useNavigate()
  const query = useBillingQuery(accountId, billingService)
  const checkMutation = useCheckPaymentStatusMutation(accountId, billingService)
  const fulfillMutation = useFulfillPaymentMutation(accountId, billingService)
  const createPayment = useCreateCheckoutPaymentMutation(accountId, billingService)
  const [pageError, setPageError] = useState<string | null>(null)
  const [activationError, setActivationError] = useState<string | null>(null)

  const billing = query.data
  const payment = billing ? findPayment(billing, paymentId) : null
  const quote = billing && payment ? findQuote(billing, payment.quoteId) : null
  const invoice = billing && payment?.invoiceId ? findInvoice(billing, payment.invoiceId) : null
  const isChecking = checkMutation.isPending || fulfillMutation.isPending
  const headingRef = useRef<HTMLHeadingElement>(null)
  const stateKey = payment ? `${payment.status}:${payment.fulfillmentStatus}` : 'unavailable'
  const previousStateKey = useRef(stateKey)

  useEffect(() => {
    if (previousStateKey.current !== stateKey) {
      previousStateKey.current = stateKey
      headingRef.current?.focus()
    }
  }, [stateKey])

  async function handleCheck() {
    if (!payment) return
    setPageError(null)
    setActivationError(null)
    const activationFailure =
      'Payment was confirmed, but activation could not be completed. Your payment record is preserved.'

    if (payment.status === 'confirmed') {
      try {
        await fulfillMutation.mutateAsync(payment.id)
      } catch {
        setActivationError(activationFailure)
      }
      return
    }

    let updated
    try {
      updated = await checkMutation.mutateAsync(payment.id)
    } catch {
      setPageError('Couldn\u2019t check payment status. The last known payment state was kept.')
      return
    }
    const next = findPayment(updated, payment.id)
    if (next?.status === 'confirmed') {
      try {
        await fulfillMutation.mutateAsync(payment.id)
      } catch {
        setActivationError(activationFailure)
      }
    }
  }

  async function handleRetry() {
    setPageError(null)
    const storedIntent = readCheckoutIntent(accountId)
    if (!storedIntent || !payment || storedIntent.id !== payment.intentId) {
      setPageError('The original checkout selection is no longer available. Return to billing.')
      return
    }
    // A deliberate retry after a terminal outcome gets a fresh idempotency
    // identity; the previous order stays as immutable history.
    const intent = refreshCheckoutIntent(storedIntent)
    writeCheckoutIntent(intent)
    try {
      const result = await createPayment.mutateAsync(intent)
      void navigate({
        to: '/settings/billing/payments/$paymentId',
        params: { paymentId: result.payment.id },
      })
    } catch {
      setPageError("Couldn't start a new payment. No charge was made.")
    }
  }

  if (query.isPending) {
    return (
      <StatusCard title="Loading payment" actions={null} titleRef={headingRef}>
        <p role="status">Resolving the simulated payment attempt…</p>
      </StatusCard>
    )
  }

  if (!billing || !payment || !quote) {
    return (
      <StatusCard
        title="Payment not found"
        titleRef={headingRef}
        actions={
          <Link to="/settings/billing" className={getButtonClassName({ variant: 'secondary' })}>
            Back to billing
          </Link>
        }
      >
        <p>This payment attempt is unavailable for the current account.</p>
      </StatusCard>
    )
  }

  const backBilling = (
    <Link to="/settings/billing" className={getButtonClassName({ variant: 'secondary' })}>
      Back to billing
    </Link>
  )

  if (payment.status === 'failed' || payment.status === 'expired') {
    const isExpired = payment.status === 'expired'
    return (
      <StatusCard
        title={isExpired ? 'Payment expired' : 'Payment unsuccessful'}
        titleRef={headingRef}
        actions={
          <>
            {backBilling}
            <Button
              disabled={createPayment.isPending}
              onClick={() => {
                void handleRetry()
              }}
            >
              {createPayment.isPending ? 'Starting...' : 'Try again'}
            </Button>
          </>
        }
      >
        <p>
          {isExpired
            ? 'This payment session expired before confirmation. Start a new payment request.'
            : quote.purpose === 'extra-usage'
              ? 'Your payment couldn\u2019t be completed. Your selected extra usage package has been preserved.'
              : 'Your payment couldn\u2019t be completed. Your selected plan has been preserved.'}
        </p>
        {pageError ? <p className="text-danger-text">{pageError}</p> : null}
      </StatusCard>
    )
  }

  if (payment.status === 'pending') {
    return (
      <StatusCard
        title="Payment pending"
        titleRef={headingRef}
        actions={
          <>
            {backBilling}
            <Button disabled={isChecking} onClick={() => void handleCheck()}>
              {isChecking ? 'Checking...' : 'Check payment status'}
            </Button>
          </>
        }
      >
        <p>
          We&apos;re waiting for payment confirmation from the payment provider.
          {payment.purpose === 'extra-usage'
            ? ' Your extra usage will be added once confirmed.'
            : ' Your subscription will activate once confirmed.'}
        </p>
        {pageError ? <p className="text-danger-text">{pageError}</p> : null}
      </StatusCard>
    )
  }

  if (payment.fulfillmentStatus === 'requires-review') {
    return (
      <StatusCard title="Payment received" actions={backBilling}>
        <p>
          Your payment was confirmed, but activation requires review because the subscription
          changed in the meantime. The payment record and quote were preserved; no additional
          entitlement was granted.
        </p>
      </StatusCard>
    )
  }

  if (payment.fulfillmentStatus !== 'applied') {
    const isExtra = quote.purpose === 'extra-usage'
    return (
      <StatusCard
        title={isExtra ? 'Adding your extra usage' : 'Activating your subscription'}
        titleRef={headingRef}
        actions={
          <>
            {backBilling}
            <Button disabled={isChecking} onClick={() => void handleCheck()}>
              {isChecking ? 'Checking...' : 'Check status'}
            </Button>
          </>
        }
      >
        <p>
          {isExtra
            ? 'Your payment was confirmed. Your extra usage is being added.'
            : 'Payment was received. Your subscription is being activated.'}
        </p>
        {activationError ? <p className="text-danger-text">{activationError}</p> : null}
        {pageError ? <p className="text-danger-text">{pageError}</p> : null}
      </StatusCard>
    )
  }

  const isExtra = quote.purpose === 'extra-usage'
  const periodStart = formatBillingDate(billing.subscription.periodStart)
  const periodEnd = formatBillingDate(billing.subscription.periodEnd)

  return (
    <StatusCard
      title={isExtra ? 'Extra usage added' : 'Your plan is active'}
      titleRef={headingRef}
      actions={
        <>
          {invoice ? (
            <Link
              to="/settings/billing/invoices/$invoiceId"
              params={{ invoiceId: invoice.id }}
              className={getButtonClassName({ variant: 'secondary' })}
            >
              View invoice
            </Link>
          ) : null}
          <Link to="/settings/billing" className={getButtonClassName({ variant: 'primary' })}>
            Back to billing
          </Link>
        </>
      }
    >
      <dl className="flex flex-col gap-2 text-[13px] leading-[18px]">
        {isExtra ? (
          <>
            <div className="flex justify-between gap-3">
              <dt className="text-foreground-secondary">Package</dt>
              <dd className="font-medium text-foreground">{quote.extraUsageQuantity} AI usage</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-foreground-secondary">Purchase type</dt>
              <dd className="font-medium text-foreground">One-time purchase</dd>
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-between gap-3">
              <dt className="text-foreground-secondary">Selected plan</dt>
              <dd className="font-medium text-foreground">
                {billing.subscription.planId === 'max' ? 'Max' : 'Pro'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-foreground-secondary">Subscription period</dt>
              <dd className="text-right font-medium text-foreground">
                {periodStart && periodEnd ? `${periodStart} – ${periodEnd}` : '—'}
              </dd>
            </div>
          </>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-foreground-secondary">Amount paid</dt>
          <dd className="font-medium text-foreground">
            {quote.total ? formatMoney(quote.total) : 'Confirmed'}
          </dd>
        </div>
      </dl>
      <p className="text-[11px] leading-4 text-foreground-muted">
        {payment.simulated
          ? 'Simulated payment. No real charge was made.'
          : 'Payment status is verified with the payment provider.'}
      </p>
    </StatusCard>
  )
}

export function PaymentPage({
  paymentId,
  billingService = serverBillingService,
}: {
  paymentId: string
  billingService?: BillingService
}) {
  const user = useSessionStore((state) => state.user)

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <BillingTopbar backTo="/app" backLabel="Back to projects" />
      <main className="flex flex-1 flex-col justify-center px-4 py-10 md:px-6">
        {user ? (
          <PaymentPageContent
            accountId={user.id}
            paymentId={paymentId}
            billingService={billingService}
          />
        ) : null}
      </main>
    </div>
  )
}
