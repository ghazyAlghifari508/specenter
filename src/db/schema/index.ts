/**
 * Schema registry for Drizzle ORM.
 *
 * Business entity schemas are added by their owning implementation phase:
 *   P03 — Better Auth managed tables + application account + onboarding preferences
 *   P04 — Canonical project management table (`projects`)
 *
 * Naming note:
 *   `account` (singular)  — Better Auth's OAuth provider-link entity.
 *   `accounts` (plural)   — Specenter's application account profile entity.
 *   `user`, `session`, `verification` — Better Auth managed identity tables.
 */
export { user, session, account, verification, deviceCode } from './auth'
export { accounts, onboardingPreferences } from './account'
export { projects } from './projects'
export {
  AI_ATTEMPT_STATUSES,
  AI_OPERATION_EXECUTION_MODES,
  AI_OPERATION_STATUSES,
  AI_USAGE_STATUSES,
  executionOperationAttempts,
  executionOperations,
  usageRecords,
} from './ai'
export {
  BILLING_INTERVALS,
  BILLING_SUBSCRIPTION_STATUSES,
  PAYMENT_ACTIVATION_STATUSES,
  PAYMENT_EVENT_OUTCOMES,
  PAYMENT_ORDER_STATUSES,
  USAGE_LEDGER_ENTRY_TYPES,
  paymentEvents,
  paymentOrders,
  subscriptions,
  usageLedger,
  usagePeriods,
} from './billing'
export {
  ACCOUNT_RESTRICTION_KINDS,
  ACCOUNT_RESTRICTION_STATUSES,
  ADMIN_AUDIT_ACTOR_TYPES,
  ADMIN_AUDIT_OUTCOMES,
  WORKER_HEALTH_STATES,
  accountRestrictions,
  adminAuditEvents,
  workerHealth,
} from './admin'
export { acDocuments, acVersions, prdDocuments, prdVersions } from './workspace'
export { designArtifacts, designDirections, designVersions } from './design'
export { taskArtifacts, taskVersions } from './build'
