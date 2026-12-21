import type {
  AdminAuditPage,
  AdminOperationDetail,
  AdminOperationsPage,
  AdminOverviewSnapshot,
  AdminPackageSummary,
  AdminPlanSummary,
  AdminRestriction,
  AdminSubscriptionDetail,
  AdminSubscriptionPage,
  AdminSystemHealthSnapshot,
  AdminTransactionDetail,
  AdminTransactionPage,
  AdminUserDetail,
  AdminUserPage,
} from '@/features/admin/domain/admin-schema'
import type { AdminErrorCode, AdminTransportResult } from '@/schemas/admin'
import {
  AdminMutationError,
  AdminReadError,
  type AdminMutationFailure,
  type AdminReadFailure,
  type AdminService,
} from '@/services/admin'
import {
  archiveAdminPackageFn,
  archiveAdminPlanFn,
  banAccountFn,
  changeSubscriptionPlanFn,
  correctMonthlyUsageFn,
  extendSubscriptionFn,
  getAccountRestrictionFn,
  getAdminOperationFn,
  getAdminOverviewFn,
  getAdminSubscriptionFn,
  getAdminTransactionFn,
  getAdminUserFn,
  getSystemHealthFn,
  grantSubscriptionFn,
  listAdminAuditFn,
  listAdminOperationsFn,
  listAdminPackagesFn,
  listAdminPlansFn,
  listAdminSubscriptionsFn,
  listAdminTransactionsFn,
  listAdminUsersFn,
  restoreAccountFn,
  retryActivationFn,
  retryAdminOperationFn,
  reviewAdminOperationUsageFn,
  revokeSubscriptionFn,
  saveAdminPackageFn,
  saveAdminPlanFn,
  suspendAccountFn,
  verifyPaymentStatusFn,
} from '@/services/admin-functions'

/**
 * Canonical AdminService backed by authenticated server functions.
 *
 * Browser-supplied administrator identity fields are intentionally not sent:
 * the server derives the administrator from the session and database on every
 * request. Legacy prototype identity fields remain in the interface only for
 * consumer compatibility.
 */

function readFailure(code: AdminErrorCode): AdminReadFailure {
  if (code === 'not-found') return 'not-found'
  if (code === 'unauthenticated' || code === 'forbidden' || code === 'restricted') {
    return 'forbidden'
  }
  return 'unavailable'
}

function unwrapRead<T>(result: AdminTransportResult<T>): T {
  if (result.ok) return result.data
  throw new AdminReadError(readFailure(result.code), result.message)
}

function mutationFailure(code: AdminErrorCode): AdminMutationFailure {
  switch (code) {
    case 'not-found':
      return 'not-found'
    case 'invalid':
      return 'invalid'
    case 'forbidden':
    case 'unauthenticated':
    case 'restricted':
      return 'forbidden'
    case 'stale':
      return 'stale'
    case 'conflict':
      return 'conflict'
    case 'unsupported':
    case 'unconfigured-commercial-policy':
      return 'unsupported'
    case 'unavailable':
    case 'provider-unavailable':
    case 'reconciliation-unavailable':
      return 'unavailable'
  }
}

function unwrapMutation<T>(result: AdminTransportResult<T>): T {
  if (result.ok) return result.data
  throw new AdminMutationError(mutationFailure(result.code), result.message)
}

async function loadUserDetail(accountId: string): Promise<AdminUserDetail> {
  return unwrapRead(await getAdminUserFn({ data: { userId: accountId } }))
}

export function createServerAdminService(): AdminService {
  return {
    async getOverview(request): Promise<AdminOverviewSnapshot> {
      return unwrapRead(await getAdminOverviewFn({ data: { period: request.period } }))
    },

    async listUsers(request): Promise<AdminUserPage> {
      return unwrapRead(
        await listAdminUsersFn({
          data: { filter: request.filter, page: request.page, pageSize: request.pageSize },
        }),
      )
    },

    async getUser(request): Promise<AdminUserDetail> {
      return loadUserDetail(request.userId)
    },

    async listSubscriptions(request): Promise<AdminSubscriptionPage> {
      return unwrapRead(
        await listAdminSubscriptionsFn({
          data: { filter: request.filter, page: request.page, pageSize: request.pageSize },
        }),
      )
    },

    async getSubscription(request): Promise<AdminSubscriptionDetail> {
      return unwrapRead(
        await getAdminSubscriptionFn({ data: { subscriptionId: request.subscriptionId } }),
      )
    },

    async getAccountRestriction(request): Promise<AdminRestriction | null> {
      return unwrapRead(await getAccountRestrictionFn({ data: { accountId: request.accountId } }))
    },

    async suspendAccount(request): Promise<AdminUserDetail> {
      unwrapMutation(await suspendAccountFn({ data: { input: request.input } }))
      return loadUserDetail(request.input.accountId)
    },

    async banAccount(request): Promise<AdminUserDetail> {
      unwrapMutation(await banAccountFn({ data: { input: request.input } }))
      return loadUserDetail(request.input.accountId)
    },

    async restoreAccount(request): Promise<AdminUserDetail> {
      unwrapMutation(await restoreAccountFn({ data: { input: request.input } }))
      return loadUserDetail(request.input.accountId)
    },

    async grantSubscription(): Promise<AdminSubscriptionDetail> {
      unwrapMutation(await grantSubscriptionFn({ data: {} }))
      throw new AdminMutationError('unsupported', 'Subscription grants are unavailable.')
    },

    async changeSubscriptionPlan(): Promise<AdminSubscriptionDetail> {
      unwrapMutation(await changeSubscriptionPlanFn({ data: {} }))
      throw new AdminMutationError('unsupported', 'Plan changes are unavailable.')
    },

    async extendSubscription(): Promise<AdminSubscriptionDetail> {
      unwrapMutation(await extendSubscriptionFn({ data: {} }))
      throw new AdminMutationError('unsupported', 'Subscription extensions are unavailable.')
    },

    async correctMonthlyUsage(): Promise<AdminSubscriptionDetail> {
      unwrapMutation(await correctMonthlyUsageFn({ data: {} }))
      throw new AdminMutationError('unsupported', 'Usage correction is unavailable.')
    },

    async revokeSubscription(): Promise<AdminSubscriptionDetail> {
      unwrapMutation(await revokeSubscriptionFn({ data: {} }))
      throw new AdminMutationError('unsupported', 'Subscription revocation is unavailable.')
    },

    async listTransactions(request): Promise<AdminTransactionPage> {
      return unwrapRead(
        await listAdminTransactionsFn({
          data: { filter: request.filter, page: request.page, pageSize: request.pageSize },
        }),
      )
    },

    async getTransaction(request): Promise<AdminTransactionDetail> {
      return unwrapRead(
        await getAdminTransactionFn({ data: { transactionId: request.transactionId } }),
      )
    },

    async verifyPaymentStatus(request): Promise<AdminTransactionDetail> {
      return unwrapMutation(
        await verifyPaymentStatusFn({ data: { transactionId: request.transactionId } }),
      )
    },

    async retryActivation(request): Promise<AdminTransactionDetail> {
      return unwrapMutation(
        await retryActivationFn({ data: { transactionId: request.transactionId } }),
      )
    },

    async listPlans(): Promise<AdminPlanSummary[]> {
      return unwrapRead(await listAdminPlansFn())
    },

    async savePlan(): Promise<AdminPlanSummary> {
      unwrapMutation(await saveAdminPlanFn({ data: {} }))
      throw new AdminMutationError('unsupported', 'Plan editing is unavailable.')
    },

    async archivePlan(): Promise<AdminPlanSummary> {
      unwrapMutation(await archiveAdminPlanFn({ data: {} }))
      throw new AdminMutationError('unsupported', 'Plan archiving is unavailable.')
    },

    async listPackages(): Promise<AdminPackageSummary[]> {
      return unwrapRead(await listAdminPackagesFn())
    },

    async savePackage(): Promise<AdminPackageSummary> {
      unwrapMutation(await saveAdminPackageFn({ data: {} }))
      throw new AdminMutationError('unsupported', 'Package editing is unavailable.')
    },

    async archivePackage(): Promise<AdminPackageSummary> {
      unwrapMutation(await archiveAdminPackageFn({ data: {} }))
      throw new AdminMutationError('unsupported', 'Package archiving is unavailable.')
    },

    async listOperations(request): Promise<AdminOperationsPage> {
      return unwrapRead(
        await listAdminOperationsFn({
          data: {
            filter: request.filter,
            cursor: request.cursor,
            pageSize: request.pageSize,
          },
        }),
      )
    },

    async getOperation(request): Promise<AdminOperationDetail> {
      return unwrapRead(
        await getAdminOperationFn({ data: { operationId: request.operationId } }),
      )
    },

    async retryOperation(request): Promise<AdminOperationDetail> {
      return unwrapMutation(
        await retryAdminOperationFn({ data: { operationId: request.operationId } }),
      )
    },

    async reviewOperationUsage(request): Promise<AdminOperationDetail> {
      return unwrapMutation(
        await reviewAdminOperationUsageFn({ data: { operationId: request.operationId } }),
      )
    },

    async getSystemHealth(request): Promise<AdminSystemHealthSnapshot> {
      return unwrapRead(
        await getSystemHealthFn({ data: { cursor: request.cursor, pageSize: request.pageSize } }),
      )
    },

    async listAuditEntries(request): Promise<AdminAuditPage> {
      return unwrapRead(
        await listAdminAuditFn({
          data: {
            filter: request.filter,
            cursor: request.cursor,
            pageSize: request.pageSize,
          },
        }),
      )
    },
  }
}

/** Production administrative service. Never falls back to mock data. */
export const adminService: AdminService = createServerAdminService()
