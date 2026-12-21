import { z } from 'zod'
import {
  BillingIntervalSchema,
  BillingPlanIdSchema,
  FulfillmentStatusSchema,
  MoneySchema,
  SubscriptionLifecycleSchema,
  TransactionStatusSchema,
} from '@/features/billing/domain/billing-schema'
import { EffectiveSubscriptionSchema } from '@/schemas/billing'

/**
 * Administrative domain contracts for F21-F24.
 *
 * These records are synthetic prototype projections only. They are not
 * production data-access types and never contain real account records.
 */

export const AdminOverviewPeriodSchema = z.enum(['this-month', 'last-month', 'last-3-months'])
export type AdminOverviewPeriod = z.infer<typeof AdminOverviewPeriodSchema>

/** One demonstration reporting currency for synthetic aggregation. */
export const ADMIN_REPORTING_CURRENCY = 'USD'

/** Deterministic administrative fixture clock shared by reads and the gate. */
export const ADMIN_FIXTURE_NOW = '2026-11-30T12:00:00.000Z'

export const ADMIN_OVERVIEW_PERIOD_LABELS: Record<AdminOverviewPeriod, string> = {
  'this-month': 'This month',
  'last-month': 'Last month',
  'last-3-months': 'Last 3 months',
}

const ADMIN_MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

export function adminMonthLabel(monthKey: string): string {
  return ADMIN_MONTH_LABELS[Number(monthKey.slice(5, 7)) - 1] ?? monthKey
}

export const AdminTransactionKindSchema = z.enum([
  'subscription-purchase',
  'subscription-renewal',
  'upgrade',
  'extra-usage',
])
export type AdminTransactionKind = z.infer<typeof AdminTransactionKindSchema>

/** Account-level restriction state, independent of the subscription lifecycle. */
export const AdminAccountStatusSchema = z.enum(['active', 'suspended', 'banned'])
export type AdminAccountStatus = z.infer<typeof AdminAccountStatusSchema>

export const AdminRestrictionSchema = z.object({
  accountId: z.string().min(1),
  kind: z.enum(['suspended', 'banned']),
  reason: z.string().min(1),
  /** Suspension end; null for an indefinite (banned) restriction. */
  endsAt: z.string().min(1).nullable(),
  createdAt: z.string().min(1),
  createdBy: z.string().min(1),
})
export type AdminRestriction = z.infer<typeof AdminRestrictionSchema>

export const AdminUserRecordSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  displayName: z.string().min(1),
  email: z.string().min(1),
  signInProvider: z.enum(['google', 'github']).nullable(),
  registeredAt: z.string().min(1),
  planId: BillingPlanIdSchema,
  subscriptionStatus: SubscriptionLifecycleSchema,
  subscriptionInterval: BillingIntervalSchema.nullable(),
  subscriptionStartedAt: z.string().nullable(),
  subscriptionEndsAt: z.string().nullable(),
  monthlyUsagePercent: z.number().int().min(0).max(100).nullable(),
  /** Seed restriction; persisted administrator actions take precedence. */
  restriction: AdminRestrictionSchema.nullable(),
})
export type AdminUserRecord = z.infer<typeof AdminUserRecordSchema>

export const AdminTransactionRecordSchema = z.object({
  id: z.string().min(1),
  displayId: z.string().min(1),
  providerReference: z.string().min(1),
  packageId: z.string().min(1).nullable(),
  accountId: z.string().min(1),
  userDisplayName: z.string().min(1),
  description: z.string().min(1),
  planId: BillingPlanIdSchema.nullable(),
  amount: MoneySchema,
  status: TransactionStatusSchema,
  fulfillmentStatus: FulfillmentStatusSchema,
  kind: AdminTransactionKindSchema,
  occurredAt: z.string().min(1),
  confirmedAt: z.string().min(1).nullable(),
})
export type AdminTransactionRecord = z.infer<typeof AdminTransactionRecordSchema>

export const AdminCatalogAvailabilitySchema = z.enum(['published', 'draft', 'archived'])
export type AdminCatalogAvailability = z.infer<typeof AdminCatalogAvailabilitySchema>

export const AdminPlanEntrySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  monthlyPrice: MoneySchema,
  /** Null when the commercial allowance is unconfigured (never zero-as-unlimited). */
  monthlyAllowance: z.number().int().nonnegative().nullable(),
  extraUsageEnabled: z.boolean(),
  availability: AdminCatalogAvailabilitySchema,
  displayOrder: z.number().int().nonnegative(),
  updatedAt: z.string().min(1),
})
export type AdminPlanEntry = z.infer<typeof AdminPlanEntrySchema>

export const AdminPackageEntrySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  quantity: z.number().int().positive(),
  price: MoneySchema,
  eligiblePlanIds: z.array(BillingPlanIdSchema).min(1),
  availability: AdminCatalogAvailabilitySchema,
  displayOrder: z.number().int().nonnegative(),
  updatedAt: z.string().min(1),
})
export type AdminPackageEntry = z.infer<typeof AdminPackageEntrySchema>

export const AdminAiOperationStatusSchema = z.enum([
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancellation-requested',
  'cancelled',
])
export type AdminAiOperationStatus = z.infer<typeof AdminAiOperationStatusSchema>

export const AdminOperationUsageAccountingSchema = z.enum([
  'applied',
  'requires-review',
  'unconfigured',
])
export type AdminOperationUsageAccounting = z.infer<typeof AdminOperationUsageAccountingSchema>

export const AdminAiOperationRecordSchema = z.object({
  id: z.string().min(1),
  displayId: z.string().min(1),
  accountId: z.string().min(1),
  operation: z.string().min(1),
  provider: z.string().min(1),
  status: AdminAiOperationStatusSchema,
  durationSeconds: z.number().int().nonnegative(),
  errorCategory: z.string().min(1).nullable(),
  usageAccounting: AdminOperationUsageAccountingSchema,
  failureResolved: z.boolean(),
  retriedAt: z.string().min(1).nullable(),
  occurredAt: z.string().min(1),
})
export type AdminAiOperationRecord = z.infer<typeof AdminAiOperationRecordSchema>

export const AdminCliSyncIssueSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  state: z.enum(['unresolved', 'resolved']),
  occurredAt: z.string().min(1),
})
export type AdminCliSyncIssue = z.infer<typeof AdminCliSyncIssueSchema>

export const AdminIncidentStatusSchema = z.enum(['investigating', 'monitoring', 'resolved'])
export type AdminIncidentStatus = z.infer<typeof AdminIncidentStatusSchema>

export const AdminIncidentRecordSchema = z.object({
  id: z.string().min(1),
  service: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  startedAt: z.string().min(1),
  status: AdminIncidentStatusSchema,
})
export type AdminIncidentRecord = z.infer<typeof AdminIncidentRecordSchema>

export const AdminAuditResultSchema = z.enum(['success', 'failure'])
export type AdminAuditResult = z.infer<typeof AdminAuditResultSchema>

export const AdminAuditEntrySchema = z.object({
  id: z.string().min(1),
  action: z.string().min(1),
  target: z.string().min(1),
  performedBy: z.string().min(1),
  occurredAt: z.string().min(1),
  result: AdminAuditResultSchema,
  detail: z.string().min(1),
})
export type AdminAuditEntry = z.infer<typeof AdminAuditEntrySchema>

export const AdminSubscriptionSourceSchema = z.enum(['paid', 'free', 'granted'])
export type AdminSubscriptionSource = z.infer<typeof AdminSubscriptionSourceSchema>

/**
 * Commercial usage projection for administration. `unconfigured` means no
 * approved allowance exists; it is never rendered as unlimited or as zero.
 */
export const AdminCommercialUsageSchema = z.object({
  status: z.enum(['available', 'unconfigured', 'inactive']),
  allowance: z.number().int().nonnegative().nullable(),
  consumed: z.number().int().nonnegative(),
  reserved: z.number().int().nonnegative(),
  periodStart: z.string().nullable(),
  periodEnd: z.string().nullable(),
  policyVersion: z.string().nullable(),
})
export type AdminCommercialUsage = z.infer<typeof AdminCommercialUsageSchema>

/** Platform subscription record built from canonical P12 state. */
export const AdminSubscriptionRecordSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  userDisplayName: z.string().min(1),
  source: AdminSubscriptionSourceSchema,
  subscription: EffectiveSubscriptionSchema,
  usage: AdminCommercialUsageSchema,
  linkedTransactionId: z.string().min(1).nullable(),
  updatedAt: z.string().min(1),
})
export type AdminSubscriptionRecord = z.infer<typeof AdminSubscriptionRecordSchema>

export const AdminAccountEventTypeSchema = z.enum([
  'registered',
  'signed-in',
  'subscribed',
  'renewed',
  'suspended',
  'banned',
  'restored',
  'granted',
  'extended',
  'usage-corrected',
  'revoked',
  'plan-changed',
  'payment-verified',
  'activation-recovered',
  'operation-retried',
  'usage-reviewed',
  'plan-configured',
  'package-configured',
  'administrative-action',
])
export type AdminAccountEventType = z.infer<typeof AdminAccountEventTypeSchema>

export const AdminAccountEventSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  type: AdminAccountEventTypeSchema,
  summary: z.string().min(1),
  reason: z.string().min(1).nullable(),
  actor: z.enum(['system', 'administrator']),
  occurredAt: z.string().min(1),
})
export type AdminAccountEvent = z.infer<typeof AdminAccountEventSchema>

export const AdminDatasetSchema = z.object({
  fixtureNow: z.string().min(1),
  users: z.array(AdminUserRecordSchema),
  subscriptions: z.array(AdminSubscriptionRecordSchema),
  transactions: z.array(AdminTransactionRecordSchema),
  aiOperations: z.array(AdminAiOperationRecordSchema),
  cliSyncIssues: z.array(AdminCliSyncIssueSchema),
  plans: z.array(AdminPlanEntrySchema),
  packages: z.array(AdminPackageEntrySchema),
  incidents: z.array(AdminIncidentRecordSchema),
  auditEntries: z.array(AdminAuditEntrySchema),
})
export type AdminDataset = z.infer<typeof AdminDatasetSchema>

// --- Overview read models -------------------------------------------------

export const AdminAttentionSummarySchema = z.object({
  pendingPayments: z.number().int().nonnegative(),
  failedGenerations: z.number().int().nonnegative(),
  /** Null when the capability does not exist yet (CLI integration deferred). */
  cliSyncFailures: z.number().int().nonnegative().nullable(),
  subscriptionsEnding: z.number().int().nonnegative(),
})
export type AdminAttentionSummary = z.infer<typeof AdminAttentionSummarySchema>

export const AdminTransactionSummarySchema = z.object({
  id: z.string().min(1),
  displayId: z.string().min(1),
  accountId: z.string().min(1),
  userDisplayName: z.string().min(1),
  description: z.string().min(1),
  amount: MoneySchema,
  status: TransactionStatusSchema,
  occurredAt: z.string().min(1),
})
export type AdminTransactionSummary = z.infer<typeof AdminTransactionSummarySchema>

export const AdminRevenueBucketSchema = z.object({
  monthKey: z.string().regex(/^\d{4}-\d{2}$/),
  label: z.string().min(1),
  amount: MoneySchema,
})
export type AdminRevenueBucket = z.infer<typeof AdminRevenueBucketSchema>

export const AdminOverviewSnapshotSchema = z.object({
  accountId: z.string().min(1),
  period: AdminOverviewPeriodSchema,
  fixtureNow: z.string().min(1),
  totalUsers: z.number().int().nonnegative(),
  activePaidSubscribers: z.number().int().nonnegative(),
  revenue: MoneySchema.nullable(),
  newUsers: z.number().int().nonnegative(),
  revenueSeries: z.array(AdminRevenueBucketSchema),
  attention: AdminAttentionSummarySchema,
  recentTransactions: z.array(AdminTransactionSummarySchema),
  platformEmpty: z.boolean(),
  simulated: z.boolean(),
})
export type AdminOverviewSnapshot = z.infer<typeof AdminOverviewSnapshotSchema>

// --- Management read models (F22) ----------------------------------------

export const AdminUserSummarySchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  displayName: z.string().min(1),
  email: z.string().min(1),
  signInProvider: z.enum(['google', 'github']).nullable(),
  planId: BillingPlanIdSchema,
  subscriptionStatus: SubscriptionLifecycleSchema,
  registeredAt: z.string().min(1),
  monthlyUsagePercent: z.number().int().min(0).max(100).nullable(),
  /** Non-deleted projects owned by the account. */
  projectCount: z.number().int().nonnegative(),
  accountStatus: AdminAccountStatusSchema,
})
export type AdminUserSummary = z.infer<typeof AdminUserSummarySchema>

export const AdminUserPageSchema = z.object({
  rows: z.array(AdminUserSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalPages: z.number().int().positive(),
  firstIndex: z.number().int().nonnegative(),
  lastIndex: z.number().int().nonnegative(),
})
export type AdminUserPage = z.infer<typeof AdminUserPageSchema>

export const AdminUserDetailSchema = z.object({
  user: AdminUserSummarySchema,
  restriction: AdminRestrictionSchema.nullable(),
  subscription: AdminSubscriptionRecordSchema.nullable(),
  events: z.array(AdminAccountEventSchema),
})
export type AdminUserDetail = z.infer<typeof AdminUserDetailSchema>

export const AdminSubscriptionSummarySchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  userDisplayName: z.string().min(1),
  accountStatus: AdminAccountStatusSchema,
  planId: BillingPlanIdSchema,
  billingInterval: BillingIntervalSchema.nullable(),
  source: AdminSubscriptionSourceSchema,
  status: SubscriptionLifecycleSchema,
  periodEnd: z.string().nullable(),
  monthlyUsagePercent: z.number().int().min(0).max(100).nullable(),
  updatedAt: z.string().min(1),
})
export type AdminSubscriptionSummary = z.infer<typeof AdminSubscriptionSummarySchema>

export const AdminSubscriptionPageSchema = z.object({
  rows: z.array(AdminSubscriptionSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalPages: z.number().int().positive(),
  firstIndex: z.number().int().nonnegative(),
  lastIndex: z.number().int().nonnegative(),
})
export type AdminSubscriptionPage = z.infer<typeof AdminSubscriptionPageSchema>

export const AdminSubscriptionDetailSchema = z.object({
  subscription: AdminSubscriptionRecordSchema,
  accountStatus: AdminAccountStatusSchema,
  linkedTransactionDisplayId: z.string().min(1).nullable(),
  events: z.array(AdminAccountEventSchema),
})
export type AdminSubscriptionDetail = z.infer<typeof AdminSubscriptionDetailSchema>

// --- Filters (F22) --------------------------------------------------------

export const AdminUserSortSchema = z.enum(['newest', 'oldest', 'highest-usage'])
export type AdminUserSort = z.infer<typeof AdminUserSortSchema>

export const AdminUserFilterSchema = z.object({
  search: z.string(),
  planId: BillingPlanIdSchema.nullable(),
  accountStatus: AdminAccountStatusSchema.nullable(),
  sort: AdminUserSortSchema,
})
export type AdminUserFilter = z.infer<typeof AdminUserFilterSchema>

export function createDefaultAdminUserFilter(): AdminUserFilter {
  return { search: '', planId: null, accountStatus: null, sort: 'newest' }
}

export const AdminSubscriptionSortSchema = z.enum(['recently-updated', 'period-end', 'usage'])
export type AdminSubscriptionSort = z.infer<typeof AdminSubscriptionSortSchema>

export const AdminExpirationFilterSchema = z.enum(['any', 'next-30-days', 'expired'])
export type AdminExpirationFilter = z.infer<typeof AdminExpirationFilterSchema>

export const AdminSubscriptionFilterSchema = z.object({
  search: z.string(),
  planId: BillingPlanIdSchema.nullable(),
  status: SubscriptionLifecycleSchema.nullable(),
  expiration: AdminExpirationFilterSchema,
  sort: AdminSubscriptionSortSchema,
})
export type AdminSubscriptionFilter = z.infer<typeof AdminSubscriptionFilterSchema>

export function createDefaultAdminSubscriptionFilter(): AdminSubscriptionFilter {
  return { search: '', planId: null, status: null, expiration: 'any', sort: 'recently-updated' }
}

export const ADMIN_USER_SORT_LABELS: Record<AdminUserSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  'highest-usage': 'Highest monthly usage',
}

export const ADMIN_SUBSCRIPTION_SORT_LABELS: Record<AdminSubscriptionSort, string> = {
  'recently-updated': 'Recently updated',
  'period-end': 'Period end',
  usage: 'Highest monthly usage',
}

export const ADMIN_EXPIRATION_LABELS: Record<AdminExpirationFilter, string> = {
  any: 'Any expiration',
  'next-30-days': 'Next 30 days',
  expired: 'Expired',
}

// --- Validated admin action inputs ---------------------------------------

const reasonSchema = z.string().trim().min(3, 'Provide a short reason.').max(200)

export const SuspendAccountInputSchema = z.object({
  accountId: z.string().min(1),
  durationDays: z.number().int().min(1).max(365),
  reason: reasonSchema,
})
export type SuspendAccountInput = z.infer<typeof SuspendAccountInputSchema>

export const BanAccountInputSchema = z.object({
  accountId: z.string().min(1),
  reason: reasonSchema,
  confirmation: z.literal('BAN', { message: 'Type BAN to confirm.' }),
})
export type BanAccountInput = z.infer<typeof BanAccountInputSchema>

export const RestoreAccountInputSchema = z.object({
  accountId: z.string().min(1),
  reason: reasonSchema,
})
export type RestoreAccountInput = z.infer<typeof RestoreAccountInputSchema>

export const GrantSubscriptionInputSchema = z.object({
  userQuery: z.string().trim().min(3, 'Enter a user name or email.'),
  planId: z.enum(['pro', 'max']),
  periodEnd: z.string().min(1, 'Choose a period end.'),
  reason: reasonSchema,
})
export type GrantSubscriptionInput = z.infer<typeof GrantSubscriptionInputSchema>

export const ChangeSubscriptionPlanInputSchema = z.object({
  subscriptionId: z.string().min(1),
  targetPlanId: BillingPlanIdSchema,
  reason: reasonSchema,
})
export type ChangeSubscriptionPlanInput = z.infer<typeof ChangeSubscriptionPlanInputSchema>

export const ExtendSubscriptionInputSchema = z.object({
  subscriptionId: z.string().min(1),
  newPeriodEnd: z.string().min(1, 'Choose a new expiration.'),
  reason: reasonSchema,
})
export type ExtendSubscriptionInput = z.infer<typeof ExtendSubscriptionInputSchema>

export const CorrectUsageInputSchema = z.object({
  subscriptionId: z.string().min(1),
  correctedPercent: z.number().int().min(0).max(100),
  relatedOperationId: z.string().trim().max(40).nullable(),
  reason: reasonSchema,
})
export type CorrectUsageInput = z.infer<typeof CorrectUsageInputSchema>

export const RevokeSubscriptionInputSchema = z.object({
  subscriptionId: z.string().min(1),
  reason: reasonSchema,
})
export type RevokeSubscriptionInput = z.infer<typeof RevokeSubscriptionInputSchema>

// --- Route search contracts ----------------------------------------------

/** F21 deep link (`filter=ending`) plus F22 list filters. */
export const AdminSubscriptionsSearchSchema = z.object({
  filter: z.literal('ending').optional(),
  search: z.string().max(80).optional(),
  plan: BillingPlanIdSchema.optional(),
  status: SubscriptionLifecycleSchema.optional(),
  expiration: AdminExpirationFilterSchema.optional(),
  sort: AdminSubscriptionSortSchema.optional(),
  page: z.number().int().positive().optional(),
  pageSize: z.number().int().positive().optional(),
})
export type AdminSubscriptionsSearch = z.infer<typeof AdminSubscriptionsSearchSchema>

export const AdminUsersSearchSchema = z.object({
  search: z.string().max(80).optional(),
  plan: BillingPlanIdSchema.optional(),
  status: AdminAccountStatusSchema.optional(),
  sort: AdminUserSortSchema.optional(),
  page: z.number().int().positive().optional(),
  pageSize: z.number().int().positive().optional(),
})
export type AdminUsersSearch = z.infer<typeof AdminUsersSearchSchema>

export const AdminTransactionDateRangeSchema = z.enum(['any', 'last-7-days', 'last-30-days'])
export type AdminTransactionDateRange = z.infer<typeof AdminTransactionDateRangeSchema>

export const AdminTransactionSortSchema = z.enum(['newest', 'oldest', 'amount-desc'])
export type AdminTransactionSort = z.infer<typeof AdminTransactionSortSchema>

export const AdminTransactionsSearchSchema = z.object({
  status: z.enum(['pending', 'paid', 'failed', 'expired']).optional(),
  search: z.string().max(80).optional(),
  kind: AdminTransactionKindSchema.optional(),
  dateRange: AdminTransactionDateRangeSchema.optional(),
  sort: AdminTransactionSortSchema.optional(),
  page: z.number().int().positive().optional(),
  pageSize: z.number().int().positive().optional(),
})
export type AdminTransactionsSearch = z.infer<typeof AdminTransactionsSearchSchema>

export const AdminAiOperationsSearchSchema = z.object({
  status: z.literal('failed').optional(),
})
export type AdminAiOperationsSearch = z.infer<typeof AdminAiOperationsSearchSchema>

export const AdminSystemHealthSearchSchema = z.object({
  issue: z.literal('cli-sync').optional(),
})
export type AdminSystemHealthSearch = z.infer<typeof AdminSystemHealthSearchSchema>

/**
 * Coerce an arbitrary router search object through a schema without throwing on
 * unrelated or malformed values.
 */
export function parseAdminSearch<T>(schema: z.ZodType<T>, search: Record<string, unknown>): T {
  const parsed = schema.safeParse(search)
  return parsed.success ? parsed.data : schema.parse({})
}

/** Coerce a router search value into a positive page number. */
export function normalizeAdminPage(value: unknown, fallback = 1): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : fallback
}

// --- Transactions and catalog (F23) --------------------------------------

export const AdminTransactionFilterSchema = z.object({
  search: z.string(),
  status: TransactionStatusSchema.nullable(),
  kind: AdminTransactionKindSchema.nullable(),
  dateRange: AdminTransactionDateRangeSchema,
  sort: AdminTransactionSortSchema,
})
export type AdminTransactionFilter = z.infer<typeof AdminTransactionFilterSchema>

export function createDefaultAdminTransactionFilter(): AdminTransactionFilter {
  return { search: '', status: null, kind: null, dateRange: 'any', sort: 'newest' }
}

export const AdminTransactionPageSchema = z.object({
  rows: z.array(AdminTransactionSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalPages: z.number().int().positive(),
  firstIndex: z.number().int().nonnegative(),
  lastIndex: z.number().int().nonnegative(),
})
export type AdminTransactionPage = z.infer<typeof AdminTransactionPageSchema>

export const AdminTransactionDetailSchema = z.object({
  transaction: AdminTransactionRecordSchema,
  accountStatus: AdminAccountStatusSchema,
  mismatch: z.boolean(),
  /** Safe provider event evidence (no payloads, signatures or instruments). */
  events: z.array(
    z.object({
      id: z.string().min(1),
      providerStatus: z.string().min(1),
      internalStatus: z.string().min(1),
      outcome: z.enum(['applied', 'ignored', 'rejected', 'requires-review']),
      receivedAt: z.string().min(1),
    }),
  ),
})
export type AdminTransactionDetail = z.infer<typeof AdminTransactionDetailSchema>

export const AdminPlanSummarySchema = AdminPlanEntrySchema.extend({
  userCount: z.number().int().nonnegative(),
  projectLimit: z.number().int().nonnegative().nullable(),
  checkoutMonthlyAmount: z.number().int().positive().nullable(),
  checkoutYearlyAmount: z.number().int().positive().nullable(),
  checkoutCurrency: z.string().min(3).max(8),
  checkoutAvailable: z.boolean(),
  configurationVersion: z.string().min(1),
})
export type AdminPlanSummary = z.infer<typeof AdminPlanSummarySchema>

export const AdminPackageSummarySchema = AdminPackageEntrySchema.extend({
  userCount: z.number().int().nonnegative(),
})
export type AdminPackageSummary = z.infer<typeof AdminPackageSummarySchema>

export const ADMIN_CATALOG_AVAILABILITY_LABELS: Record<AdminCatalogAvailability, string> = {
  published: 'Published',
  draft: 'Draft',
  archived: 'Archived',
}

export const ADMIN_TRANSACTION_SORT_LABELS: Record<AdminTransactionSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  'amount-desc': 'Highest amount',
}

export const ADMIN_TRANSACTION_DATE_RANGE_LABELS: Record<AdminTransactionDateRange, string> = {
  any: 'Any date',
  'last-7-days': 'Last 7 days',
  'last-30-days': 'Last 30 days',
}

export const ADMIN_TRANSACTION_KIND_LABELS: Record<AdminTransactionKind, string> = {
  'subscription-purchase': 'Subscription purchase',
  'subscription-renewal': 'Renewal',
  upgrade: 'Upgrade',
  'extra-usage': 'Extra usage',
}

const CATALOG_ID_PATTERN = /^[a-z0-9-]{2,40}$/

export const AdminPlanInputSchema = z.object({
  id: z.string().regex(CATALOG_ID_PATTERN).optional(),
  name: z.string().trim().min(1, 'Enter a plan name.').max(40),
  monthlyPriceMinor: z.number().int().min(0).max(10_000_000),
  monthlyAllowance: z.number().int().min(0).max(1_000_000),
  extraUsageEnabled: z.boolean(),
  availability: AdminCatalogAvailabilitySchema,
})
export type AdminPlanInput = z.infer<typeof AdminPlanInputSchema>

export const AdminPackageInputSchema = z.object({
  id: z.string().regex(CATALOG_ID_PATTERN).optional(),
  name: z.string().trim().min(1, 'Enter a package name.').max(40),
  quantity: z.number().int().min(1, 'Quantity must be at least 1.').max(100_000),
  priceMinor: z.number().int().min(0).max(10_000_000),
  eligiblePlanIds: z.array(BillingPlanIdSchema).min(1, 'Select at least one eligible plan.'),
  availability: AdminCatalogAvailabilitySchema,
})
export type AdminPackageInput = z.infer<typeof AdminPackageInputSchema>

// --- Operations, health, and audit (F24) ----------------------------------

export const AdminOperationsPeriodSchema = z.enum(['last-24-hours', 'last-7-days', 'last-30-days'])
export type AdminOperationsPeriod = z.infer<typeof AdminOperationsPeriodSchema>

export const AdminOperationsSortSchema = z.enum(['newest', 'oldest'])
export type AdminOperationsSort = z.infer<typeof AdminOperationsSortSchema>

export const AdminOperationFilterSchema = z.object({
  search: z.string(),
  operation: z.string().nullable(),
  status: AdminAiOperationStatusSchema.nullable(),
  provider: z.string().nullable(),
  period: AdminOperationsPeriodSchema,
  sort: AdminOperationsSortSchema,
})
export type AdminOperationFilter = z.infer<typeof AdminOperationFilterSchema>

export function createDefaultAdminOperationFilter(): AdminOperationFilter {
  return {
    search: '',
    operation: null,
    status: null,
    provider: null,
    period: 'last-24-hours',
    sort: 'newest',
  }
}

export const AdminOperationSummarySchema = z.object({
  id: z.string().min(1),
  displayId: z.string().min(1),
  accountId: z.string().min(1),
  operation: z.string().min(1),
  provider: z.string().min(1),
  durationSeconds: z.number().int().nonnegative(),
  status: AdminAiOperationStatusSchema,
  occurredAt: z.string().min(1),
})
export type AdminOperationSummary = z.infer<typeof AdminOperationSummarySchema>

export const AdminOperationMetricsSchema = z.object({
  operations: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  averageDurationSeconds: z.number().int().nonnegative(),
})
export type AdminOperationMetrics = z.infer<typeof AdminOperationMetricsSchema>

export const AdminOperationsPageSchema = z.object({
  rows: z.array(AdminOperationSummarySchema),
  previousCursor: z.string().min(1).nullable(),
  nextCursor: z.string().min(1).nullable(),
  metrics: AdminOperationMetricsSchema,
})
export type AdminOperationsPage = z.infer<typeof AdminOperationsPageSchema>

export const AdminOperationDetailSchema = z.object({
  operation: AdminAiOperationRecordSchema,
  userDisplayId: z.string().min(1).nullable(),
  userDisplayName: z.string().min(1).nullable(),
  accountStatus: AdminAccountStatusSchema,
  attempts: z.array(
    z.object({
      attemptNumber: z.number().int().positive(),
      status: z.string().min(1),
      modelId: z.string().min(1),
      usageStatus: z.enum(['reported', 'partial', 'missing', 'unknown']),
      inputTokens: z.number().int().nonnegative().nullable(),
      outputTokens: z.number().int().nonnegative().nullable(),
      totalTokens: z.number().int().nonnegative().nullable(),
      errorCode: z.string().nullable(),
      startedAt: z.string().min(1),
      completedAt: z.string().nullable(),
      durationMs: z.number().int().nonnegative().nullable(),
    }),
  ),
  usage: z.array(
    z.object({
      id: z.string().min(1),
      modelId: z.string().min(1),
      provider: z.string().min(1),
      outcome: z.string().min(1),
      usageStatus: z.enum(['reported', 'partial', 'missing', 'unknown']),
      inputTokens: z.number().int().nonnegative().nullable(),
      outputTokens: z.number().int().nonnegative().nullable(),
      totalTokens: z.number().int().nonnegative().nullable(),
      recordedAt: z.string().min(1),
    }),
  ),
  providerUsage: z.object({
    recordCount: z.number().int().nonnegative(),
    reported: z.number().int().nonnegative(),
    missing: z.number().int().nonnegative(),
    unknown: z.number().int().nonnegative(),
    inputTokens: z.number().int().nonnegative(),
    outputTokens: z.number().int().nonnegative(),
    totalTokens: z.number().int().nonnegative(),
  }),
  recovery: z.object({
    executionMode: z.enum(['interactive', 'worker']),
    attemptCount: z.number().int().nonnegative(),
    dispatchAttempts: z.number().int().nonnegative(),
    recoveryAttempts: z.number().int().nonnegative(),
    lastRecoveryAt: z.string().nullable(),
    interruptionReason: z.string().nullable(),
    executionOwned: z.boolean(),
    executionGeneration: z.number().int().nonnegative(),
    leaseExpiresAt: z.string().nullable(),
    lastHeartbeatAt: z.string().nullable(),
  }),
  cancellation: z.object({
    requested: z.boolean(),
    cancelledAt: z.string().nullable(),
  }),
  acceptance: z.enum(['accepted', 'not-accepted', 'unknown']),
  resultAvailable: z.boolean(),
})
export type AdminOperationDetail = z.infer<typeof AdminOperationDetailSchema>

export const AdminSystemServiceStatusSchema = z.enum([
  'operational',
  'degraded',
  'outage',
  'unknown',
  'not-configured',
  'not-implemented',
])
export type AdminSystemServiceStatus = z.infer<typeof AdminSystemServiceStatusSchema>

export const AdminSystemHealthServiceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  status: AdminSystemServiceStatusSchema,
  /** What the observation actually measured, or why it could not be measured. */
  detail: z.string().min(1),
  observedAt: z.string().min(1),
})
export type AdminSystemHealthService = z.infer<typeof AdminSystemHealthServiceSchema>

export const AdminBackgroundJobsSchema = z.object({
  queued: z.number().int().nonnegative(),
  running: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
})
export type AdminBackgroundJobs = z.infer<typeof AdminBackgroundJobsSchema>

export const AdminCliSyncIssueSummarySchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  userDisplayName: z.string().min(1),
  occurredAt: z.string().min(1),
  state: z.enum(['unresolved', 'resolved']),
})
export type AdminCliSyncIssueSummary = z.infer<typeof AdminCliSyncIssueSummarySchema>

export const AdminIncidentPageSchema = z.object({
  rows: z.array(AdminIncidentRecordSchema),
  previousCursor: z.string().min(1).nullable(),
  nextCursor: z.string().min(1).nullable(),
})
export type AdminIncidentPage = z.infer<typeof AdminIncidentPageSchema>

export const AdminSystemHealthSnapshotSchema = z.object({
  lastCheckedAt: z.string().min(1),
  services: z.array(AdminSystemHealthServiceSchema),
  backgroundJobs: AdminBackgroundJobsSchema,
  cliSyncIssues: z.array(AdminCliSyncIssueSummarySchema),
  incidents: AdminIncidentPageSchema,
})
export type AdminSystemHealthSnapshot = z.infer<typeof AdminSystemHealthSnapshotSchema>

export const AdminAuditFilterSchema = z.object({
  search: z.string(),
  action: z.string().nullable(),
  administrator: z.string().nullable(),
  dateRange: AdminTransactionDateRangeSchema,
  sort: z.enum(['newest', 'oldest']),
})
export type AdminAuditFilter = z.infer<typeof AdminAuditFilterSchema>

export function createDefaultAdminAuditFilter(): AdminAuditFilter {
  return { search: '', action: null, administrator: null, dateRange: 'any', sort: 'newest' }
}

export const AdminAuditPageSchema = z.object({
  rows: z.array(AdminAuditEntrySchema),
  previousCursor: z.string().min(1).nullable(),
  nextCursor: z.string().min(1).nullable(),
  /** Distinct action types present in the durable log (bounded). */
  actionTypes: z.array(z.string().min(1)).optional(),
  /** Known administrator actors for the existing filter control (bounded). */
  actors: z.array(z.object({ id: z.string().min(1), name: z.string().min(1) })).optional(),
})
export type AdminAuditPage = z.infer<typeof AdminAuditPageSchema>

export const ADMIN_OPERATION_PERIOD_LABELS: Record<AdminOperationsPeriod, string> = {
  'last-24-hours': 'Last 24 hours',
  'last-7-days': 'Last 7 days',
  'last-30-days': 'Last 30 days',
}

export const ADMIN_OPERATION_STATUS_LABELS: Record<AdminAiOperationStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  succeeded: 'Completed',
  failed: 'Failed',
  'cancellation-requested': 'Cancellation requested',
  cancelled: 'Cancelled',
}

export const ADMIN_USAGE_ACCOUNTING_LABELS: Record<AdminOperationUsageAccounting, string> = {
  applied: 'Applied',
  'requires-review': 'Requires review',
  unconfigured: 'Commercial policy unconfigured',
}

export const ADMIN_SYSTEM_SERVICE_STATUS_LABELS: Record<AdminSystemServiceStatus, string> = {
  operational: 'Operational',
  degraded: 'Degraded',
  outage: 'Outage',
  unknown: 'Unknown',
  'not-configured': 'Not configured',
  'not-implemented': 'Not implemented',
}

export const ADMIN_INCIDENT_STATUS_LABELS: Record<AdminIncidentStatus, string> = {
  investigating: 'Investigating',
  monitoring: 'Monitoring',
  resolved: 'Resolved',
}

export const ADMIN_AUDIT_RESULT_LABELS: Record<AdminAuditResult, string> = {
  success: 'Success',
  failure: 'Failure',
}
