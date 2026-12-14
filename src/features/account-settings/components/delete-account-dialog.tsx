import { useNavigate } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DELETION_CONFIRMATION_ERROR,
  isDeletionConfirmationValid,
  resolveDeletionFailure,
  type DeletionFailureKind,
} from '@/features/account-settings/domain/account-deletion'
import {
  hasActivePaidSubscription,
  type AccountSubscription,
} from '@/features/account-settings/domain/subscription'
import {
  AccountDeletionError,
  type AccountService,
  type DeleteMockAccountResult,
} from '@/services/account'
import { mockAccountService } from '@/services/mock/account'
import { cn } from '@/lib/cn'

interface DeleteAccountDialogProps {
  accountId: string
  subscription: AccountSubscription | null
  accountService?: AccountService
  onClose: () => void
  onDeleted: (result: DeleteMockAccountResult) => void
}

/**
 * Mounted only while a deletion confirmation is open, so every opening starts
 * from a fresh notice/confirmation state (no stale typed DELETE is reused).
 */
export function DeleteAccountDialog({
  accountId,
  subscription,
  accountService = mockAccountService,
  onClose,
  onDeleted,
}: DeleteAccountDialogProps) {
  const navigate = useNavigate()
  const [step, setStep] = useState<'notice' | 'confirm'>(() =>
    hasActivePaidSubscription(subscription) ? 'notice' : 'confirm',
  )
  const [confirmation, setConfirmation] = useState('')
  const [showConfirmationError, setShowConfirmationError] = useState(false)
  const [failure, setFailure] = useState<DeletionFailureKind | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const isConfirmed = isDeletionConfirmationValid(confirmation)
  const confirmationError =
    (confirmation.length > 0 && !isConfirmed) || (showConfirmationError && !isConfirmed)
      ? DELETION_CONFIRMATION_ERROR
      : undefined
  const failureCopy = failure ? resolveDeletionFailure(failure) : null

  async function handleDelete() {
    if (isDeleting) {
      return
    }
    if (!isConfirmed) {
      setShowConfirmationError(true)
      return
    }

    setIsDeleting(true)
    setFailure(null)
    try {
      const result = await accountService.deleteAccount({
        accountId,
        confirmation,
      })
      onDeleted(result)
    } catch (error) {
      setIsDeleting(false)
      if (error instanceof AccountDeletionError) {
        if (error.reason === 'invalid-confirmation') {
          setShowConfirmationError(true)
          return
        }
        if (error.reason === 'stale-account') {
          setFailure('stale')
          return
        }
        setFailure(error.partial ? 'partial' : 'unchanged')
        return
      }
      setFailure('unchanged')
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void handleDelete()
  }

  function handleRetry() {
    if (failure === 'partial' || failure === 'stale') {
      window.location.reload()
      return
    }
    void handleDelete()
  }

  function handleManageBilling() {
    onClose()
    void navigate({ to: '/settings/billing' })
  }

  return (
    <Dialog
      defaultOpen
      onOpenChange={(next) => {
        if (!next && !isDeleting) {
          onClose()
        }
      }}
      disablePointerDismissal={isDeleting}
    >
      <DialogContent
        showCloseButton={!isDeleting}
        className="max-h-[calc(100dvh-2rem)] !w-[460px] max-w-[calc(100vw-2rem)] !gap-3.5 overflow-y-auto p-5 md:!gap-4 md:p-6"
      >
        <DialogHeader>
          <DialogTitle className="!text-[18px] !leading-[23px] !font-semibold">
            Delete your account?
          </DialogTitle>
        </DialogHeader>

        <p className="text-[14px] font-medium leading-[21px] text-foreground">
          This action cannot be undone.
        </p>

        <DialogDescription>
          Deletes your local Specenter prototype account and project data on this device. Your
          Google or GitHub sign-in account is not affected.
        </DialogDescription>

        {step === 'notice' ? (
          <>
            <div className="flex flex-col gap-1.5 rounded-[8px] border border-warning/20 bg-warning/[0.07] px-3.5 py-3">
              <p className="text-[13px] font-medium leading-[18px] text-warning">
                You currently have an active subscription.
              </p>
              <p className="text-[12px] leading-[18px] text-foreground-secondary">
                Review your subscription status in Plan &amp; billing before deleting your account.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleManageBilling}
                className="inline-flex items-center gap-1.5 rounded-[6px] text-[13px] font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span>Manage in Plan &amp; billing</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>

              <Button
                variant="secondary"
                size="sm"
                className="!h-[35px]"
                onClick={() => setStep('confirm')}
              >
                Continue
              </Button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="delete-account-confirmation"
                className="text-[13px] font-medium leading-[18px] text-foreground"
              >
                Type DELETE to confirm.
              </label>
              <input
                id="delete-account-confirmation"
                value={confirmation}
                onChange={(event) => {
                  setConfirmation(event.target.value)
                  if (isDeletionConfirmationValid(event.target.value)) {
                    setShowConfirmationError(false)
                  }
                }}
                placeholder="DELETE"
                autoFocus
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={isDeleting}
                aria-invalid={confirmationError ? true : undefined}
                aria-describedby={
                  confirmationError ? 'delete-account-confirmation-error' : undefined
                }
                className={cn(
                  'h-[38px] w-full rounded-[8px] border bg-input-bg px-3 text-[14px] leading-[21px] text-foreground placeholder:text-foreground-muted focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                  confirmationError
                    ? 'border-danger focus-visible:border-danger'
                    : 'border-border-input focus-visible:border-accent',
                )}
              />
              {confirmationError ? (
                <p
                  id="delete-account-confirmation-error"
                  role="alert"
                  className="text-[12px] leading-[18px] text-danger-text"
                >
                  {confirmationError}
                </p>
              ) : null}
            </div>

            {failureCopy ? (
              <div
                role="alert"
                className="rounded-[8px] border border-danger/25 bg-danger/[0.06] px-3 py-2.5 text-[12px] leading-[18px] text-danger-text"
              >
                {failureCopy.message}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {isDeleting ? (
                <p role="status" className="mr-auto text-[13px] leading-[18px] text-foreground">
                  Deleting account...
                </p>
              ) : (
                <Button variant="secondary" size="sm" className="!h-[35px]" onClick={onClose}>
                  Cancel
                </Button>
              )}

              {failureCopy ? (
                <Button variant="secondary" size="sm" className="!h-[35px]" onClick={handleRetry}>
                  {failureCopy.retryLabel}
                </Button>
              ) : (
                <Button
                  type="submit"
                  variant={isConfirmed ? 'destructive' : 'secondary'}
                  size="sm"
                  className={cn(
                    '!h-[35px] px-3.5',
                    !isConfirmed &&
                      'border-danger/25 bg-danger/[0.06] text-danger-text disabled:opacity-100',
                  )}
                  disabled={!isConfirmed || isDeleting}
                >
                  {isDeleting ? 'Deleting...' : 'Delete account'}
                </Button>
              )}
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
