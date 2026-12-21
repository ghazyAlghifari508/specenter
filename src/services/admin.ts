import type {
  AdminAuditFilter,
  AdminAuditPage,
  AdminOperationDetail,
  AdminOperationFilter,
  AdminOperationsPage,
  AdminOverviewPeriod,
  AdminOverviewSnapshot,
  AdminSystemHealthSnapshot,
  AdminPackageInput,
  AdminPackageSummary,
  AdminPlanInput,
  AdminPlanSummary,
  AdminRestriction,
  AdminSubscriptionDetail,
  AdminSubscriptionFilter,
  AdminSubscriptionPage,
  AdminTransactionDetail,
  AdminTransactionFilter,
  AdminTransactionPage,
  AdminUserDetail,
  AdminUserFilter,
  AdminUserPage,
  BanAccountInput,
  ChangeSubscriptionPlanInput,
  CorrectUsageInput,
  ExtendSubscriptionInput,
  GrantSubscriptionInput,
  RestoreAccountInput,
  RevokeSubscriptionInput,
  SuspendAccountInput,
} from '@/features/admin/domain/admin-schema'

/**
 * Administrative data boundary for the frontend prototype.
 *
 * Administrative reads and mutations are separate from account-scoped user
 * services: they operate on synthetic platform projections, never another real
 * account's records. This is not a production authorization or data boundary;
 * the mock service trusts the verified access boundary for its admin identity.
 */

export type AdminReadFailure = 'unavailable' | 'not-found' | 'forbidden'

export class AdminReadError extends Error {
  readonly failure: AdminReadFailure

  constructor(failure: AdminReadFailure, message = "Couldn't load administrative data.") {
    super(message)
    this.name = 'AdminReadError'
    this.failure = failure
  }
}

export type AdminMutationFailure =
  | 'not-found'
  | 'invalid'
  | 'storage'
  | 'forbidden'
  | 'stale'
  | 'conflict'
  | 'unsupported'
  | 'unavailable'

export class AdminMutationError extends Error {
  readonly failure: AdminMutationFailure
  readonly field?: string

  constructor(failure: AdminMutationFailure, message: string, options?: { field?: string }) {
    super(message)
    this.name = 'AdminMutationError'
    this.failure = failure
    this.field = options?.field
  }
}

export interface GetAdminOverviewRequest {
  /** Current administrative mock identity; scopes stale-result protection. */
  accountId: string
  period: AdminOverviewPeriod
  /** Test seam only; the UI never overrides the configured outcome. */
  delayMs?: number
  /** Test seam only; the UI never overrides the configured outcome. */
  outcomeOverride?: 'success' | 'unavailable' | 'empty'
}

interface AdminIdentityRequest {
  adminAccountId: string
  delayMs?: number
}

export interface ListAdminUsersRequest extends AdminIdentityRequest {
  filter: AdminUserFilter
  page: number
  pageSize: number
}

export interface ListAdminSubscriptionsRequest extends AdminIdentityRequest {
  filter: AdminSubscriptionFilter
  page: number
  pageSize: number
}

export interface GetAdminUserRequest extends AdminIdentityRequest {
  userId: string
}

export interface GetAdminSubscriptionRequest extends AdminIdentityRequest {
  subscriptionId: string
}

export interface GetAccountRestrictionRequest {
  accountId: string
  delayMs?: number
}

export interface SuspendAccountRequest extends AdminIdentityRequest {
  input: SuspendAccountInput
}
export interface BanAccountRequest extends AdminIdentityRequest {
  input: BanAccountInput
}
export interface RestoreAccountRequest extends AdminIdentityRequest {
  input: RestoreAccountInput
}
export interface GrantSubscriptionRequest extends AdminIdentityRequest {
  input: GrantSubscriptionInput
}
export interface ChangeSubscriptionPlanRequest extends AdminIdentityRequest {
  input: ChangeSubscriptionPlanInput
}
export interface ExtendSubscriptionRequest extends AdminIdentityRequest {
  input: ExtendSubscriptionInput
}
export interface CorrectUsageRequest extends AdminIdentityRequest {
  input: CorrectUsageInput
}
export interface RevokeSubscriptionRequest extends AdminIdentityRequest {
  input: RevokeSubscriptionInput
}

export interface ListAdminTransactionsRequest extends AdminIdentityRequest {
  filter: AdminTransactionFilter
  page: number
  pageSize: number
}
export interface GetAdminTransactionRequest extends AdminIdentityRequest {
  transactionId: string
}
export interface VerifyPaymentStatusRequest extends AdminIdentityRequest {
  transactionId: string
}
export interface RetryActivationRequest extends AdminIdentityRequest {
  transactionId: string
}
export interface ListAdminCatalogRequest extends AdminIdentityRequest {}
export interface SaveAdminPlanRequest extends AdminIdentityRequest {
  input: AdminPlanInput
}
export interface ArchiveAdminPlanRequest extends AdminIdentityRequest {
  planId: string
}
export interface SaveAdminPackageRequest extends AdminIdentityRequest {
  input: AdminPackageInput
}
export interface ArchiveAdminPackageRequest extends AdminIdentityRequest {
  packageId: string
}
export interface ListAdminOperationsRequest extends AdminIdentityRequest {
  filter: AdminOperationFilter
  cursor: string | null
  pageSize: number
}
export interface GetAdminOperationRequest extends AdminIdentityRequest {
  operationId: string
}
export interface RetryAdminOperationRequest extends AdminIdentityRequest {
  operationId: string
}
export interface ReviewOperationUsageRequest extends AdminIdentityRequest {
  operationId: string
}
export interface GetSystemHealthRequest extends AdminIdentityRequest {
  cursor: string | null
  pageSize: number
}
export interface ListAdminAuditRequest extends AdminIdentityRequest {
  filter: AdminAuditFilter
  cursor: string | null
  pageSize: number
}

export interface AdminService {
  getOverview: (request: GetAdminOverviewRequest) => Promise<AdminOverviewSnapshot>
  listUsers: (request: ListAdminUsersRequest) => Promise<AdminUserPage>
  getUser: (request: GetAdminUserRequest) => Promise<AdminUserDetail>
  listSubscriptions: (request: ListAdminSubscriptionsRequest) => Promise<AdminSubscriptionPage>
  getSubscription: (request: GetAdminSubscriptionRequest) => Promise<AdminSubscriptionDetail>
  getAccountRestriction: (request: GetAccountRestrictionRequest) => Promise<AdminRestriction | null>
  suspendAccount: (request: SuspendAccountRequest) => Promise<AdminUserDetail>
  banAccount: (request: BanAccountRequest) => Promise<AdminUserDetail>
  restoreAccount: (request: RestoreAccountRequest) => Promise<AdminUserDetail>
  grantSubscription: (request: GrantSubscriptionRequest) => Promise<AdminSubscriptionDetail>
  changeSubscriptionPlan: (
    request: ChangeSubscriptionPlanRequest,
  ) => Promise<AdminSubscriptionDetail>
  extendSubscription: (request: ExtendSubscriptionRequest) => Promise<AdminSubscriptionDetail>
  correctMonthlyUsage: (request: CorrectUsageRequest) => Promise<AdminSubscriptionDetail>
  revokeSubscription: (request: RevokeSubscriptionRequest) => Promise<AdminSubscriptionDetail>
  listTransactions: (request: ListAdminTransactionsRequest) => Promise<AdminTransactionPage>
  getTransaction: (request: GetAdminTransactionRequest) => Promise<AdminTransactionDetail>
  verifyPaymentStatus: (request: VerifyPaymentStatusRequest) => Promise<AdminTransactionDetail>
  retryActivation: (request: RetryActivationRequest) => Promise<AdminTransactionDetail>
  listPlans: (request: ListAdminCatalogRequest) => Promise<AdminPlanSummary[]>
  savePlan: (request: SaveAdminPlanRequest) => Promise<AdminPlanSummary>
  archivePlan: (request: ArchiveAdminPlanRequest) => Promise<AdminPlanSummary>
  listPackages: (request: ListAdminCatalogRequest) => Promise<AdminPackageSummary[]>
  savePackage: (request: SaveAdminPackageRequest) => Promise<AdminPackageSummary>
  archivePackage: (request: ArchiveAdminPackageRequest) => Promise<AdminPackageSummary>
  listOperations: (request: ListAdminOperationsRequest) => Promise<AdminOperationsPage>
  getOperation: (request: GetAdminOperationRequest) => Promise<AdminOperationDetail>
  retryOperation: (request: RetryAdminOperationRequest) => Promise<AdminOperationDetail>
  reviewOperationUsage: (request: ReviewOperationUsageRequest) => Promise<AdminOperationDetail>
  getSystemHealth: (request: GetSystemHealthRequest) => Promise<AdminSystemHealthSnapshot>
  listAuditEntries: (request: ListAdminAuditRequest) => Promise<AdminAuditPage>
}
