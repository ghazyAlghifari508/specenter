/**
 * Schema registry for Drizzle ORM.
 *
 * Business entity schemas are added by their owning implementation phase:
 *   P03 — Better Auth managed tables + application account + onboarding preferences
 *   P04 — Project management tables (not implemented yet)
 *
 * Naming note:
 *   `account` (singular)  — Better Auth's OAuth provider-link entity.
 *   `accounts` (plural)   — Specenter's application account profile entity.
 *   `user`, `session`, `verification` — Better Auth managed identity tables.
 */
export { user, session, account, verification } from './auth'
export { accounts, onboardingPreferences } from './account'
