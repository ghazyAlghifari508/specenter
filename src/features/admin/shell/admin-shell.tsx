import { useSyncExternalStore, useState, type ReactNode } from 'react'
import { AdminMobileNavigation } from './admin-mobile-navigation'
import { AdminSidebar } from './admin-sidebar'
import { AdminTopbar } from './admin-topbar'
import {
  getAdminSidebarPreferenceServerSnapshot,
  getAdminSidebarPreferenceSnapshot,
  setAdminSidebarPreference,
  subscribeAdminSidebarPreference,
} from './sidebar-preference'

/**
 * F21 Admin Shell. Separate from the Public and User layouts: no public navbar
 * or footer, no project workspace navigation rail, and no User Dashboard shell.
 * The Desktop collapsed preference persists as a UI preference; the Mobile
 * drawer open state is transient.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const collapsed =
    useSyncExternalStore(
      subscribeAdminSidebarPreference,
      getAdminSidebarPreferenceSnapshot,
      getAdminSidebarPreferenceServerSnapshot,
    ) === 'collapsed'
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <AdminSidebar
        collapsed={collapsed}
        onToggleCollapsed={() => setAdminSidebarPreference(collapsed ? 'expanded' : 'collapsed')}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar
          mobileMenuOpen={mobileMenuOpen}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
        <main className="min-w-0 flex-1 px-4 py-5 md:px-6 md:py-6 lg:px-7 lg:pt-7 lg:pb-9">
          <div className="flex w-full flex-col gap-5">{children}</div>
        </main>
      </div>

      <AdminMobileNavigation open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} />
    </div>
  )
}
