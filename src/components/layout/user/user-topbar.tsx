import { Link } from '@tanstack/react-router'
import { HelpCircle, Menu } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'

interface UserTopbarProps {
  mobileMenuOpen: boolean
  onOpenMobileMenu: () => void
}

export function UserTopbar({ mobileMenuOpen, onOpenMobileMenu }: UserTopbarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-[52px] w-full shrink-0 items-center justify-between border-b border-border bg-background px-4 lg:pr-6 lg:pl-5">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          aria-label="Open navigation menu"
          aria-expanded={mobileMenuOpen}
          onClick={onOpenMobileMenu}
          className="inline-flex size-8 items-center justify-center rounded-[6px] text-foreground transition-colors hover:bg-surface-hover lg:hidden focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Menu className="size-[18px]" aria-hidden="true" />
        </button>

        <Link
          to="/app"
          className="inline-flex items-center gap-2.5 rounded-sm text-[15px] font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <BrandMark size={24} />
          <span>Specenter</span>
        </Link>
      </div>

      <Link
        to="/help"
        className="inline-flex items-center gap-1.5 rounded-[6px] px-2 py-1.5 text-[13px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
      >
        <HelpCircle className="size-4 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline">Help center</span>
        <span className="md:hidden">Help</span>
      </Link>
    </header>
  )
}
