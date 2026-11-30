import { Link } from '@tanstack/react-router'
import { Download } from 'lucide-react'
import { Button, getButtonClassName } from '@/components/ui/button'
import { formatMoney } from '@/features/billing/domain/billing-catalog'
import {
  findInvoice,
  findPaymentByTransactionId,
  findQuote,
} from '@/features/billing/domain/payment-selectors'
import { formatBillingDate } from '@/features/billing/domain/subscription-policy'
import { downloadDemoInvoiceHtml } from '@/features/billing/export/demo-invoice-document'
import { useBillingQuery } from '@/features/billing/hooks/use-billing'
import type { BillingService } from '@/services/billing'
import { mockBillingService } from '@/services/mock/billing'
import { useMockSessionStore } from '@/stores/mock-session'
import { BillingTopbar } from './billing-topbar'

export function InvoicePage({
  invoiceId,
  billingService = mockBillingService,
}: {
  invoiceId: string
  billingService?: BillingService
}) {
  const user = useMockSessionStore((state) => state.user)
  const query = useBillingQuery(user?.id, billingService)
  const invoice = query.data ? findInvoice(query.data, invoiceId) : null
  const payment =
    query.data && invoice ? findPaymentByTransactionId(query.data, invoice.transactionId) : null
  const quote = query.data && payment ? findQuote(query.data, payment.quoteId) : null

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <BillingTopbar backLabel="Back to billing" />
      <main className="mx-auto flex w-full max-w-[740px] flex-col gap-6 px-4 py-8 md:px-6 md:py-10">
        {query.isPending ? (
          <p role="status" className="text-[13px] text-foreground-secondary">
            Loading invoice…
          </p>
        ) : !invoice ? (
          <div className="rounded-[12px] border border-border bg-surface p-6">
            <h1 className="text-[20px] font-semibold text-foreground">Invoice unavailable</h1>
            <p className="mt-1 text-[13px] leading-[18px] text-foreground-secondary">
              Invoice not available for pending or failed transactions.
            </p>
            <div className="mt-4">
              <Link to="/settings/billing" className={getButtonClassName({ variant: 'secondary' })}>
                Back to billing
              </Link>
            </div>
          </div>
        ) : (
          <>
            <header className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-[22px] font-semibold leading-[29px] text-foreground">Invoice</h1>
              <Button
                variant="secondary"
                size="sm"
                className="!h-[35px] gap-1.5 px-3.5"
                onClick={() => downloadDemoInvoiceHtml(invoice, quote)}
              >
                <Download className="size-3.5" aria-hidden="true" />
                Download invoice
              </Button>
            </header>

            <article className="w-full max-w-[680px] rounded-[12px] border border-border bg-surface p-5 md:p-6">
              <div className="flex flex-col gap-1">
                <p className="text-[12px] font-semibold tracking-[0.08em] text-danger-text uppercase">
                  Demo invoice — no real payment
                </p>
                <p className="text-[13px] text-foreground-muted">{invoice.id}</p>
              </div>

              <hr className="my-5 border-border-subtle" />

              <dl className="grid grid-cols-1 gap-4 text-[13px] leading-[18px] sm:grid-cols-[180px_1fr]">
                <dt className="text-foreground-secondary">Payment date</dt>
                <dd className="font-medium text-foreground">
                  {formatBillingDate(invoice.paymentDate) ?? invoice.paymentDate}
                </dd>
                <dt className="text-foreground-secondary">Payment status</dt>
                <dd className="font-medium text-foreground">
                  {payment?.status === 'confirmed' ? 'Paid (simulated)' : '—'}
                </dd>
                <dt className="text-foreground-secondary">Billed to</dt>
                <dd className="font-medium text-foreground">
                  {invoice.billedToName}
                  <br />
                  <span className="break-all text-foreground-secondary">
                    {invoice.billedToEmail}
                  </span>
                </dd>
                <dt className="text-foreground-secondary">Description</dt>
                <dd className="font-medium text-foreground">{invoice.description}</dd>
                <dt className="text-foreground-secondary">Total paid</dt>
                <dd className="font-medium text-foreground">
                  {invoice.amount ? formatMoney(invoice.amount) : 'Confirmed'}
                </dd>
              </dl>
            </article>

            <p className="text-[12px] leading-[18px] text-foreground-muted">
              Viewing or downloading this document does not change any payment, plan, usage, or
              transaction record.
            </p>
          </>
        )}
      </main>
    </div>
  )
}
