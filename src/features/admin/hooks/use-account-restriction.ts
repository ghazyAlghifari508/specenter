import { useQuery } from '@tanstack/react-query'
import { readStoredAccountRestriction } from '@/services/mock/admin-store'

export const accountRestrictionQueryKey = (accountId: string) =>
  ['admin', 'restriction', accountId] as const

/**
 * Reads the signed-in account's persisted restriction for the user-application
 * gate without loading the administrative fixture graph. Failures fail open
 * rather than locking the account out of the ordinary application.
 */
export function useAccountRestrictionQuery(accountId: string | null | undefined) {
  return useQuery({
    queryKey: accountRestrictionQueryKey(accountId ?? 'anonymous'),
    queryFn: () => readStoredAccountRestriction(accountId ?? ''),
    enabled: Boolean(accountId),
    retry: false,
    staleTime: 5_000,
  })
}
