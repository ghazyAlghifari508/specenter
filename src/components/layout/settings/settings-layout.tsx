import type { ReactNode } from 'react'
import { SettingsSidebar, SettingsResponsiveNavigation } from './settings-navigation'
import { SettingsTopbar } from './settings-topbar'

/**
 * Reusable Settings shell for Account (F18) and Plan & Billing (F19).
 * The shell owns chrome, scrolling, the shared 800px content column, and
 * responsive navigation; route pages own their section composition only.
 */
export function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SettingsTopbar />

      <div className="flex min-h-0 flex-1 lg:h-[calc(100dvh-52px)] lg:overflow-hidden">
        <SettingsSidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <SettingsResponsiveNavigation />
          <main id="settings-main" className="min-h-0 flex-1 lg:overflow-y-auto">
            <div className="px-4 pt-5 pb-7 md:px-9 md:pt-8 md:pb-10 lg:px-12 lg:pt-10 lg:pb-12">
              <div className="mx-auto w-full max-w-[800px]">{children}</div>
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}
