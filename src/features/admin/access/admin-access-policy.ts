import type { MockSessionUser } from '@/schemas/auth-onboarding'

/**
 * Simulated administrative access capability for the frontend prototype.
 *
 * The configured identity list is an explicit fixture configuration, not a
 * production role system. It is intentionally independent of editable profile
 * fields, subscriptions, route parameters, and any public UI control.
 */
export type MockAdminAccess =
  | { state: 'loading' }
  | { state: 'unauthenticated' }
  | { state: 'denied' }
  | { state: 'allowed'; accountId: string; simulated: true }

export type MockSessionStatus = 'initializing' | 'unauthenticated' | 'authenticated'

/** Existing F09 Google mock identity used by the local prototype demo. */
export const DEFAULT_MOCK_ADMIN_ACCOUNT_IDS: readonly string[] = ['mock-user-google-01']

function parseConfiguredAdminAccountIds(raw: unknown): readonly string[] {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return DEFAULT_MOCK_ADMIN_ACCOUNT_IDS
  }
  const ids = raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
  return ids.length > 0 ? ids : DEFAULT_MOCK_ADMIN_ACCOUNT_IDS
}

export const CONFIGURED_MOCK_ADMIN_ACCOUNT_IDS: readonly string[] = parseConfiguredAdminAccountIds(
  import.meta.env.VITE_MOCK_ADMIN_ACCOUNT_IDS,
)

export interface ResolveMockAdminAccessInput {
  sessionStatus: MockSessionStatus
  user: Pick<MockSessionUser, 'id'> | null
  configuredAccountIds?: readonly string[]
}

export function resolveMockAdminAccess({
  sessionStatus,
  user,
  configuredAccountIds = CONFIGURED_MOCK_ADMIN_ACCOUNT_IDS,
}: ResolveMockAdminAccessInput): MockAdminAccess {
  if (sessionStatus === 'initializing') {
    return { state: 'loading' }
  }
  if (sessionStatus !== 'authenticated' || !user) {
    return { state: 'unauthenticated' }
  }
  if (!configuredAccountIds.includes(user.id)) {
    return { state: 'denied' }
  }
  return { state: 'allowed', accountId: user.id, simulated: true }
}
