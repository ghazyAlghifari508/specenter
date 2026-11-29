import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { getButtonClassName } from '@/components/ui/button'
import { useMockSessionStore } from '@/stores/mock-session'

export const Route = createFileRoute('/_user/settings')({
  head: () => ({
    meta: [{ title: 'Account settings — Specenter' }],
  }),
  component: AccountSettingsPlaceholderRoute,
})

function AccountSettingsPlaceholderRoute() {
  const user = useMockSessionStore((state) => state.user)

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex h-[52px] items-center justify-between border-b border-border bg-background px-5">
        <div className="flex items-center gap-2.5 text-[14px] font-medium">
          <BrandMark size={24} />
          <span>Specenter</span>
          <span className="text-foreground-muted">/</span>
          <span className="text-foreground-secondary">Account settings</span>
        </div>

        <Link
          to="/app"
          className={getButtonClassName({ variant: 'secondary', size: 'sm', className: 'h-8' })}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to All projects</span>
        </Link>
      </header>

      <main className="mx-auto max-w-[640px] px-5 py-10">
        <section className="space-y-2 rounded-[12px] border border-border bg-surface p-6 dark:bg-[#1C1C1C]">
          <span className="inline-flex rounded-full bg-accent-subtle px-2.5 py-0.5 text-[11px] font-medium text-accent-foreground dark:bg-[#0D2C36] dark:text-[#67D8F7]">
            F18 Account Settings Boundary
          </span>
          <h1 className="text-[22px] font-medium tracking-[-0.02em]">Account settings</h1>
          <p className="text-[14px] text-foreground-secondary">
            Signed in as {user?.displayName} ({user?.email}). Full profile and session controls will
            be implemented in F18.
          </p>
        </section>
      </main>
    </div>
  )
}
