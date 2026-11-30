import { useEffect } from 'react'
import { Separator } from '@/components/ui/separator'
import {
  AccountLoadingState,
  AccountUnavailableState,
} from '@/features/account-settings/components/account-recovery'
import { DeleteAccountSection } from '@/features/account-settings/components/delete-account-section'
import { ProfileSection } from '@/features/account-settings/components/profile-section'
import { SignInMethods } from '@/features/account-settings/components/sign-in-methods'
import { UnsavedChangesDialog } from '@/features/account-settings/components/unsaved-changes-dialog'
import { useAccountProfileQuery } from '@/features/account-settings/hooks/use-account-profile'
import { useProfileForm } from '@/features/account-settings/hooks/use-profile-form'
import type { AccountProfile } from '@/schemas/account'
import { AccountUnavailableError, type AccountService } from '@/services/account'
import { mockAccountService } from '@/services/mock/account'
import { useMockSessionStore } from '@/stores/mock-session'

function AccountPageHeader() {
  return (
    <header className="flex flex-col gap-1.5">
      <h1 className="text-[22px] font-semibold leading-[29px] tracking-[-0.02em] text-foreground md:text-[26px] md:leading-[34px] lg:text-[28px] lg:leading-9">
        Account
      </h1>
      <p className="text-[13px] leading-[19px] text-foreground-secondary md:text-[14px] md:leading-[21px]">
        Manage your profile and sign-in information.
      </p>
    </header>
  )
}

function AccountSettingsLoaded({
  profile,
  accountService,
}: {
  profile: AccountProfile
  accountService: AccountService
}) {
  const form = useProfileForm(profile, accountService)

  return (
    <>
      <ProfileSection profile={profile} form={form} />
      <Separator className="bg-border-subtle" />
      <SignInMethods profile={profile} />
      <Separator className="bg-border-subtle" />
      <DeleteAccountSection
        profile={profile}
        accountService={accountService}
        disabled={form.isSaving || form.isPhotoPreparing}
      />

      <UnsavedChangesDialog
        open={form.isNavigationBlocked}
        discardDisabled={form.isSaving}
        onDiscard={form.discardAndContinue}
        onKeepEditing={form.keepEditing}
      />
    </>
  )
}

function AccountSettingsScreen({
  accountId,
  accountService,
}: {
  accountId: string
  accountService: AccountService
}) {
  const query = useAccountProfileQuery(accountId, accountService)

  useEffect(() => {
    if (query.error instanceof AccountUnavailableError && query.error.reason !== 'unavailable') {
      // Missing or invalid persisted authentication follows the F09 recovery
      // contract instead of being misreported as an unavailable account.
      useMockSessionStore.getState().hydrateFromStorage(true)
    }
  }, [query.error])

  return (
    <div className="mx-auto flex w-full max-w-[740px] flex-col gap-4 md:gap-6">
      <AccountPageHeader />
      <Separator className="bg-border-subtle" />

      {query.isPending ? (
        <AccountLoadingState />
      ) : query.isError || !query.data ? (
        <AccountUnavailableState
          onRetry={() => {
            void query.refetch()
          }}
          isRetrying={query.isFetching}
        />
      ) : (
        <AccountSettingsLoaded profile={query.data} accountService={accountService} />
      )}
    </div>
  )
}

/**
 * Account Settings resolves the current mock session account; it never creates
 * a replacement account when the route is opened directly.
 */
export function AccountSettingsPage({
  accountService = mockAccountService,
}: {
  accountService?: AccountService
}) {
  const user = useMockSessionStore((state) => state.user)

  if (!user) {
    return null
  }

  return <AccountSettingsScreen key={user.id} accountId={user.id} accountService={accountService} />
}
