import { ProviderMark } from '@/components/shared/provider-logo'
import type { AccountProfile } from '@/schemas/account'

export function SignInProviderRow({ profile }: { profile: AccountProfile }) {
  const providerLabel = profile.signInProvider === 'google' ? 'Google' : 'GitHub'

  return (
    <div className="flex min-h-[43px] w-full max-w-[520px] items-center justify-between gap-3 rounded-[10px] border border-border bg-surface px-3.5 py-3 md:h-[67px] md:px-4 md:py-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="hidden size-9 shrink-0 items-center justify-center rounded-[8px] border border-border bg-surface-subtle md:inline-flex">
          <ProviderMark provider={profile.signInProvider} />
        </span>

        <div className="min-w-0">
          <p className="hidden text-[14px] font-medium leading-[18px] text-foreground md:block">
            {providerLabel}
          </p>
          <p className="hidden break-all text-[13px] leading-[17px] text-foreground-secondary md:block">
            {profile.providerDisplayIdentifier}
          </p>

          <p className="break-all text-[13px] leading-[17px] text-foreground md:hidden">
            <span className="font-medium">{providerLabel}</span>
            <span className="mx-1.5 text-foreground-muted" aria-hidden="true">
              —
            </span>
            <span className="text-foreground-secondary">{profile.providerDisplayIdentifier}</span>
          </p>
        </div>
      </div>

      <span className="shrink-0 text-[12px] font-medium leading-4 text-foreground-secondary md:rounded-[6px] md:border md:border-border md:bg-surface-subtle md:px-2.5 md:py-1">
        Connected
      </span>
    </div>
  )
}
