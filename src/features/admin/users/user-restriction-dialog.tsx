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
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import type { AdminAccountStatus, AdminRestriction } from '@/features/admin/domain/admin-schema'
import { ADMIN_ACCOUNT_STATUS_LABELS } from '@/features/admin/domain/admin-labels'
import { formatAdminDate } from '@/features/admin/overview/admin-format'
import type { AdminRestrictionWriter } from '@/features/admin/hooks/use-admin-users'
import {
  useBanAccountMutation,
  useRestoreAccountMutation,
  useSuspendAccountMutation,
} from '@/features/admin/hooks/use-admin-users'
import { adminService as defaultAdminService } from '@/services/admin-client'

export type RestrictionAction = 'suspend' | 'ban' | 'restore'

export interface RestrictionTarget {
  id: string
  displayName: string
  email: string
  accountStatus: AdminAccountStatus
  restriction: AdminRestriction | null
}

const DURATION_OPTIONS = [
  { value: '1', label: '1 day' },
  { value: '3', label: '3 days' },
  { value: '7', label: '7 days' },
  { value: '14', label: '14 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
]

const REASON_MIN_LENGTH = 3

const ACTION_COPY: Record<
  RestrictionAction,
  { title: string; confirm: string; placeholder: string; verb: string }
> = {
  suspend: {
    title: 'Suspend account',
    confirm: 'Suspend account',
    placeholder: 'Violation of platform usage policy',
    verb: 'suspended',
  },
  ban: {
    title: 'Ban account?',
    confirm: 'Ban account',
    placeholder: 'Repeated abuse',
    verb: 'banned',
  },
  restore: {
    title: 'Restore account access?',
    confirm: 'Restore access',
    placeholder: 'Review completed',
    verb: 'restored',
  },
}

function targetSummary(targets: readonly RestrictionTarget[]): string {
  const [first] = targets
  if (!first) {
    return ''
  }
  if (targets.length === 1) {
    return `${first.displayName} — ${first.email}`
  }
  return `${targets.length} selected accounts`
}

/**
 * Approved restriction dialogs (admin:48022). Suspend applies a dated
 * restriction, ban is indefinite and requires typing BAN, restore clears the
 * current restriction. Bulk application reports partial outcomes honestly.
 */
export function RestrictionDialog({
  action,
  targets,
  adminAccountId,
  adminService = defaultAdminService,
  onClose,
}: {
  action: RestrictionAction
  targets: readonly RestrictionTarget[]
  adminAccountId: string
  adminService?: AdminRestrictionWriter
  onClose: () => void
}) {
  const toast = useToast()
  const suspend = useSuspendAccountMutation(adminAccountId, adminService)
  const ban = useBanAccountMutation(adminAccountId, adminService)
  const restore = useRestoreAccountMutation(adminAccountId, adminService)
  const [durationDays, setDurationDays] = useState('7')
  const [reason, setReason] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)

  const pending = suspend.isPending || ban.isPending || restore.isPending
  const isBulk = targets.length > 1

  async function handleSubmit() {
    if (reason.trim().length < REASON_MIN_LENGTH) {
      setError('Provide a short reason (at least 3 characters).')
      return
    }
    if (action === 'ban' && confirmation.trim() !== 'BAN') {
      setError('Type BAN to confirm.')
      return
    }
    setError(null)

    let succeeded = 0
    const failures: string[] = []
    for (const target of targets) {
      try {
        if (action === 'suspend') {
          await suspend.mutateAsync({
            accountId: target.id,
            durationDays: Number(durationDays),
            reason: reason.trim(),
          })
        } else if (action === 'ban') {
          await ban.mutateAsync({
            accountId: target.id,
            reason: reason.trim(),
            confirmation: 'BAN',
          })
        } else {
          await restore.mutateAsync({ accountId: target.id, reason: reason.trim() })
        }
        succeeded += 1
      } catch (caught) {
        failures.push(caught instanceof Error ? caught.message : 'The request failed.')
      }
    }

    if (failures.length === 0) {
      const noun = targets.length === 1 ? 'Account' : `${targets.length} accounts`
      toast.add({ title: `${noun} ${ACTION_COPY[action].verb}`, timeout: 5000 })
      onClose()
      return
    }

    if (!isBulk) {
      setError(failures[0] ?? 'The request failed.')
      return
    }

    toast.add({
      title: `${succeeded} of ${targets.length} accounts updated`,
      description: failures[0],
      type: 'error',
      timeout: 6000,
    })
    onClose()
  }

  return (
    <AlertDialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !pending) {
          onClose()
        }
      }}
    >
      <AlertDialogContent className="max-sm:top-auto max-sm:bottom-0 max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none">
        <AlertDialogHeader>
          <AlertDialogTitle>{ACTION_COPY[action].title}</AlertDialogTitle>
          <AlertDialogDescription>
            {action === 'ban' && isBulk ? 'Indefinite restriction' : targetSummary(targets)}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {action === 'restore' && !isBulk && targets[0] ? (
          <p className="text-[13px] leading-[19px] text-foreground-secondary">
            Current: {ADMIN_ACCOUNT_STATUS_LABELS[targets[0].accountStatus]}
            {targets[0].restriction?.endsAt
              ? ` — ends ${formatAdminDate(targets[0].restriction.endsAt)}`
              : ''}
          </p>
        ) : null}

        {action === 'suspend' ? (
          <Field label="Duration">
            <Select
              value={durationDays}
              onValueChange={(next) => setDurationDays(next ?? '7')}
              options={DURATION_OPTIONS}
              aria-label="Suspension duration"
            />
          </Field>
        ) : null}

        {action === 'ban' ? (
          <Field
            label="Type BAN to confirm"
            htmlFor="restriction-ban-confirmation"
            description="Banning is indefinite and removes access until an administrator restores it."
          >
            <Input
              id="restriction-ban-confirmation"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              placeholder="BAN"
              autoComplete="off"
            />
          </Field>
        ) : null}

        <Field label="Reason" htmlFor="restriction-reason" error={error ?? undefined}>
          <Textarea
            id="restriction-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            placeholder={ACTION_COPY[action].placeholder}
          />
        </Field>

        <AlertDialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={action === 'restore' ? 'primary' : 'destructive'}
            onClick={() => {
              void handleSubmit()
            }}
            loading={pending}
          >
            {ACTION_COPY[action].confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
