import type { ReactNode } from 'react'
import type { SessionSnapshot } from '@/schemas/auth-onboarding'
import { PublicFooter } from './public-footer'
import { PublicNavbar } from './public-navbar'
import { PublicSessionProvider } from './public-session'

export interface PublicLayoutProps {
  children: ReactNode
  /**
   * Server-resolved session for this request. `undefined` (isolated tests,
   * unresolved session) renders the unauthenticated public chrome.
   */
  sessionSnapshot?: SessionSnapshot | null
}

/**
 * Shared public application shell wrapping F04–F08 public routes.
 * Excludes authentication/onboarding (F09), user workspace (F10+), and admin panel (F21+).
 */
export function PublicLayout({ children, sessionSnapshot }: PublicLayoutProps) {
  return (
    <PublicSessionProvider snapshot={sessionSnapshot}>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-50 focus:rounded-[6px] focus:border focus:border-border focus:bg-surface-elevated focus:px-3 focus:py-2 focus:text-[13px] focus:font-medium focus:text-foreground"
        >
          Skip to main content
        </a>
        <PublicNavbar />
        <main
          id="main-content"
          className="scroll-mt-16 flex-1 md:scroll-mt-[68px] lg:scroll-mt-[72px]"
        >
          {children}
        </main>
        <PublicFooter />
      </div>
    </PublicSessionProvider>
  )
}
