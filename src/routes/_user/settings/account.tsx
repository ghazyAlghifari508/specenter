import { createFileRoute } from '@tanstack/react-router'
import { AccountSettingsPage } from '@/features/account-settings/components/account-settings-page'

export const Route = createFileRoute('/_user/settings/account')({
  head: () => ({
    meta: [{ title: 'Account settings — Specenter' }],
  }),
  component: AccountSettingsRoute,
})

function AccountSettingsRoute() {
  return <AccountSettingsPage />
}
