import { and, eq, isNull } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'

/** Reads what the application really stored, for assertions after a UI action. */

export async function findAccountByEmail(email: string) {
  const [row] = await getDatabase()
    .select({ account: schema.accounts })
    .from(schema.accounts)
    .innerJoin(schema.user, eq(schema.user.id, schema.accounts.userId))
    .where(eq(schema.user.email, email))
  if (!row) throw new Error('The account was not created')
  return row.account
}

/** The account's projects; a deleted project is only marked as deleted. */
export async function findProjects(accountId: string) {
  return getDatabase()
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.ownerId, accountId), isNull(schema.projects.deletedAt)))
}

export async function findPaymentOrders(accountId: string) {
  return getDatabase()
    .select()
    .from(schema.paymentOrders)
    .where(eq(schema.paymentOrders.accountId, accountId))
}

export async function findSubscription(accountId: string) {
  const [row] = await getDatabase()
    .select()
    .from(schema.subscriptions)
    .where(eq(schema.subscriptions.accountId, accountId))
  return row ?? null
}

export async function findOnboardingPreferences(accountId: string) {
  const [row] = await getDatabase()
    .select()
    .from(schema.onboardingPreferences)
    .where(eq(schema.onboardingPreferences.accountId, accountId))
  return row ?? null
}

export async function findSpecText(projectId: string) {
  const [row] = await getDatabase()
    .select({ content: schema.prdDocuments.content })
    .from(schema.prdDocuments)
    .where(eq(schema.prdDocuments.projectId, projectId))
  return JSON.stringify(row?.content ?? null)
}

export async function findBuildView(projectId: string) {
  const [row] = await getDatabase()
    .select({ activeView: schema.taskArtifacts.activeView })
    .from(schema.taskArtifacts)
    .where(eq(schema.taskArtifacts.projectId, projectId))
  return row?.activeView ?? null
}
