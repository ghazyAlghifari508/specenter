import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { AvatarReference } from '../../schemas/account'
import type { OnboardingPreferences, OnboardingStatus } from '../../schemas/auth-onboarding'
import { user } from './auth'

/**
 * Application account profile (Specenter-owned).
 *
 * Distinct from Better Auth's `account` table (which stores OAuth provider
 * links). Linked 1:1 to the Better Auth identity via `userId`; the `id` UUID
 * is the stable application account identity used by future domain ownership
 * (e.g. `projects.owner_id` in P04).
 *
 * `accounts.id` is intentionally NOT the Better Auth user id — the
 * authentication identity is owned by Better Auth, the application identity
 * by Specenter.
 */
export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull().default(''),
    /** Confirmed product avatar contract (bounded local data-URL reference). */
    avatar: jsonb('avatar').$type<AvatarReference | null>(),
    onboardingStatus: text('onboarding_status')
      .$type<OnboardingStatus>()
      .notNull()
      .default('not-started'),
    /** Server-authoritative administrative flag (D14). Never client-supplied. */
    isAdmin: boolean('is_admin').notNull().default(false),
    /** Optimistic-concurrency revision for profile writes. */
    revision: integer('revision').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('ix_accounts_user_id').on(table.userId),
    index('ix_accounts_deleted_at').on(table.deletedAt),
  ],
)

/**
 * Committed onboarding preferences for an application account.
 *
 * One row per account (unique `accountId`). Written only when the user submits
 * or completes onboarding through the authenticated server boundary.
 */
export const onboardingPreferences = pgTable(
  'onboarding_preferences',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    preferences: jsonb('preferences').$type<OnboardingPreferences>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('ix_onboarding_preferences_account_id').on(table.accountId)],
)
