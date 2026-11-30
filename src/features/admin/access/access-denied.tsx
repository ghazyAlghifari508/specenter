import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useMockSessionStore } from '@/stores/mock-session'

/**
 * F21 Access Denied (admin:47597 / dark:49317). Compact centered composition;
 * no admin sidebar, metric cards, or transaction table is mounted.
 */
export function AccessDenied({ returnTo }: { returnTo?: '/app' | '/' }) {
  const status = useMockSessionStore((state) => state.status)
  const destination = returnTo ?? (status === 'authenticated' ? '/app' : '/')

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-5 text-foreground">
      <div className="flex w-[440px] max-w-full flex-col items-center text-center">
        <h1 className="text-[20px] leading-[28px] font-medium text-foreground">Access denied</h1>
        <p className="mt-2 text-[14px] leading-[21px] text-foreground-secondary">
          You don&apos;t have permission to access this page.
        </p>
        <Link
          to={destination}
          className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border bg-surface px-3 text-[12px] leading-[16px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to Specenter</span>
        </Link>
      </div>
    </div>
  )
}
