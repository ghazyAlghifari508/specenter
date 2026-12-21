import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { AccountBillingRecord } from '@/features/billing/domain/billing-schema'
import { formatBillingDate } from '@/features/billing/domain/subscription-policy'
import { resolveUsageLimitRecovery } from '@/features/billing/domain/usage-policy'

export function UsageLimitDialog({
  billing,
  onClose,
  onAddUsage,
  onViewPlans,
  onRenew,
  onRetryUsage,
}: {
  billing: AccountBillingRecord
  onClose: () => void
  onAddUsage?: () => void
  onViewPlans?: () => void
  onRenew?: () => void
  onRetryUsage?: () => void
}) {
  const recovery = resolveUsageLimitRecovery(billing)
  const resetDate = formatBillingDate(billing.usage.monthlyResetAt)

  const description =
    recovery.kind === 'paid'
      ? `Add extra usage or wait until your monthly allowance resets${resetDate ? ` on ${resetDate}` : ''}. Your existing artifacts remain readable and exportable.`
      : recovery.kind === 'free'
        ? 'Upgrade your plan to continue with AI generation and revisions. Your existing artifacts remain readable and exportable.'
        : recovery.kind === 'expired'
          ? 'Renew your plan to restore AI usage. Your existing artifacts remain readable and exportable.'
          : recovery.kind === 'unconfigured'
            ? 'Commercial AI usage is not configured for this account yet. Your existing artifacts remain readable and exportable.'
            : "Couldn't load usage. Try again to check whether AI generation and revisions are available."

  const primaryAction =
    recovery.kind === 'paid'
      ? { label: 'Add usage', onClick: onAddUsage }
      : recovery.kind === 'free'
        ? { label: 'View plans', onClick: onViewPlans }
        : recovery.kind === 'expired'
          ? { label: 'Renew plan', onClick: onRenew }
          : { label: 'Try again', onClick: onRetryUsage }

  return (
    <Dialog defaultOpen onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="!w-[440px] max-w-[calc(100vw-2rem)] !gap-3.5 p-5 md:p-6">
        <DialogHeader>
          <DialogTitle className="!text-[17px] !leading-[22px] !font-semibold">
            {recovery.kind === 'unavailable'
              ? "Couldn't load usage"
              : "You've reached your usage limit"}
          </DialogTitle>
        </DialogHeader>

        <DialogDescription>{description}</DialogDescription>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="secondary" size="sm" className="!h-[35px]" onClick={onClose}>
            Return to workspace
          </Button>
          <Button size="sm" className="!h-[33px] px-3.5" onClick={primaryAction.onClick}>
            {primaryAction.label}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
