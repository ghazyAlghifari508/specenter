import { AccountSettingRow } from './account-setting-row'

interface DeleteAccountSectionProps {
  disabled?: boolean
}

/**
 * Account deletion is intentionally unavailable.
 *
 * Removing an account requires deleting its projects, subscriptions, and
 * billing history server-side first. Those operations do not exist yet, so the
 * action is shown disabled with an explicit reason instead of reporting a
 * destructive operation as complete.
 */
export function DeleteAccountSection({ disabled = false }: DeleteAccountSectionProps) {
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
            <p>Account deletion isn&apos;t available yet.</p>
            <p>Your sign-in provider will not be affected.</p>
          </>
        }
      >
        <div className="flex lg:justify-end">
          <button
            type="button"
            disabled
            aria-describedby="delete-account-unavailable"
            className="inline-flex h-[35px] items-center justify-center rounded-[8px] border border-danger/25 bg-surface px-3.5 text-[13px] font-medium text-danger-text transition-colors hover:bg-danger/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
          >
            Delete account
          </button>
          <span id="delete-account-unavailable" className="sr-only">
            Account deletion is unavailable until project and billing data can be removed
            server-side
            {disabled ? ' while changes are being saved' : ''}.
          </span>
        </div>
      </AccountSettingRow>
    </section>
  )
}
