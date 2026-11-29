import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { BrandMark } from '@/components/shared/brand-mark'
import { AuthGridArtwork } from './auth-grid-artwork'

interface AuthLayoutProps {
  mode: 'login' | 'register'
  safeRedirect?: string | null
  children: ReactNode
}

export function AuthLayout({ mode, safeRedirect, children }: AuthLayoutProps) {
  const switchTo = mode === 'login' ? '/register' : '/login'
  const switchLabel = mode === 'login' ? 'Sign up' : 'Log in'

  return (
    <div className="flex min-h-screen flex-col justify-between bg-background text-foreground">
      <header className="flex h-16 shrink-0 items-center justify-between px-5 md:h-[72px] md:px-8 lg:px-12">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 text-[15px] font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-sm"
        >
          <BrandMark size={28} />
          <span>Specenter</span>
        </Link>

        <Link
          to={switchTo}
          search={safeRedirect ? { redirect: safeRedirect } : {}}
          className="inline-flex h-[34px] items-center justify-center rounded-[8px] border border-border bg-surface px-3.5 text-[13px] font-medium text-foreground transition-colors hover:bg-surface-hover-solid dark:hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          {switchLabel}
        </Link>
      </header>

      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-5 py-8 md:py-12">
        <AuthGridArtwork />
        <div className="relative z-10 w-full max-w-[350px] md:max-w-[380px]">{children}</div>
      </main>

      <footer className="flex h-12 shrink-0 items-center justify-center gap-4 px-5 text-[12px] text-foreground-muted md:h-14 md:gap-5 md:px-12">
        <span className="md:hidden">&copy; Specenter</span>
        <span className="hidden md:inline">&copy; 2026 Specenter</span>

        <Link
          to="/privacy"
          className="hidden transition-colors hover:text-foreground md:inline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-sm"
        >
          Privacy
        </Link>

        <Link
          to="/help"
          className="inline-flex items-center gap-1 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-sm"
        >
          <span>Help center</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </footer>
    </div>
  )
}
