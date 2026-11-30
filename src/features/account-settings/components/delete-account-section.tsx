import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useToast } from '@/components/ui/toast'
import {
  readAccountSubscription,
  type AccountSubscription,
} from '@/features/account-settings/domain/subscription'
import type { AccountProfile } from '@/schemas/account'
import type { AccountService, DeleteMockAccountResult } from '@/services/account'
import { useMockSessionStore } from '@/stores/mock-session'
import { DeleteAccountDialog } from './delete-account-dialog'

interface DeleteAccountSectionProps {
  profile: AccountProfile
  disabled?: boolean
  accountService?: AccountService
}

export function DeleteAccountSection({
  profile,
  disabled = false,
  accountService,
}: DeleteAccountSectionProps) {
  const [open, setOpen] = useState(false)
  const [subscription, setSubscription] = useState<AccountSubscription | null>(null)
  const signOut = useMockSessionStore((state) => state.signOut)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()

  function handleOpen() {
    setSubscription(readAccountSubscription(profile.id))
    setOpen(true)
  }

  function handleDeleted(result: DeleteMockAccountResult) {
    queryClient.removeQueries({ queryKey: ['account-profile'] })
    queryClient.removeQueries({ queryKey: ['projects', result.accountId] })
    signOut()
    toast.add({
      title: 'Prototype account deleted',
      description:
        'Local Specenter prototype data was removed. No Google or GitHub account was affected.',
      timeout: 6000,
    })
    void navigate({ to: '/login', replace: true })
  }

  return (
    <section aria-labelledby="delete-account-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2
          id="delete-account-heading"
          className="text-[15px] font-semibold leading-5 text-foreground md:text-[16px] md:leading-[21px] lg:text-[17px] lg:leading-[22px]"
        >
          Delete account
        </h2>
        <p className="text-[13px] leading-[18px] text-foreground-secondary">
          Permanently delete your Specenter account.
        </p>
        <p className="text-[12px] leading-[18px] text-foreground-muted">
          This removes local Specenter prototype data only. Your Google or GitHub account is not
          affected.
        </p>
      </div>

      <div>
        <button
          type="button"
          disabled={disabled}
          onClick={handleOpen}
          className="inline-flex h-[35px] items-center justify-center rounded-[8px] border border-danger/25 bg-surface px-3.5 text-[13px] font-medium text-danger-text transition-colors hover:bg-danger/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
        >
          Delete account
        </button>
      </div>

      {open ? (
        <DeleteAccountDialog
          accountId={profile.id}
          subscription={subscription}
          accountService={accountService}
          onClose={() => setOpen(false)}
          onDeleted={handleDeleted}
        />
      ) : null}
    </section>
  )
}
