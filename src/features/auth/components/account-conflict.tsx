import { Link } from '@tanstack/react-router'
import { AlertCircle } from 'lucide-react'

interface AccountConflictProps {
  onBackToSignIn: () => void
}

export function AccountConflict({ onBackToSignIn }: AccountConflictProps) {
  return (
    <section
      aria-labelledby="account-conflict-heading"
      className="rounded-[12px] border border-border bg-surface p-6 text-center shadow-xs"
    >
      <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-danger-subtle text-danger-text">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>

      <h1
        id="account-conflict-heading"
        className="text-[22px] leading-[1.25] font-medium tracking-[-0.02em] text-foreground"
      >
        An account already exists
      </h1>

      <p className="mt-2 text-[14px] leading-[1.55] text-foreground-secondary">
        Try signing in with the provider you originally used, or contact support.
      </p>

      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onBackToSignIn}
          className="flex h-[42px] w-full items-center justify-center rounded-[10px] bg-accent px-4 text-[14px] font-medium text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Back to sign in
        </button>

        <Link
          to="/contact"
          search={{ topic: 'account' }}
          className="flex h-[42px] w-full items-center justify-center rounded-[10px] border border-border-input bg-surface px-4 text-[14px] font-medium text-foreground transition-colors hover:bg-surface-hover-solid dark:hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          Contact support
        </Link>
      </div>
    </section>
  )
}
