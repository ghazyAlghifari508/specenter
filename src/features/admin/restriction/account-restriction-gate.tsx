import type { ReactNode } from 'react'
import { GenerationStateScreen } from '@/components/brand'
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
    return <GenerationStateScreen label="Checking your account" />
  }

  if (query.data) {
    return <AccountRestrictedScreen kind={query.data.kind} endsAt={query.data.endsAt} />
  }

  return <>{children}</>
}
