import { useQuery } from '@tanstack/react-query'
import type { AccountProfile } from '@/schemas/account'
import { mockAccountService } from '@/services/mock/account'
import type { AccountService } from '@/services/account'

export const accountProfileQueryKey = (accountId: string) => ['account-profile', accountId] as const

export function useAccountProfileQuery(
  accountId: string | null | undefined,
  accountService: AccountService = mockAccountService,
) {
  return useQuery<AccountProfile, Error>({
    queryKey: accountProfileQueryKey(accountId ?? 'anonymous'),
    enabled: Boolean(accountId),
    queryFn: () => {
      if (!accountId) {
        return Promise.reject(new Error('missing-account-id'))
      }
      return accountService.getProfile({ accountId })
    },
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
