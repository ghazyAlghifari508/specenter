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
export { user, session, account, verification } from './auth'
export { accounts, onboardingPreferences } from './account'
export { projects } from './projects'
