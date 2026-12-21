// @vitest-environment node
/**
 * Shared P13 administrative fixtures on the real PostgreSQL path.
 *
 * Every record is test-owned: actors are disposable Better Auth users, and
 * cleanup removes only rows referencing those accounts.
 */
import { eq, inArray, or } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
  type ProjectIntegrationActorOptions,
} from './project-integration-helpers'

export interface P13Actor extends ProjectIntegrationActor {
  isAdmin: boolean
}

export async function createP13Actor(
  label: string,
  options: ProjectIntegrationActorOptions & { isAdmin?: boolean } = {},
): Promise<P13Actor> {
  const actor = await createProjectIntegrationActor(`p13-${label}`, options)
  if (options.isAdmin) {
    await getDatabase()
      .update(schema.accounts)
      .set({ isAdmin: true })
      .where(eq(schema.accounts.id, actor.accountId))
  }
  return { ...actor, isAdmin: Boolean(options.isAdmin) }
}

export async function setAdministratorFlag(accountId: string, isAdmin: boolean): Promise<void> {
  await getDatabase()
    .update(schema.accounts)
    .set({ isAdmin, updatedAt: new Date() })
    .where(eq(schema.accounts.id, accountId))
}

/**
 * Deletes P13-owned rows before the shared project/billing cleanup. Audit rows
 * referenced by actor and restrictions referenced by account would otherwise
 * block the Better Auth user cascade.
 */
export async function cleanupP13Actors(actors: readonly P13Actor[]): Promise<void> {
  if (actors.length === 0) return
  const db = getDatabase()
  const accountIds = actors.map((actor) => actor.accountId)
  await db
    .delete(schema.adminAuditEvents)
    .where(
      or(
        inArray(schema.adminAuditEvents.actorAccountId, accountIds),
        inArray(schema.adminAuditEvents.targetId, accountIds),
      ),
    )
  await db
    .delete(schema.accountRestrictions)
    .where(inArray(schema.accountRestrictions.accountId, accountIds))
  await cleanupProjectIntegrationActors([...actors])
}

export function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000)
}

export async function seedRestriction(input: {
  accountId: string
  kind: 'suspended' | 'banned'
  startsAt?: Date
  endsAt?: Date | null
  status?: 'active' | 'restored' | 'expired' | 'superseded'
  reason?: string
  createdByAccountId?: string | null
}): Promise<string> {
  const startsAt = input.startsAt ?? hoursFromNow(-2)
  const status = input.status ?? 'active'
  const [row] = await getDatabase()
    .insert(schema.accountRestrictions)
    .values({
      accountId: input.accountId,
      kind: input.kind,
      status,
      reason: input.reason ?? 'Focused P13 verification',
      startsAt,
      endsAt:
        input.kind === 'banned'
          ? null
          : (input.endsAt ?? new Date(startsAt.getTime() + 24 * 60 * 60 * 1000)),
      createdByAccountId: input.createdByAccountId ?? null,
      closedAt: status === 'active' ? null : new Date(),
      closeReason: status === 'active' ? null : 'Test materialization',
    })
    .returning({ id: schema.accountRestrictions.id })
  if (!row) throw new Error('Failed to seed restriction')
  return row.id
}
