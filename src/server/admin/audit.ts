import '@tanstack/react-start/server-only'
import { and, asc, desc, eq, gte, ilike, or, type SQL } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  AdminAuditFilterSchema,
  createDefaultAdminAuditFilter,
  type AdminAuditEntry,
  type AdminAuditFilter,
  type AdminAuditPage,
} from '@/features/admin/domain/admin-schema'
import { decodeAdminCursor, encodeAdminCursor } from '@/features/admin/shared/cursor-model'
import { requireAdminActor } from './authorization'
import { likePattern, loadAccountDirectory, normalizePageSize, normalizeSearch } from './accounts'

/**
 * Durable administrative audit history.
 *
 * Read-only through the application: no editing or deletion is exposed, and no
 * automatic pruning is introduced. Rows carry bounded safe state summaries,
 * never credentials, tokens, raw provider payloads or private project content.
 */

function conditionsFor(filter: AdminAuditFilter): SQL[] {
  const search = normalizeSearch(filter.search)
  const conditions: SQL[] = []
  if (search.length > 0) {
    const pattern = likePattern(search)
    const condition = or(
      ilike(schema.adminAuditEvents.actionType, pattern),
      ilike(schema.adminAuditEvents.targetId, pattern),
      ilike(schema.adminAuditEvents.reason, pattern),
    )
    if (condition) conditions.push(condition)
  }
  if (filter.action) {
    conditions.push(eq(schema.adminAuditEvents.actionType, filter.action.slice(0, 120)))
  }
  if (filter.administrator) {
    conditions.push(eq(schema.adminAuditEvents.actorAccountId, filter.administrator))
  }
  if (filter.dateRange !== 'any') {
    const days = filter.dateRange === 'last-7-days' ? 7 : 30
    conditions.push(
      gte(schema.adminAuditEvents.createdAt, new Date(Date.now() - days * 24 * 60 * 60 * 1000)),
    )
  }
  return conditions
}

export async function listAdminAuditEntriesOperation(
  input: { filter: unknown; cursor: unknown; pageSize: unknown },
  request?: Request,
): Promise<AdminAuditPage> {
  await requireAdminActor(request)
  const parsedFilter = AdminAuditFilterSchema.safeParse(input.filter)
  const filter = parsedFilter.success ? parsedFilter.data : createDefaultAdminAuditFilter()
  const pageSize = normalizePageSize(input.pageSize)
  const cursor = typeof input.cursor === 'string' ? input.cursor.slice(0, 200) : null
  const offset = Math.min(decodeAdminCursor(cursor), 1_000_000)
  const conditions = conditionsFor(filter)

  const rows = await getDatabase()
    .select()
    .from(schema.adminAuditEvents)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      filter.sort === 'oldest'
        ? asc(schema.adminAuditEvents.createdAt)
        : desc(schema.adminAuditEvents.createdAt),
      filter.sort === 'oldest'
        ? asc(schema.adminAuditEvents.id)
        : desc(schema.adminAuditEvents.id),
    )
    .limit(pageSize)
    .offset(offset)

  const actorIds = rows
    .map((row) => row.actorAccountId)
    .filter((id): id is string => id !== null)
  const directory = await loadAccountDirectory(actorIds)

  const entries: AdminAuditEntry[] = rows.map((row) => {
    const actorName =
      row.actorType === 'operator'
        ? 'Operator CLI'
        : row.actorType === 'system'
          ? 'System'
          : row.actorAccountId
            ? (directory.get(row.actorAccountId)?.fullName ?? 'Administrator')
            : 'Unknown actor'
    return {
      id: row.id,
      action: row.actionType,
      target: `${row.targetType} ${row.targetId.slice(0, 8)}`,
      performedBy: actorName,
      occurredAt: row.createdAt.toISOString(),
      result: row.outcome === 'succeeded' ? 'success' : 'failure',
      detail:
        row.outcome === 'succeeded'
          ? (row.reason ?? 'Completed')
          : `${row.outcome}${row.reason ? `: ${row.reason}` : ''}`,
    }
  })

  return {
    rows: entries,
    previousCursor: offset > 0 ? encodeAdminCursor(Math.max(0, offset - pageSize)) : null,
    nextCursor: rows.length === pageSize ? encodeAdminCursor(offset + pageSize) : null,
    actionTypes: await distinctActionTypes(),
    actors: await distinctActors(),
  }
}

async function distinctActionTypes(): Promise<string[]> {
  const rows = await getDatabase()
    .select({ actionType: schema.adminAuditEvents.actionType })
    .from(schema.adminAuditEvents)
    .groupBy(schema.adminAuditEvents.actionType)
    .orderBy(asc(schema.adminAuditEvents.actionType))
    .limit(100)
  return rows.map((row) => row.actionType)
}

async function distinctActors(): Promise<Array<{ id: string; name: string }>> {
  const rows = await getDatabase()
    .select({
      id: schema.accounts.id,
      name: schema.accounts.fullName,
      email: schema.user.email,
    })
    .from(schema.adminAuditEvents)
    .innerJoin(schema.accounts, eq(schema.accounts.id, schema.adminAuditEvents.actorAccountId))
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .groupBy(schema.accounts.id, schema.accounts.fullName, schema.user.email)
    .orderBy(asc(schema.accounts.fullName))
    .limit(100)
  return rows.map((row) => ({
    id: row.id,
    name: row.name.trim().length > 0 ? row.name : row.email,
  }))
}

/** Distinct action types present in the audit log, for the existing filter control. */
export async function listAdminAuditActionTypesOperation(request?: Request): Promise<string[]> {
  await requireAdminActor(request)
  const rows = await getDatabase()
    .select({ actionType: schema.adminAuditEvents.actionType })
    .from(schema.adminAuditEvents)
    .groupBy(schema.adminAuditEvents.actionType)
    .orderBy(asc(schema.adminAuditEvents.actionType))
  return rows.map((row) => row.actionType)
}
