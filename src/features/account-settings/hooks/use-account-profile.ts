import { useQuery } from '@tanstack/react-query'
import { AccountUnavailableError, type AccountService } from '@/services/account'
import { serverAccountService } from '@/services/account-client'

export const accountProfileQueryKey = (accountId: string) => ['account-profile', accountId] as const

/**
 * Reads the authenticated account profile from the server.
 *
 * Identity is the validated session on the server; `accountId` only scopes the
 * cache key. A caller cannot request another account's profile by changing it.
 */
export function useAccountProfileQuery(
  accountId: string | null | undefined,
  accountService: AccountService = serverAccountService,
) {
  return useQuery({
    queryKey: accountProfileQueryKey(accountId ?? 'anonymous'),
    enabled: Boolean(accountId),
    queryFn: async () => {
      if (!accountId) {
        throw new AccountUnavailableError('missing-session')
      }
      return accountService.getProfile({ accountId })
    },
    staleTime: 0,
    gcTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
