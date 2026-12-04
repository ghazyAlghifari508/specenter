import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { SpecenterLogo } from '@/components/brand'

interface OnboardingLayoutProps {
  isBusy?: boolean
  onSkipOnboarding: () => void
  children: ReactNode
}

export function OnboardingLayout({
  isBusy = false,
  onSkipOnboarding,
  children,
}: OnboardingLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between bg-background px-5 md:h-[72px] md:px-8 lg:px-12">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 rounded-sm text-[15px] font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <SpecenterLogo kind="lockup" size={112} />
        </Link>

        <button
          type="button"
          disabled={isBusy}
          onClick={onSkipOnboarding}
          className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <span>Skip onboarding</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-foreground-muted" aria-hidden="true" />
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-[390px] flex-1 flex-col px-5 pt-4 pb-12 md:max-w-[600px] md:px-0 md:pt-6 md:pb-16 lg:max-w-[620px]">
        {children}
      </main>
    </div>
  )
}
