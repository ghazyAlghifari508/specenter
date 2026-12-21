import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AccountBillingRecord, BillingPlanId } from '@/features/billing/domain/billing-schema'
import type { CheckoutIntent } from '@/features/billing/domain/checkout-intent'
import type { BillingService } from '@/services/billing'
import { serverBillingService } from '@/services/billing-client'

export const billingQueryKeys = {
  all: ['billing'] as const,
  detail: (accountId: string) => ['billing', accountId, 'detail'] as const,
  history: (accountId: string) => ['billing', accountId, 'history'] as const,
}

export function useBillingQuery(
  accountId: string | null | undefined,
  billingService: BillingService = serverBillingService,
) {
  return useQuery<AccountBillingRecord, Error>({
    queryKey: billingQueryKeys.detail(accountId ?? 'anonymous'),
    enabled: Boolean(accountId),
    queryFn: () => {
      if (!accountId) {
        return Promise.reject(new Error('missing-account-id'))
      }
      return billingService.getBilling({ accountId })
    },
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}

export function useBillingHistoryQuery(
  accountId: string | null | undefined,
  billingService: BillingService = serverBillingService,
) {
  return useQuery<AccountBillingRecord['transactions'], Error>({
    queryKey: billingQueryKeys.history(accountId ?? 'anonymous'),
    enabled: Boolean(accountId),
    queryFn: () => {
      if (!accountId) {
        return Promise.reject(new Error('missing-account-id'))
      }
      return billingService.listTransactions({ accountId })
    },
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}

function useBillingMutationCache(accountId: string) {
  const queryClient = useQueryClient()
  return (record: AccountBillingRecord) => {
    queryClient.setQueryData(billingQueryKeys.detail(accountId), record)
    queryClient.setQueryData(billingQueryKeys.history(accountId), record.transactions)
  }
}

export function useCancelSubscriptionMutation(
  accountId: string,
  billingService: BillingService = serverBillingService,
) {
  const applyRecord = useBillingMutationCache(accountId)
  return useMutation({
    mutationFn: (expectedRevision: number) =>
      billingService.cancelSubscription({ accountId, expectedRevision }),
    onSuccess: applyRecord,
  })
}

export function useResumeSubscriptionMutation(
  accountId: string,
  billingService: BillingService = serverBillingService,
) {
  const applyRecord = useBillingMutationCache(accountId)
  return useMutation({
    mutationFn: (expectedRevision: number) =>
      billingService.resumeSubscription({ accountId, expectedRevision }),
    onSuccess: applyRecord,
  })
}

export function useCreateCheckoutPaymentMutation(
  accountId: string,
  billingService: BillingService = serverBillingService,
) {
  const applyRecord = useBillingMutationCache(accountId)
  return useMutation({
    mutationFn: (intent: CheckoutIntent) =>
      billingService.createCheckoutPayment({ accountId, intent }),
    onSuccess: (result) => applyRecord(result.billing),
  })
}

export function useCheckPaymentStatusMutation(
  accountId: string,
  billingService: BillingService = serverBillingService,
) {
  const applyRecord = useBillingMutationCache(accountId)
  return useMutation({
    mutationFn: (paymentId: string) => billingService.checkPaymentStatus({ accountId, paymentId }),
    onSuccess: applyRecord,
  })
}

export function useFulfillPaymentMutation(
  accountId: string,
  billingService: BillingService = serverBillingService,
) {
  const applyRecord = useBillingMutationCache(accountId)
  return useMutation({
    mutationFn: (paymentId: string) => billingService.fulfillPayment({ accountId, paymentId }),
    onSuccess: applyRecord,
  })
}

export function useUpdatePaymentMethodMutation(
  accountId: string,
  billingService: BillingService = serverBillingService,
) {
  const applyRecord = useBillingMutationCache(accountId)
  return useMutation({
    mutationFn: () => billingService.updatePaymentMethod({ accountId }),
    onSuccess: applyRecord,
  })
}

export function useSchedulePlanChangeMutation(
  accountId: string,
  billingService: BillingService = serverBillingService,
) {
  const applyRecord = useBillingMutationCache(accountId)
  return useMutation({
    mutationFn: (input: { targetPlanId: BillingPlanId; expectedRevision: number }) =>
      billingService.schedulePlanChange({
        accountId,
        targetPlanId: input.targetPlanId,
        expectedRevision: input.expectedRevision,
      }),
    onSuccess: applyRecord,
  })
}
