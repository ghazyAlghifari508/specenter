import { useState } from 'react'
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
import { useToast } from '@/components/ui/toast'
import {
  ADMIN_CATALOG_AVAILABILITY_LABELS,
  type AdminCatalogAvailability,
  type AdminPlanInput,
  type AdminPlanSummary,
} from '@/features/admin/domain/admin-schema'
import { formatAdminMoney } from '@/features/admin/overview/admin-format'
import type { AdminCatalogWriter } from '@/features/admin/hooks/use-admin-catalog'
import {
  useArchivePlanMutation,
  useSavePlanMutation,
} from '@/features/admin/hooks/use-admin-catalog'
import { adminService as defaultAdminService } from '@/services/admin-client'
import { formatMinorAsMajorInput, parseMajorInputToMinor } from './catalog-form-utils'
import { ReviewRow } from './catalog-review'

type Step = 'edit' | 'review' | 'archive'

const AVAILABILITY_OPTIONS = [
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
]

const EXTRA_USAGE_OPTIONS = [
  { value: 'enabled', label: 'Enabled' },
  { value: 'disabled', label: 'Disabled' },
]

export function PlanDialog({
  plan,
  adminAccountId,
  adminService = defaultAdminService,
  onClose,
}: {
  plan?: AdminPlanSummary
  adminAccountId: string
  adminService?: AdminCatalogWriter
  onClose: () => void
}) {
  const toast = useToast()
  const save = useSavePlanMutation(adminAccountId, adminService)
  const archive = useArchivePlanMutation(adminAccountId, adminService)
  const [step, setStep] = useState<Step>('edit')
  const [name, setName] = useState(plan?.name ?? '')
  const [price, setPrice] = useState(
    plan ? formatMinorAsMajorInput(plan.monthlyPrice.amountMinor) : '0.00',
  )
  const [allowance, setAllowance] = useState(String(plan?.monthlyAllowance ?? 100))
  const [extraUsage, setExtraUsage] = useState<'enabled' | 'disabled'>(
    plan ? (plan.extraUsageEnabled ? 'enabled' : 'disabled') : 'enabled',
  )
  const [availability, setAvailability] = useState<AdminCatalogAvailability>(
    plan?.availability ?? 'draft',
  )
  const [error, setError] = useState<string | null>(null)
  const pending = save.isPending || archive.isPending
  const priceMinor = parseMajorInputToMinor(price)
  const allowanceValue = Number(allowance)
  const canArchive = Boolean(plan) && plan?.availability !== 'archived'

  function validate(): AdminPlanInput | null {
    if (name.trim().length === 0) {
      setError('Enter a plan name.')
      return null
    }
    if (priceMinor === null) {
      setError('Enter a valid monthly price.')
      return null
    }
    if (!Number.isInteger(allowanceValue) || allowanceValue < 0) {
      setError('Enter a whole-number monthly allowance.')
      return null
    }
    setError(null)
    return {
      id: plan?.id,
      name: name.trim(),
      monthlyPriceMinor: priceMinor,
      monthlyAllowance: allowanceValue,
      extraUsageEnabled: extraUsage === 'enabled',
      availability,
    }
  }

  async function handleConfirm() {
    const input = validate()
    if (!input) return
    try {
      await save.mutateAsync(input)
      toast.add({ title: plan ? 'Plan updated' : 'Plan created', timeout: 5000 })
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request failed.')
      setStep('edit')
    }
  }

  async function handleArchive() {
    if (!plan) return
    try {
      await archive.mutateAsync(plan.id)
      toast.add({ title: 'Plan archived', timeout: 5000 })
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request failed.')
      setStep('edit')
    }
  }

  return (
    <Dialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !pending) onClose()
      }}
    >
      <DialogContent showCloseButton={!pending} className="!w-[460px]">
        {step === 'edit' ? (
          <>
            <DialogHeader>
              <DialogTitle>{plan ? `Edit plan — ${plan.name}` : 'Create plan'}</DialogTitle>
            </DialogHeader>

            <Field label="Plan name">
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={40}
              />
            </Field>
            <Field label="Monthly price (USD)">
              <Input
                type="number"
                min={0}
                step={0.01}
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </Field>
            <Field label="Monthly allowance">
              <Input
                type="number"
                min={0}
                step={1}
                value={allowance}
                onChange={(event) => setAllowance(event.target.value)}
              />
            </Field>
            <Field label="Extra usage">
              <Select
                value={extraUsage}
                onValueChange={(next) =>
                  setExtraUsage(next === 'disabled' ? 'disabled' : 'enabled')
                }
                options={EXTRA_USAGE_OPTIONS}
                aria-label="Extra usage eligibility"
              />
            </Field>
            <Field label="Availability" error={error ?? undefined}>
              <Select
                value={availability}
                onValueChange={(next) => setAvailability(next as AdminCatalogAvailability)}
                options={AVAILABILITY_OPTIONS}
                aria-label="Plan availability"
              />
            </Field>

            <DialogFooter className="justify-between">
              <div>
                {canArchive ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={pending}
                    onClick={() => setStep('archive')}
                  >
                    Archive
                  </Button>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={onClose} disabled={pending}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    if (validate()) setStep('review')
                  }}
                  disabled={pending}
                >
                  Review changes
                </Button>
              </div>
            </DialogFooter>
          </>
        ) : step === 'review' ? (
          <>
            <DialogHeader>
              <DialogTitle>Review plan changes</DialogTitle>
            </DialogHeader>
            <dl className="flex flex-col gap-3">
              <ReviewRow label="Plan name" value={plan ? `${plan.name} → ${name}` : name} />
              <ReviewRow
                label="Monthly price"
                value={`${plan ? formatAdminMoney(plan.monthlyPrice, 2) : '—'} → ${
                  priceMinor === null
                    ? '—'
                    : formatAdminMoney({ amountMinor: priceMinor, currency: 'USD' }, 2)
                }`}
              />
              <ReviewRow
                label="Monthly allowance"
                value={`${plan?.monthlyAllowance ?? '—'} / mo → ${allowance} / mo`}
              />
              <ReviewRow
                label="Extra usage"
                value={`${plan ? (plan.extraUsageEnabled ? 'Enabled' : 'Disabled') : '—'} → ${
                  extraUsage === 'enabled' ? 'Enabled' : 'Disabled'
                }`}
              />
              <ReviewRow
                label="Availability"
                value={`${plan ? ADMIN_CATALOG_AVAILABILITY_LABELS[plan.availability] : 'Draft'} → ${
                  ADMIN_CATALOG_AVAILABILITY_LABELS[availability]
                }`}
              />
              <ReviewRow label="Affected subscriptions" value={`${plan?.userCount ?? 0} active`} />
              <ReviewRow label="Effective date" value="Next billing period" />
            </dl>
            {error ? (
              <p role="alert" className="text-[13px] leading-[19px] text-danger-text">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="secondary" onClick={() => setStep('edit')} disabled={pending}>
                Back
              </Button>
              <Button onClick={() => void handleConfirm()} loading={pending}>
                Confirm changes
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Archive plan?</DialogTitle>
            </DialogHeader>
            <p className="text-[13px] leading-[19px] text-foreground-secondary">
              {plan?.name} will no longer be offered. Existing subscriptions keep their current plan
              and historical transactions are unchanged.
            </p>
            {error ? (
              <p role="alert" className="text-[13px] leading-[19px] text-danger-text">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="secondary" onClick={() => setStep('edit')} disabled={pending}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => void handleArchive()} loading={pending}>
                Archive plan
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
