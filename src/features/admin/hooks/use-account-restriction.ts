import { useQuery } from '@tanstack/react-query'
import { fetchAccountRestrictionFn } from '@/services/auth-functions'

export const accountRestrictionQueryKey = (accountId: string) =>
  ['admin', 'restriction', accountId] as const

/**
 * Reads the signed-in account's effective restriction from the canonical
 * server boundary for the user-application gate. The account id only scopes
 * the client cache key; the server derives the actual target from the session.
 *
 * Failures fail open for presentation only: every protected server operation
 * independently enforces the restriction, so a transient read error cannot
 * grant access.
 */
export function useAccountRestrictionQuery(accountId: string | null | undefined) {
  return useQuery({
    queryKey: accountRestrictionQueryKey(accountId ?? 'anonymous'),
    queryFn: () => fetchAccountRestrictionFn(),
    enabled: Boolean(accountId),
    retry: false,
    staleTime: 5_000,
  })
}
