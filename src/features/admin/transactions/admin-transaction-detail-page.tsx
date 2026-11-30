import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/loading'
import { useToast } from '@/components/ui/toast'
import { useMockSessionStore } from '@/stores/mock-session'
import type { FulfillmentStatus } from '@/features/billing/domain/billing-schema'
import { formatAdminMoney } from '@/features/admin/overview/admin-format'
import { adminTransactionStatusLabel } from '@/features/admin/overview/overview-selectors'
import {
  useAdminTransactionDetailQuery,
  useRetryActivationMutation,
  useVerifyPaymentStatusMutation,
  type AdminTransactionsService,
} from '@/features/admin/hooks/use-admin-transactions'
import { mockAdminService } from '@/services/mock/admin'

const ACTIVATION_LABELS: Record<FulfillmentStatus, string> = {
  'not-started': 'Not started',
  pending: 'Pending',
  applied: 'Applied',
  'requires-review': 'Requires review',
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <dt className="text-[13px] leading-[19px] text-foreground-secondary">{label}</dt>
      <dd className="text-[13px] leading-[19px] text-foreground">{value}</dd>
    </div>
  )
}

export interface AdminTransactionDetailPageProps {
  transactionId: string
  adminService?: AdminTransactionsService
}

export function AdminTransactionDetailPage({
  transactionId,
  adminService = mockAdminService,
}: AdminTransactionDetailPageProps) {
  const toast = useToast()
  const adminAccountId = useMockSessionStore((state) => state.user?.id ?? null)
  const query = useAdminTransactionDetailQuery(adminAccountId, transactionId, adminService)
  const verify = useVerifyPaymentStatusMutation(adminAccountId ?? '', adminService)
  const retry = useRetryActivationMutation(adminAccountId ?? '', adminService)
  const [error, setError] = useState<string | null>(null)

  if (query.isPending) {
    return (
      <div className="flex w-full flex-col gap-5" aria-busy="true">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (query.isError || !query.data) {
    return (
      <div className="flex w-full flex-col gap-4">
        <Link
          to="/admin/transactions"
          className="inline-flex w-fit items-center gap-1.5 text-[13px] leading-[18px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to transactions
        </Link>
        <div role="alert" className="rounded-[12px] border border-border bg-surface px-5 py-6">
          <p className="text-[14px] leading-[21px] font-medium text-foreground">
            Couldn&apos;t load this transaction.
          </p>
          <p className="mt-1 text-[13px] leading-[19px] text-foreground-secondary">
            Check your connection and retry loading the transaction.
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={() => void query.refetch()}
          >
            Try again
          </Button>
        </div>
      </div>
    )
  }

  const { transaction, mismatch } = query.data
  const pending = verify.isPending || retry.isPending

  async function handleVerify() {
    setError(null)
    try {
      await verify.mutateAsync(transaction.id)
      toast.add({ title: 'Payment status verified', timeout: 5000 })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request failed.')
    }
  }

  async function handleRetry() {
    setError(null)
    try {
      await retry.mutateAsync(transaction.id)
      toast.add({ title: 'Activation retried', timeout: 5000 })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request failed.')
    }
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <Link
        to="/admin/transactions"
        className="inline-flex w-fit items-center gap-1.5 text-[13px] leading-[18px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to transactions
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[20px] leading-[28px] font-medium text-foreground">
          {transaction.displayId} — {transaction.userDisplayName}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={() => void handleVerify()}
          >
            Verify payment status
          </Button>
          <Button size="sm" disabled={pending || !mismatch} onClick={() => void handleRetry()}>
            Retry activation
          </Button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-[13px] leading-[19px] text-danger-text">
          {error}
        </p>
      ) : null}

      {mismatch ? (
        <div className="rounded-[10px] border border-border bg-surface-subtle px-4 py-3.5">
          <p className="text-[13px] leading-[18px] font-medium text-foreground">
            Activation mismatch detected
          </p>
          <p className="mt-1 text-[12px] leading-[18px] text-foreground-secondary">
            Payment status: {adminTransactionStatusLabel(transaction.status)} — Subscription
            activation: {ACTIVATION_LABELS[transaction.fulfillmentStatus]}. Retry activation without
            charging the user again.
          </p>
        </div>
      ) : null}

      <section className="flex flex-col gap-4 rounded-[12px] border border-border bg-surface p-5">
        <dl className="flex flex-col gap-3">
          <DetailRow label="Transaction ID" value={transaction.displayId} />
          <DetailRow label="Provider reference" value={transaction.providerReference} />
          <DetailRow label="Purchased item" value={transaction.description} />
          <DetailRow
            label="Amount"
            value={`${formatAdminMoney(transaction.amount, 2)} ${transaction.amount.currency}`}
          />
          <DetailRow
            label="Payment status"
            value={adminTransactionStatusLabel(transaction.status)}
          />
          <DetailRow
            label="Subscription activation"
            value={ACTIVATION_LABELS[transaction.fulfillmentStatus]}
          />
        </dl>
      </section>

      <p className="text-[12px] leading-[16px] text-foreground-muted">
        Amount, provider reference, purchased item, and date are immutable. Reconciliation only
        updates payment and activation state.
      </p>
    </div>
  )
}
