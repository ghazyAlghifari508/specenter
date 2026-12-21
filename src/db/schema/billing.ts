import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { accounts } from './account'
import { executionOperations } from './ai'

/**
 * P12 billing, payment and commercial usage entities.
 *
 * Canonical authority lives here (PostgreSQL). Browser-local prototype
 * billing is never consulted for entitlements, payment state or usage.
 *
 * Money is stored as an integer amount in the currency's smallest unit
 * together with its ISO currency code. Floating point is never used.
 */

export const BILLING_SUBSCRIPTION_STATUSES = ['free', 'active', 'ending', 'expired'] as const
export type BillingSubscriptionStatus = (typeof BILLING_SUBSCRIPTION_STATUSES)[number]

export const BILLING_INTERVALS = ['monthly', 'yearly'] as const
export type BillingIntervalValue = (typeof BILLING_INTERVALS)[number]

export const PAYMENT_ORDER_STATUSES = [
  'created',
  'pending',
  'paid',
  'failed',
  'expired',
  'refunded',
  'partially_refunded',
  'disputed',
] as const
export type PaymentOrderStatus = (typeof PAYMENT_ORDER_STATUSES)[number]

export const PAYMENT_ACTIVATION_STATUSES = [
  'not-required',
  'pending',
  'applied',
  'requires-review',
] as const
export type PaymentActivationStatus = (typeof PAYMENT_ACTIVATION_STATUSES)[number]

export const PAYMENT_EVENT_OUTCOMES = ['applied', 'ignored', 'rejected', 'requires-review'] as const
export type PaymentEventOutcome = (typeof PAYMENT_EVENT_OUTCOMES)[number]

export const USAGE_LEDGER_ENTRY_TYPES = ['reserved', 'settled', 'released'] as const
export type UsageLedgerEntryType = (typeof USAGE_LEDGER_ENTRY_TYPES)[number]

const PLAN_ID_CHECK = sql`plan_id in ('free', 'starter', 'pro', 'max')`

/**
 * Current subscription state per application account.
 *
 * One row per account (`unique account_id`). Absence means the account has
 * never been touched by a billing read; entitlement resolution initializes an
 * idempotent Free row. Paid status is only ever established by verified
 * payment activation, never by a browser callback.
 */
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    planId: text('plan_id').notNull().default('free'),
    status: text('status').$type<BillingSubscriptionStatus>().notNull().default('free'),
    billingInterval: text('billing_interval').$type<BillingIntervalValue>(),
    periodStart: timestamp('period_start', { withTimezone: true }),
    periodEnd: timestamp('period_end', { withTimezone: true }),
    cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
    scheduledPlanId: text('scheduled_plan_id'),
    /** Verified payment provenance for the current paid period (no FK cycle). */
    sourcePaymentOrderId: uuid('source_payment_order_id'),
    revision: integer('revision').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_subscriptions_account_id').on(table.accountId),
    check('subscriptions_plan_valid', PLAN_ID_CHECK),
    check(
      'subscriptions_status_valid',
      sql`${table.status} in ('free', 'active', 'ending', 'expired')`,
    ),
    check(
      'subscriptions_interval_valid',
      sql`${table.billingInterval} is null or ${table.billingInterval} in ('monthly', 'yearly')`,
    ),
    check(
      'subscriptions_scheduled_plan_valid',
      sql`${table.scheduledPlanId} is null or ${table.scheduledPlanId} in ('free', 'starter', 'pro', 'max')`,
    ),
    check(
      'subscriptions_period_coherent',
      sql`(${table.periodStart} is null) = (${table.periodEnd} is null) and (${table.periodStart} is null or ${table.periodEnd} > ${table.periodStart})`,
    ),
    check(
      'subscriptions_paid_period_present',
      sql`(${table.status} = 'free' and ${table.periodEnd} is null) or (${table.status} in ('active', 'ending', 'expired') and ${table.periodEnd} is not null)`,
    ),
    check('subscriptions_revision_valid', sql`${table.revision} >= 0`),
  ],
)

/**
 * Internal payment order. The purchase snapshot is immutable: later pricing
 * changes never rewrite an existing order.
 */
export const paymentOrders = pgTable(
  'payment_orders',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    planId: text('plan_id').notNull(),
    billingInterval: text('billing_interval').$type<BillingIntervalValue>().notNull(),
    purpose: text('purpose').notNull(),
    /** Integer amount in the currency's smallest unit (IDR rupiah). */
    amount: integer('amount').notNull(),
    currency: text('currency').notNull(),
    provider: text('provider').notNull().default('midtrans'),
    providerOrderId: text('provider_order_id').notNull(),
    status: text('status').$type<PaymentOrderStatus>().notNull().default('created'),
    /** Snap token/redirect URL. Never logged; returned only to the owner. */
    snapToken: text('snap_token'),
    snapRedirectUrl: text('snap_redirect_url'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    idempotencyKey: text('idempotency_key').notNull(),
    /** Immutable purchase snapshot: plan, price, currency, policy version. */
    purchaseSnapshot: jsonb('purchase_snapshot').$type<Record<string, unknown>>().notNull(),
    activationStatus: text('activation_status')
      .$type<PaymentActivationStatus>()
      .notNull()
      .default('pending'),
    activationNote: text('activation_note'),
    /** Last provider status verified through the official status API. */
    providerStatus: text('provider_status'),
    providerVerifiedAt: timestamp('provider_verified_at', { withTimezone: true }),
    checkoutError: text('checkout_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('ux_payment_orders_provider_order_id').on(table.providerOrderId),
    uniqueIndex('ux_payment_orders_account_idempotency').on(table.accountId, table.idempotencyKey),
    check('payment_orders_plan_valid', PLAN_ID_CHECK),
    check('payment_orders_interval_valid', sql`${table.billingInterval} in ('monthly', 'yearly')`),
    check(
      'payment_orders_purpose_valid',
      sql`${table.purpose} in ('subscribe', 'upgrade', 'renew')`,
    ),
    check('payment_orders_amount_positive', sql`${table.amount} > 0`),
    check('payment_orders_currency_valid', sql`char_length(${table.currency}) between 3 and 8`),
    check(
      'payment_orders_status_valid',
      sql`${table.status} in ('created', 'pending', 'paid', 'failed', 'expired', 'refunded', 'partially_refunded', 'disputed')`,
    ),
    check(
      'payment_orders_activation_status_valid',
      sql`${table.activationStatus} in ('not-required', 'pending', 'applied', 'requires-review')`,
    ),
    check(
      'payment_orders_paid_at_coherent',
      sql`(${table.status} in ('paid', 'refunded', 'partially_refunded', 'disputed')) or ${table.paidAt} is null`,
    ),
    index('ix_payment_orders_account_created').on(table.accountId, table.createdAt),
    index('ix_payment_orders_status').on(table.status),
  ],
)

/**
 * Verified provider notification (or provider-status evidence) processing
 * record. `event_key` is the deterministic deduplication identity, so repeated
 * delivery and concurrent duplicates are harmless.
 */
export const paymentEvents = pgTable(
  'payment_events',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    paymentOrderId: uuid('payment_order_id')
      .notNull()
      .references(() => paymentOrders.id, { onDelete: 'restrict' }),
    eventKey: text('event_key').notNull(),
    providerStatus: text('provider_status').notNull(),
    internalStatus: text('internal_status').notNull(),
    outcome: text('outcome').$type<PaymentEventOutcome>().notNull(),
    /** Safe provider metadata only (no raw payload, signature or card data). */
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('ux_payment_events_event_key').on(table.eventKey),
    check(
      'payment_events_outcome_valid',
      sql`${table.outcome} in ('applied', 'ignored', 'rejected', 'requires-review')`,
    ),
    index('ix_payment_events_payment_order_id').on(table.paymentOrderId),
  ],
)

/**
 * Commercial usage period for an account. Allowance is nullable: null means
 * the commercial allowance is intentionally unconfigured, which is never
 * presented as unlimited.
 */
export const usagePeriods = pgTable(
  'usage_periods',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    periodStart: timestamp('period_start', { withTimezone: true }).notNull(),
    periodEnd: timestamp('period_end', { withTimezone: true }).notNull(),
    policyVersion: text('policy_version').notNull(),
    allowance: integer('allowance'),
    reserved: integer('reserved').notNull().default(0),
    consumed: integer('consumed').notNull().default(0),
    revision: integer('revision').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_usage_periods_account_period_start').on(table.accountId, table.periodStart),
    check('usage_periods_range_valid', sql`${table.periodEnd} > ${table.periodStart}`),
    check(
      'usage_periods_allowance_valid',
      sql`${table.allowance} is null or ${table.allowance} >= 0`,
    ),
    check(
      'usage_periods_totals_valid',
      sql`${table.reserved} >= 0 and ${table.consumed} >= 0 and ${table.revision} >= 0`,
    ),
    index('ix_usage_periods_account_end').on(table.accountId, table.periodEnd),
  ],
)

/**
 * Commercial usage ledger: exactly one accounting row per logical AI
 * operation. Reservation is the initial entry; settlement or release is a
 * single idempotent transition guarded by the row's current entry type.
 *
 * This is separate from provider measurement (`usage_records`).
 */
export const usageLedger = pgTable(
  'usage_ledger',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    usagePeriodId: uuid('usage_period_id')
      .notNull()
      .references(() => usagePeriods.id, { onDelete: 'restrict' }),
    operationId: uuid('operation_id')
      .notNull()
      .references(() => executionOperations.id, { onDelete: 'restrict' }),
    entryType: text('entry_type').$type<UsageLedgerEntryType>().notNull().default('reserved'),
    unitAmount: integer('unit_amount').notNull(),
    policyVersion: text('policy_version').notNull(),
    outcome: text('outcome'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    settledAt: timestamp('settled_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('ux_usage_ledger_operation_id').on(table.operationId),
    check(
      'usage_ledger_entry_type_valid',
      sql`${table.entryType} in ('reserved', 'settled', 'released')`,
    ),
    check('usage_ledger_amount_non_negative', sql`${table.unitAmount} >= 0`),
    index('ix_usage_ledger_account_created').on(table.accountId, table.createdAt),
    index('ix_usage_ledger_period').on(table.usagePeriodId),
    index('ix_usage_ledger_open_reservations')
      .on(table.createdAt)
      .where(sql`${table.entryType} = 'reserved'`),
  ],
)
