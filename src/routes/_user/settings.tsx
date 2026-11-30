import { Outlet, createFileRoute } from '@tanstack/react-router'
import { SettingsLayout } from '@/components/layout/settings/settings-layout'

export const Route = createFileRoute('/_user/settings')({
  component: SettingsLayoutRoute,
})

function SettingsLayoutRoute() {
  return (
    <SettingsLayout>
      <Outlet />
    </SettingsLayout>
  )
}
