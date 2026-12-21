import { useState } from 'react'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import type { AdminSubscriptionDetail } from '@/features/admin/domain/admin-schema'
import { ADMIN_INTERVAL_LABELS, ADMIN_PLAN_LABELS } from '@/features/admin/domain/admin-labels'
import { formatAdminDate } from '@/features/admin/overview/admin-format'
import {
  fromAdminDateInputValue,
  toAdminDateInputValue,
} from '@/features/admin/overview/admin-format'
import type { AdminSubscriptionWriter } from '@/features/admin/hooks/use-admin-subscriptions'
import {
  useChangeSubscriptionPlanMutation,
  useCorrectUsageMutation,
  useExtendSubscriptionMutation,
  useGrantSubscriptionMutation,
  useRevokeSubscriptionMutation,
} from '@/features/admin/hooks/use-admin-subscriptions'
import { adminService as defaultAdminService } from '@/services/admin-client'

const PLAN_OPTIONS = [
  { value: 'pro', label: 'Pro' },
  { value: 'max', label: 'Max' },
]

const TARGET_PLAN_OPTIONS = [
  { value: 'free', label: 'Free' },
  { value: 'pro', label: 'Pro' },
  { value: 'max', label: 'Max' },
]

const REASON_MIN_LENGTH = 3

function dateAfterDays(days: number): string {
  return toAdminDateInputValue(new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString())
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error ? caught.message : 'The request failed.'
}

export function GrantSubscriptionDialog({
  adminAccountId,
  adminService = defaultAdminService,
  onClose,
}: {
  adminAccountId: string
  adminService?: AdminSubscriptionWriter
  onClose: () => void
}) {
  const toast = useToast()
  const mutation = useGrantSubscriptionMutation(adminAccountId, adminService)
  const [userQuery, setUserQuery] = useState('')
  const [planId, setPlanId] = useState('pro')
  const [periodEnd, setPeriodEnd] = useState(dateAfterDays(30))
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pending = mutation.isPending

  async function handleSubmit() {
    if (reason.trim().length < REASON_MIN_LENGTH) {
      setError('Provide a short reason (at least 3 characters).')
      return
    }
    const periodEndIso = fromAdminDateInputValue(periodEnd)
    if (!periodEndIso) {
      setError('Choose a period end.')
      return
    }
    setError(null)
    try {
      await mutation.mutateAsync({
        userQuery: userQuery.trim(),
        planId: planId === 'max' ? 'max' : 'pro',
        periodEnd: periodEndIso,
        reason: reason.trim(),
      })
      toast.add({ title: 'Subscription granted', timeout: 5000 })
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <Dialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !pending) onClose()
      }}
    >
      <DialogContent showCloseButton={!pending} className="!w-[440px]">
        <DialogHeader>
          <DialogTitle>Grant subscription</DialogTitle>
        </DialogHeader>

        <Field label="User" description="Enter a name or the exact email address.">
          <Input
            value={userQuery}
            onChange={(event) => setUserQuery(event.target.value)}
            placeholder="Jamie Wilson"
            autoComplete="off"
          />
        </Field>

        <Field label="Plan">
          <Select
            value={planId}
            onValueChange={(next) => setPlanId(next ?? 'pro')}
            options={PLAN_OPTIONS}
            aria-label="Granted plan"
          />
        </Field>

        <Field label="Period end">
          <Input
            type="date"
            value={periodEnd}
            onChange={(event) => setPeriodEnd(event.target.value)}
          />
        </Field>

        <Field label="Reason" error={error ?? undefined}>
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            placeholder="Partner onboarding"
          />
        </Field>

        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              void handleSubmit()
            }}
            loading={pending}
          >
            Grant subscription
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ChangePlanDialog({
  detail,
  adminAccountId,
  adminService = defaultAdminService,
  onClose,
}: {
  detail: AdminSubscriptionDetail
  adminAccountId: string
  adminService?: AdminSubscriptionWriter
  onClose: () => void
}) {
  const toast = useToast()
  const mutation = useChangeSubscriptionPlanMutation(adminAccountId, adminService)
  const current = detail.subscription.subscription
  const [targetPlanId, setTargetPlanId] = useState(current.planId === 'max' ? 'pro' : 'max')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pending = mutation.isPending

  async function handleSubmit() {
    if (reason.trim().length < REASON_MIN_LENGTH) {
      setError('Provide a short reason (at least 3 characters).')
      return
    }
    setError(null)
    try {
      await mutation.mutateAsync({
        subscriptionId: detail.subscription.id,
        targetPlanId: targetPlanId as 'free' | 'pro' | 'max',
        reason: reason.trim(),
      })
      toast.add({ title: 'Plan change scheduled', timeout: 5000 })
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <Dialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !pending) onClose()
      }}
    >
      <DialogContent showCloseButton={!pending} className="!w-[440px]">
        <DialogHeader>
          <DialogTitle>Change plan</DialogTitle>
        </DialogHeader>

        <p className="text-[13px] leading-[19px] text-foreground-secondary">
          Current plan: {ADMIN_PLAN_LABELS[current.planId]}
          {current.billingInterval ? ` (${ADMIN_INTERVAL_LABELS[current.billingInterval]})` : ''}.
          The change takes effect at the start of the next billing period.
        </p>

        <Field label="Target plan">
          <Select
            value={targetPlanId}
            onValueChange={(next) => setTargetPlanId(next ?? 'pro')}
            options={TARGET_PLAN_OPTIONS}
            aria-label="Target plan"
          />
        </Field>

        <Field label="Reason" error={error ?? undefined}>
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            placeholder="Customer requested a plan change"
          />
        </Field>

        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              void handleSubmit()
            }}
            loading={pending}
          >
            Schedule change
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ExtendSubscriptionDialog({
  detail,
  adminAccountId,
  adminService = defaultAdminService,
  onClose,
}: {
  detail: AdminSubscriptionDetail
  adminAccountId: string
  adminService?: AdminSubscriptionWriter
  onClose: () => void
}) {
  const toast = useToast()
  const mutation = useExtendSubscriptionMutation(adminAccountId, adminService)
  const currentEnd = detail.subscription.subscription.periodEnd
  const [newPeriodEnd, setNewPeriodEnd] = useState(
    currentEnd
      ? toAdminDateInputValue(new Date(Date.parse(currentEnd) + 7 * 86_400_000).toISOString())
      : dateAfterDays(7),
  )
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pending = mutation.isPending

  async function handleSubmit() {
    if (reason.trim().length < REASON_MIN_LENGTH) {
      setError('Provide a short reason (at least 3 characters).')
      return
    }
    const iso = fromAdminDateInputValue(newPeriodEnd)
    if (!iso) {
      setError('Choose a new expiration.')
      return
    }
    setError(null)
    try {
      await mutation.mutateAsync({
        subscriptionId: detail.subscription.id,
        newPeriodEnd: iso,
        reason: reason.trim(),
      })
      toast.add({ title: 'Subscription extended', timeout: 5000 })
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <Dialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !pending) onClose()
      }}
    >
      <DialogContent showCloseButton={!pending} className="!w-[440px]">
        <DialogHeader>
          <DialogTitle>Extend subscription</DialogTitle>
        </DialogHeader>

        <Field label="Current expiration">
          <Input value={currentEnd ? formatAdminDate(currentEnd) : '—'} readOnly disabled />
        </Field>

        <Field label="New expiration">
          <Input
            type="date"
            value={newPeriodEnd}
            onChange={(event) => setNewPeriodEnd(event.target.value)}
          />
        </Field>

        <Field label="Reason" error={error ?? undefined}>
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            placeholder="Service disruption compensation"
          />
        </Field>

        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              void handleSubmit()
            }}
            loading={pending}
          >
            Extend subscription
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function CorrectUsageDialog({
  detail,
  adminAccountId,
  adminService = defaultAdminService,
  onClose,
}: {
  detail: AdminSubscriptionDetail
  adminAccountId: string
  adminService?: AdminSubscriptionWriter
  onClose: () => void
}) {
  const toast = useToast()
  const mutation = useCorrectUsageMutation(adminAccountId, adminService)
  const usage = detail.subscription.usage
  const currentPercent =
    usage.allowance && usage.allowance > 0
      ? Math.round((usage.consumed / usage.allowance) * 100)
      : null
  const [correctedPercent, setCorrectedPercent] = useState(
    currentPercent === null ? '' : String(currentPercent),
  )
  const [relatedOperationId, setRelatedOperationId] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pending = mutation.isPending

  async function handleSubmit() {
    const percent = Number(correctedPercent)
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      setError('Corrected usage must be a whole number between 0 and 100.')
      return
    }
    if (reason.trim().length < REASON_MIN_LENGTH) {
      setError('Provide a short reason (at least 3 characters).')
      return
    }
    setError(null)
    try {
      await mutation.mutateAsync({
        subscriptionId: detail.subscription.id,
        correctedPercent: percent,
        relatedOperationId: relatedOperationId.trim().length > 0 ? relatedOperationId.trim() : null,
        reason: reason.trim(),
      })
      toast.add({ title: 'Monthly usage corrected', timeout: 5000 })
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <Dialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !pending) onClose()
      }}
    >
      <DialogContent showCloseButton={!pending} className="!w-[440px]">
        <DialogHeader>
          <DialogTitle>Correct monthly usage</DialogTitle>
        </DialogHeader>

        <Field label="Current usage">
          <Input value={`${currentPercent}%`} readOnly disabled />
        </Field>

        <Field label="Corrected usage">
          <Input
            type="number"
            min={0}
            max={100}
            step={1}
            value={correctedPercent}
            onChange={(event) => setCorrectedPercent(event.target.value)}
          />
        </Field>

        <Field label="Related operation" description="Optional operation ID for the correction.">
          <Input
            value={relatedOperationId}
            onChange={(event) => setRelatedOperationId(event.target.value)}
            placeholder="OP-1043"
            autoComplete="off"
          />
        </Field>

        <Field label="Reason" error={error ?? undefined}>
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            placeholder="Failed generation metering correction"
          />
        </Field>

        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              void handleSubmit()
            }}
            loading={pending}
          >
            Review correction
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function RevokeSubscriptionDialog({
  subscriptionId,
  userDisplayName,
  adminAccountId,
  adminService = defaultAdminService,
  onClose,
}: {
  subscriptionId: string
  userDisplayName?: string
  adminAccountId: string
  adminService?: Pick<AdminSubscriptionWriter, 'revokeSubscription'>
  onClose: () => void
}) {
  const toast = useToast()
  const mutation = useRevokeSubscriptionMutation(adminAccountId, adminService)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pending = mutation.isPending

  async function handleSubmit() {
    if (reason.trim().length < REASON_MIN_LENGTH) {
      setError('Provide a short reason (at least 3 characters).')
      return
    }
    setError(null)
    try {
      await mutation.mutateAsync({ subscriptionId, reason: reason.trim() })
      toast.add({ title: 'Subscription revoked', timeout: 5000 })
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <AlertDialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !pending) onClose()
      }}
    >
      <AlertDialogContent className="max-sm:top-auto max-sm:bottom-0 max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none">
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke subscription?</AlertDialogTitle>
          <AlertDialogDescription>
            {userDisplayName ? `${userDisplayName} loses ` : 'The account loses '}
            paid access immediately. This cannot be undone from the admin prototype.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <Field label="Reason" error={error ?? undefined}>
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            placeholder="Policy violation"
          />
        </Field>

        <AlertDialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              void handleSubmit()
            }}
            loading={pending}
          >
            Revoke subscription
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
