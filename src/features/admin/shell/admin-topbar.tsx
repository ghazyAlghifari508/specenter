import { Link, useRouterState } from '@tanstack/react-router'
import { ArrowUpRight, Menu } from 'lucide-react'
import { resolveAdminSectionTitle } from './admin-navigation'

interface AdminTopbarProps {
  mobileMenuOpen: boolean
  onOpenMobileMenu: () => void
}

/**
 * F21 Admin Topbar (admin:47385). The left label derives from the current
 * administrative route; the right action returns to the User Application in the
 * same tab.
 */
export function AdminTopbar({ mobileMenuOpen, onOpenMobileMenu }: AdminTopbarProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const title = resolveAdminSectionTitle(pathname)

  return (
    <header className="sticky top-0 z-30 flex h-[52px] w-full shrink-0 items-center justify-between border-b border-border bg-surface px-4 md:px-6 lg:px-7">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          aria-label="Open administrative navigation"
          aria-expanded={mobileMenuOpen}
          onClick={onOpenMobileMenu}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-[6px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent lg:hidden"
        >
          <Menu className="size-[18px]" aria-hidden="true" />
        </button>

        <p className="truncate text-[14px] leading-[20px] font-medium text-foreground">{title}</p>
      </div>

      <Link
        to="/app"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] px-2 py-1.5 text-[12px] leading-[16px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span className="hidden sm:inline">Open Specenter</span>
        <span className="sm:hidden">Specenter</span>
        <ArrowUpRight className="hidden size-3.5 sm:block" aria-hidden="true" />
      </Link>
    </header>
  )
}
