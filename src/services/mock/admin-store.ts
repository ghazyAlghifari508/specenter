import { z } from 'zod'
import {
  ADMIN_FIXTURE_NOW,
  AdminAccountEventSchema,
  AdminAiOperationRecordSchema,
  AdminPackageEntrySchema,
  AdminPlanEntrySchema,
  AdminRestrictionSchema,
  AdminSubscriptionRecordSchema,
  AdminTransactionRecordSchema,
  AdminUserRecordSchema,
  type AdminRestriction,
} from '@/features/admin/domain/admin-schema'
import { getSafeLocalStorage } from '@/lib/browser-storage'

/** Platform-scoped prototype state, independent of the mock session identity. */
export const ADMIN_STATE_STORAGE_KEY = 'specenter.mock-admin.v1'
const MAX_PERSISTED_EVENTS = 300

export const PersistedAdminStateSchema = z.object({
  version: z.literal(1),
  /** Explicit `null` clears a seeded restriction (restore). */
  restrictions: z.record(z.string(), AdminRestrictionSchema.nullable()),
  users: z.record(z.string(), AdminUserRecordSchema),
  subscriptions: z.record(z.string(), AdminSubscriptionRecordSchema),
  events: z.array(AdminAccountEventSchema),
  // F23 additions default so F22 persisted blobs keep loading.
  transactions: z.record(z.string(), AdminTransactionRecordSchema).default({}),
  operations: z.record(z.string(), AdminAiOperationRecordSchema).default({}),
  plans: z.record(z.string(), AdminPlanEntrySchema).default({}),
  packages: z.record(z.string(), AdminPackageEntrySchema).default({}),
})
export type PersistedAdminState = z.infer<typeof PersistedAdminStateSchema>

export type AdminStateStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null

export function createEmptyAdminState(): PersistedAdminState {
  return {
    version: 1,
    restrictions: {},
    users: {},
    subscriptions: {},
    events: [],
    transactions: {},
    operations: {},
    plans: {},
    packages: {},
  }
}

export function readAdminState(
  storage: AdminStateStorage = getSafeLocalStorage(),
): PersistedAdminState {
  if (!storage) {
    return createEmptyAdminState()
  }
  let raw: string | null
  try {
    raw = storage.getItem(ADMIN_STATE_STORAGE_KEY)
  } catch {
    return createEmptyAdminState()
  }
  if (!raw) {
    return createEmptyAdminState()
  }
  try {
    const parsed = PersistedAdminStateSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : createEmptyAdminState()
  } catch {
    return createEmptyAdminState()
  }
}

export function writeAdminState(
  state: PersistedAdminState,
  storage: AdminStateStorage = getSafeLocalStorage(),
): boolean {
  if (!storage) {
    return false
  }
  try {
    storage.setItem(
      ADMIN_STATE_STORAGE_KEY,
      JSON.stringify({ ...state, events: state.events.slice(0, MAX_PERSISTED_EVENTS) }),
    )
    return true
  } catch {
    return false
  }
}

/** Deterministic in-memory storage for tests and isolated service instances. */
export function createInMemoryAdminStorage(): NonNullable<AdminStateStorage> {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, String(value))
    },
    removeItem: (key) => {
      values.delete(key)
    },
  }
}

/**
 * Reads a signed-in account's persisted restriction for the user-application
 * gate. This module intentionally avoids the administrative fixture graph so
 * ordinary user routes do not eagerly build the platform dataset.
 */
export function readStoredAccountRestriction(
  accountId: string,
  storage: AdminStateStorage = getSafeLocalStorage(),
  nowIso = ADMIN_FIXTURE_NOW,
): AdminRestriction | null {
  if (accountId.trim().length === 0) {
    return null
  }
  const state = readAdminState(storage)
  if (!Object.prototype.hasOwnProperty.call(state.restrictions, accountId)) {
    return null
  }
  const restriction = state.restrictions[accountId]
  if (!restriction) {
    return null
  }
  if (
    restriction.kind === 'suspended' &&
    restriction.endsAt !== null &&
    Date.parse(restriction.endsAt) <= Date.parse(nowIso)
  ) {
    return null
  }
  return restriction
}
