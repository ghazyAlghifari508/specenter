import type { ReactNode } from 'react'
import { GenerationStateScreen } from '@/components/brand'
import { useAccountRestrictionQuery } from '../hooks/use-account-restriction'
import { AccountRestrictedScreen } from './account-restricted-screen'

/**
 * User-application restriction gate. Reads the signed-in account's persisted
 * restriction from the canonical server read model.
 *
 * This is a presentation gate only: restricted accounts are still rejected by
 * server-side enforcement on every protected mutation. A read failure
 * therefore fails open here instead of locking an account out of the ordinary
 * application on a transient error.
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
    return <GenerationStateScreen label="Checking your account" />
  }

  if (query.data) {
    return <AccountRestrictedScreen kind={query.data.kind} endsAt={query.data.endsAt} />
  }

  return <>{children}</>
}
