import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
  type AdminPackageInput,
  type AdminPackageSummary,
} from '@/features/admin/domain/admin-schema'
import { ADMIN_PLAN_LABELS } from '@/features/admin/domain/admin-labels'
import { formatAdminMoney } from '@/features/admin/overview/admin-format'
import type { AdminCatalogWriter } from '@/features/admin/hooks/use-admin-catalog'
import {
  useArchivePackageMutation,
  useSavePackageMutation,
} from '@/features/admin/hooks/use-admin-catalog'
import { adminService as defaultAdminService } from '@/services/admin-client'
import {
  formatCountLabel,
  formatMinorAsMajorInput,
  parseMajorInputToMinor,
} from './catalog-form-utils'
import { ReviewRow } from './catalog-review'

type Step = 'edit' | 'review' | 'archive'

const AVAILABILITY_OPTIONS = [
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
]

export function PackageDialog({
  entry,
  adminAccountId,
  adminService = defaultAdminService,
  onClose,
}: {
  entry?: AdminPackageSummary
  adminAccountId: string
  adminService?: AdminCatalogWriter
  onClose: () => void
}) {
  const toast = useToast()
  const save = useSavePackageMutation(adminAccountId, adminService)
  const archive = useArchivePackageMutation(adminAccountId, adminService)
  const [step, setStep] = useState<Step>('edit')
  const [name, setName] = useState(entry?.name ?? '')
  const [quantity, setQuantity] = useState(String(entry?.quantity ?? 50))
  const [price, setPrice] = useState(
    entry ? formatMinorAsMajorInput(entry.price.amountMinor) : '9.00',
  )
  const [eligiblePro, setEligiblePro] = useState(
    entry ? entry.eligiblePlanIds.includes('pro') : true,
  )
  const [eligibleMax, setEligibleMax] = useState(
    entry ? entry.eligiblePlanIds.includes('max') : true,
  )
  const [availability, setAvailability] = useState<AdminCatalogAvailability>(
    entry?.availability ?? 'draft',
  )
  const [error, setError] = useState<string | null>(null)
  const pending = save.isPending || archive.isPending
  const priceMinor = parseMajorInputToMinor(price)
  const quantityValue = Number(quantity)
  const eligibleLabel = [
    eligiblePro ? ADMIN_PLAN_LABELS.pro : null,
    eligibleMax ? ADMIN_PLAN_LABELS.max : null,
  ]
    .filter((label): label is string => label !== null)
    .join(', ')
  const canArchive = Boolean(entry) && entry?.availability !== 'archived'

  function validate(): AdminPackageInput | null {
    if (name.trim().length === 0) {
      setError('Enter a package name.')
      return null
    }
    if (!Number.isInteger(quantityValue) || quantityValue < 1) {
      setError('Enter a whole-number quantity of at least 1.')
      return null
    }
    if (priceMinor === null) {
      setError('Enter a valid one-time price.')
      return null
    }
    const eligiblePlanIds: Array<'pro' | 'max'> = []
    if (eligiblePro) eligiblePlanIds.push('pro')
    if (eligibleMax) eligiblePlanIds.push('max')
    if (eligiblePlanIds.length === 0) {
      setError('Select at least one eligible plan.')
      return null
    }
    setError(null)
    return {
      id: entry?.id,
      name: name.trim(),
      quantity: quantityValue,
      priceMinor,
      eligiblePlanIds,
      availability,
    }
  }

  async function handleConfirm() {
    const input = validate()
    if (!input) return
    try {
      await save.mutateAsync(input)
      toast.add({ title: entry ? 'Package updated' : 'Package created', timeout: 5000 })
      onClose()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request failed.')
      setStep('edit')
    }
  }

  async function handleArchive() {
    if (!entry) return
    try {
      await archive.mutateAsync(entry.id)
      toast.add({ title: 'Package archived', timeout: 5000 })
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
              <DialogTitle>{entry ? `Edit package — ${entry.name}` : 'Create package'}</DialogTitle>
            </DialogHeader>

            <Field label="Package name">
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={40}
              />
            </Field>
            <Field label="Quantity (AI usage)">
              <Input
                type="number"
                min={1}
                step={1}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
              />
            </Field>
            <Field label="One-time price (USD)">
              <Input
                type="number"
                min={0}
                step={0.01}
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </Field>
            <Field label="Eligible plans" error={error ?? undefined}>
              <div className="flex items-center gap-5">
                <Checkbox
                  label="Pro"
                  checked={eligiblePro}
                  onCheckedChange={(checked) => setEligiblePro(checked)}
                />
                <Checkbox
                  label="Max"
                  checked={eligibleMax}
                  onCheckedChange={(checked) => setEligibleMax(checked)}
                />
              </div>
            </Field>
            <Field label="Availability">
              <Select
                value={availability}
                onValueChange={(next) => setAvailability(next as AdminCatalogAvailability)}
                options={AVAILABILITY_OPTIONS}
                aria-label="Package availability"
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
              <DialogTitle>Review package changes</DialogTitle>
            </DialogHeader>
            <dl className="flex flex-col gap-3">
              <ReviewRow label="Package name" value={entry ? `${entry.name} → ${name}` : name} />
              <ReviewRow label="Quantity" value={`${entry?.quantity ?? '—'} → ${quantity}`} />
              <ReviewRow
                label="One-time price"
                value={`${entry ? formatAdminMoney(entry.price, 2) : '—'} → ${
                  priceMinor === null
                    ? '—'
                    : formatAdminMoney({ amountMinor: priceMinor, currency: 'USD' }, 2)
                }`}
              />
              <ReviewRow
                label="Eligible plans"
                value={`${entry ? entry.eligiblePlanIds.map((id) => ADMIN_PLAN_LABELS[id]).join(', ') : '—'} → ${
                  eligibleLabel || '—'
                }`}
              />
              <ReviewRow
                label="Availability"
                value={`${entry ? ADMIN_CATALOG_AVAILABILITY_LABELS[entry.availability] : 'Draft'} → ${
                  ADMIN_CATALOG_AVAILABILITY_LABELS[availability]
                }`}
              />
              <ReviewRow
                label="Users"
                value={formatCountLabel(entry?.userCount ?? 0, 'purchaser')}
              />
              <ReviewRow label="Effective date" value="New purchases" />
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
              <DialogTitle>Archive package?</DialogTitle>
            </DialogHeader>
            <p className="text-[13px] leading-[19px] text-foreground-secondary">
              {entry?.name} will no longer be offered for new purchases. Existing purchases and
              historical transactions are unchanged.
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
                Archive package
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
