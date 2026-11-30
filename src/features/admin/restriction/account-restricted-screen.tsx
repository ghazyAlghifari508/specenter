import { Link, useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { formatAdminDate } from '../overview/admin-format'
import { useMockSessionStore } from '@/stores/mock-session'

/**
 * Restricted User UX (admin:48055). Shown by the user-application gate when the
 * signed-in mock account has a suspended or banned restriction record.
 */
export function AccountRestrictedScreen({
  kind,
  endsAt,
}: {
  kind: 'suspended' | 'banned'
  endsAt: string | null
}) {
  const navigate = useNavigate()
  const signOut = useMockSessionStore((state) => state.signOut)
  const banned = kind === 'banned'

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-5 text-foreground">
      <div className="flex w-[440px] max-w-full flex-col items-center text-center">
        <h1 className="text-[18px] leading-[26px] font-medium text-foreground">
          {banned ? 'Account restricted' : 'Account suspended'}
        </h1>
        <p className="mt-2 text-[13px] leading-[19px] text-foreground-secondary">
          {banned
            ? 'You no longer have access to Specenter.'
            : endsAt
              ? `Your access to Specenter has been temporarily restricted. Suspension ends: ${formatAdminDate(endsAt)}.`
              : 'Your access to Specenter has been temporarily restricted.'}
        </p>
        <div className="mt-4 flex items-center gap-2">
          <Link
            to="/contact"
            className="inline-flex h-8 items-center rounded-[6px] border border-border bg-surface px-3 text-[12px] leading-[16px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Contact support
          </Link>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              signOut()
              void navigate({ to: '/login', replace: true })
            }}
          >
            Log out
          </Button>
        </div>
      </div>
    </div>
  )
}
