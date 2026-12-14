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
import { AccountSettingRow } from './account-setting-row'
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
    <section aria-labelledby="delete-account-heading" className="flex flex-col">
      <AccountSettingRow
        label={
          <h2 id="delete-account-heading" className="text-[14px] font-medium leading-5">
            Delete account
          </h2>
        }
        description={
          <>
            <p>Remove your local Specenter account data.</p>
            <p>Your sign-in provider will not be affected.</p>
          </>
        }
      >
        <div className="flex lg:justify-end">
          <button
            type="button"
            disabled={disabled}
            onClick={handleOpen}
            className="inline-flex h-[35px] items-center justify-center rounded-[8px] border border-danger/25 bg-surface px-3.5 text-[13px] font-medium text-danger-text transition-colors hover:bg-danger/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
          >
            Delete account
          </button>
        </div>
      </AccountSettingRow>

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
