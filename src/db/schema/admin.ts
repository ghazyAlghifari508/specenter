import { sql } from 'drizzle-orm'
import {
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

/**
 * P13 administrative persistence.
 *
 * These tables hold administrative decisions and evidence only. They never
 * duplicate canonical account, project, subscription, payment, usage or AI
 * execution records; they reference them by identity.
 */

export const ACCOUNT_RESTRICTION_KINDS = ['suspended', 'banned'] as const
export type AccountRestrictionKind = (typeof ACCOUNT_RESTRICTION_KINDS)[number]

/**
 * Lifecycle of one restriction action.
 *
 * `active` rows are evaluated against server time: a suspension whose `ends_at`
 * has passed is no longer effective even before it is materialized as
 * `expired`. A background job is never required for enforcement.
 */
export const ACCOUNT_RESTRICTION_STATUSES = ['active', 'restored', 'expired', 'superseded'] as const
export type AccountRestrictionStatus = (typeof ACCOUNT_RESTRICTION_STATUSES)[number]

export const accountRestrictions = pgTable(
  'account_restrictions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    kind: text('kind').$type<AccountRestrictionKind>().notNull(),
    status: text('status')
      .$type<AccountRestrictionStatus>()
      .notNull()
      .default('active'),
    reason: text('reason').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    /** Suspension end. Bans are indefinite and keep this null. */
    endsAt: timestamp('ends_at', { withTimezone: true }),
    createdByAccountId: uuid('created_by_account_id').references(() => accounts.id, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Set when the row stopped being active (restore, expiry materialization, supersede). */
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedByAccountId: uuid('closed_by_account_id').references(() => accounts.id, {
      onDelete: 'restrict',
    }),
    closeReason: text('close_reason'),
    /** Optimistic-concurrency revision for administrative writes. */
    revision: integer('revision').notNull().default(0),
  },
  (table) => [
    // At most one live restriction per account. Expired rows are materialized
    // before a new restriction is inserted, inside the same transaction.
    uniqueIndex('ux_account_restrictions_active_account')
      .on(table.accountId)
      .where(sql`status = 'active'`),
    index('ix_account_restrictions_account_created').on(table.accountId, table.createdAt),
    index('ix_account_restrictions_status_ends').on(table.status, table.endsAt),
    check(
      'account_restrictions_kind_valid',
      sql`${table.kind} in ('suspended', 'banned')`,
    ),
    check(
      'account_restrictions_status_valid',
      sql`${table.status} in ('active', 'restored', 'expired', 'superseded')`,
    ),
    check('account_restrictions_reason_present', sql`char_length(${table.reason}) between 3 and 200`),
    check(
      'account_restrictions_expiry_valid',
      sql`(${table.kind} = 'banned' and ${table.endsAt} is null) or (${table.kind} = 'suspended' and ${table.endsAt} is not null and ${table.endsAt} > ${table.startsAt})`,
    ),
    check(
      'account_restrictions_closed_coherent',
      sql`(${table.status} = 'active' and ${table.closedAt} is null) or (${table.status} <> 'active' and ${table.closedAt} is not null)`,
    ),
    check('account_restrictions_revision_valid', sql`${table.revision} >= 0`),
  ],
)

export const ADMIN_AUDIT_ACTOR_TYPES = ['administrator', 'operator', 'system'] as const
export type AdminAuditActorType = (typeof ADMIN_AUDIT_ACTOR_TYPES)[number]

export const ADMIN_AUDIT_OUTCOMES = ['succeeded', 'rejected', 'failed', 'requires-review'] as const
export type AdminAuditOutcome = (typeof ADMIN_AUDIT_OUTCOMES)[number]

/**
 * Durable administrative audit evidence.
 *
 * Append-only through the application: no update or delete path is exposed.
 * `actor_account_id` is null for trusted operator CLI provisioning and for
 * system-generated events. Safe state summaries are bounded projections, never
 * full database rows, credentials, provider payloads or private project content.
 */
export const adminAuditEvents = pgTable(
  'admin_audit_events',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    actorAccountId: uuid('actor_account_id').references(() => accounts.id, {
      onDelete: 'restrict',
    }),
    actorType: text('actor_type').$type<AdminAuditActorType>().notNull(),
    actionType: text('action_type').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    reason: text('reason'),
    previousState: jsonb('previous_state').$type<Record<string, unknown> | null>(),
    resultingState: jsonb('resulting_state').$type<Record<string, unknown> | null>(),
    outcome: text('outcome').$type<AdminAuditOutcome>().notNull(),
    /** Deduplicates repeated idempotent requests for the same action. */
    idempotencyKey: text('idempotency_key'),
    correlationId: text('correlation_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ux_admin_audit_action_idempotency')
      .on(table.actionType, table.idempotencyKey)
      .where(sql`idempotency_key is not null`),
    index('ix_admin_audit_created').on(table.createdAt),
    index('ix_admin_audit_actor').on(table.actorAccountId, table.createdAt),
    index('ix_admin_audit_action').on(table.actionType, table.createdAt),
    index('ix_admin_audit_target').on(table.targetType, table.targetId, table.createdAt),
    check(
      'admin_audit_actor_type_valid',
      sql`${table.actorType} in ('administrator', 'operator', 'system')`,
    ),
    check(
      'admin_audit_outcome_valid',
      sql`${table.outcome} in ('succeeded', 'rejected', 'failed', 'requires-review')`,
    ),
    check(
      'admin_audit_actor_coherent',
      sql`(${table.actorType} = 'administrator' and ${table.actorAccountId} is not null) or (${table.actorType} <> 'administrator')`,
    ),
  ],
)

export const WORKER_HEALTH_STATES = ['starting', 'ready', 'draining', 'stopped'] as const
export type WorkerHealthState = (typeof WORKER_HEALTH_STATES)[number]

/**
 * Persisted worker readiness evidence for administrative health.
 *
 * One row per worker instance, updated on a bounded heartbeat interval by the
 * standalone worker. Stale heartbeats are reported as stale, never as proof of
 * a live worker. Rows are retained as operational history; no automatic
 * deletion policy is introduced.
 */
export const workerHealth = pgTable(
  'worker_health',
  {
    workerId: text('worker_id').primaryKey(),
    state: text('state').$type<WorkerHealthState>().notNull().default('starting'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }).notNull().defaultNow(),
    lastRecoveryAt: timestamp('last_recovery_at', { withTimezone: true }),
    lastRecoveryOutcome: text('last_recovery_outcome'),
    stoppedAt: timestamp('stopped_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ix_worker_health_heartbeat').on(table.lastHeartbeatAt),
    check(
      'worker_health_state_valid',
      sql`${table.state} in ('starting', 'ready', 'draining', 'stopped')`,
    ),
  ],
)
