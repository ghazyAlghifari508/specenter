import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { useAccountRestrictionQuery } from '../hooks/use-account-restriction'
import { AccountRestrictedScreen } from './account-restricted-screen'

/**
 * User-application restriction gate. Reads only the signed-in account's
 * simulated restriction. Read failures fail open so a prototype storage issue
 * cannot lock an account out of the ordinary application.
 */
export function AccountRestrictionGate({
  accountId,
  children,
}: {
  accountId: string | null
  children: ReactNode
}) {
  const query = useAccountRestrictionQuery(accountId)

  if (!accountId || query.isError) {
    return <>{children}</>
  }

  if (query.isPending) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-5 text-foreground-secondary">
        <div className="flex items-center gap-2.5 text-[14px]">
          <Loader2 className="size-4 motion-safe:animate-spin text-accent" aria-hidden="true" />
          <span>Checking account access...</span>
        </div>
      </div>
    )
  }

  if (query.data) {
    return <AccountRestrictedScreen kind={query.data.kind} endsAt={query.data.endsAt} />
  }

  return <>{children}</>
}
