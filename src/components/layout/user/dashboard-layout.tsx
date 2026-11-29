import type { ReactNode } from 'react'
import type { ProjectService } from '@/services/projects'
import { DashboardProvider, useDashboardState } from './dashboard-context'
import { DashboardSidebar } from './dashboard-sidebar'
import { MobileNavigationDrawer } from './mobile-navigation'
import { UserTopbar } from './user-topbar'

function DashboardShellFrame({
  children,
  projectService,
}: {
  children: ReactNode
  projectService?: ProjectService
}) {
  const { mobileMenuOpen, setMobileMenuOpen } = useDashboardState()

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <UserTopbar
        mobileMenuOpen={mobileMenuOpen}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      <div className="flex flex-1">
        <DashboardSidebar projectService={projectService} />
        <main className="min-w-0 flex-1 px-5 py-5 md:px-6 md:py-6 lg:px-8 lg:py-7">
          <div className="mx-auto w-full max-w-[1120px]">{children}</div>
        </main>
      </div>

      <MobileNavigationDrawer
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        projectService={projectService}
      />
    </div>
  )
}

export function DashboardLayout({
  children,
  projectService,
}: {
  children: ReactNode
  projectService?: ProjectService
}) {
  return (
    <DashboardProvider>
      <DashboardShellFrame projectService={projectService}>{children}</DashboardShellFrame>
    </DashboardProvider>
  )
}
