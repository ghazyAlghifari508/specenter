import type { AccountProfile } from '@/schemas/account'
import { ProviderMark } from '@/components/shared/provider-logo'
import { AccountSettingRow } from './account-setting-row'

export function SignInMethods({ profile }: { profile: AccountProfile }) {
  const providerLabel = profile.signInProvider === 'google' ? 'Google' : 'GitHub'
  const providerUsername =
    profile.providerUsername && profile.providerUsername !== profile.email
      ? profile.providerUsername
      : null

  return (
    <section aria-labelledby="sign-in-methods-heading" className="flex flex-col gap-5">
      <h2
        id="sign-in-methods-heading"
        className="text-[16px] font-semibold leading-[22px] text-foreground"
      >
        Sign-in
      </h2>

      <AccountSettingRow
        label="Sign-in method"
        description="Your email is managed by your provider."
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[7px] border border-border bg-surface-subtle">
            <ProviderMark provider={profile.signInProvider} />
          </span>
          <div className="min-w-0">
            <p className="text-[14px] font-medium leading-[18px] text-foreground">
              {providerLabel}
            </p>
            <p className="break-all text-[13px] leading-[18px] text-foreground-secondary">
              {profile.email}
            </p>
            {providerUsername ? (
              <p className="break-all text-[12px] leading-4 text-foreground-muted">
                @{providerUsername}
              </p>
            ) : null}
          </div>
        </div>
      </AccountSettingRow>
    </section>
  )
}
