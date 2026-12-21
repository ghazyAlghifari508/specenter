import { eq, inArray, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { CATALOG_BY_ID } from '@/features/tech-stack/content/technology-catalog'
import {
  detectRecommendationTemplate,
  getTemplateCategoryIds,
} from '@/features/tech-stack/content/recommendation-fixtures'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import { completeDiscovery, createDraftProject } from '@/server/project-lifecycle'
import { registerOperation } from '@/server/ai/operations-store'
import {
  makeCompletableIntegrationDiscoveryDraft,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'

/** Shared deterministic fixtures for P11 reliability integration suites. */

export function catalogTechnologyFor(categoryId: string): string {
  const technology = Object.values(CATALOG_BY_ID).find(
    (candidate) => candidate.categoryId === categoryId,
  )
  if (!technology) throw new Error(`Missing catalog fixture for ${categoryId}`)
  return technology.id
}

export function modelOutputFor(confirmed: ConfirmedDiscoveryContext) {
  const templateKey = detectRecommendationTemplate(confirmed)
  const categories = getTemplateCategoryIds(templateKey)
  return {
    templateKey,
    output: {
      selections: categories.map((categoryId) => ({
        categoryId,
        technologyId: catalogTechnologyFor(categoryId),
        rationale: `Worker rationale for ${categoryId}.`,
      })),
      summary: 'Worker-recommended stack for the confirmed project.',
    },
  }
}

export function structuredResponse(
  output: unknown,
  usage: Record<string, number> | undefined = {
    inputTokens: 15,
    outputTokens: 9,
    totalTokens: 24,
  },
) {
  return {
    output,
    usage,
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

export async function seedConfirmedProject(actor: ProjectIntegrationActor, label: string) {
  const ideaText = 'Personal finance web application for daily expenses and monthly budgets.'
  const draft = makeCompletableIntegrationDiscoveryDraft({
    ideaText,
    inferredName: `${label} App`,
    analysisSummary: `Summary for ${label}.`,
    categoryKey: 'finance-fintrack',
  })
  const created = await createDraftProject(
    {
      projectId: makeIntegrationProjectId(label),
      name: `${label} App`,
      description: ideaText,
      discoveryDraft: draft,
    },
    actor.request,
  )
  if (!created.ok) throw new Error(`Could not seed project: ${created.reason}`)
  const completed = await completeDiscovery(
    {
      projectId: created.project.id,
      draft,
      expectedRevision: created.project.revision ?? 0,
      expectedWriteRevision: created.project.discoveryWriteRevision ?? 0,
    },
    actor.request,
  )
  if (!completed.ok) throw new Error(`Could not complete discovery: ${completed.reason}`)
  const confirmed = completed.project.confirmedDiscovery
  if (!confirmed) throw new Error('Expected confirmed discovery')
  return { project: completed.project, confirmed }
}

export async function registerWorkerOperation(
  actor: ProjectIntegrationActor,
  options: {
    operationId?: string
    projectId?: string | null
    operationType?: 'tech-stack.recommend-stack' | 'spec.generate-document'
  } = {},
): Promise<string> {
  const operationId = options.operationId ?? globalThis.crypto.randomUUID()
  const registration = await registerOperation({
    operationId,
    accountId: actor.accountId,
    projectId: options.projectId ?? null,
    operationType: options.operationType ?? 'tech-stack.recommend-stack',
    executionMode: 'worker',
    modelId: 'test-model',
    requestFingerprint: `fingerprint-${operationId}`,
    sourceRevisions: {},
    executableInput: null,
  })
  if (registration.status !== 'created') {
    throw new Error(`Could not register worker operation: ${registration.status}`)
  }
  return operationId
}

/** Backdates the lease so recovery treats the execution as abandoned. */
export async function expireOperationLease(operationId: string): Promise<void> {
  await getDatabase()
    .update(schema.executionOperations)
    .set({ leaseExpiresAt: sql`now() - interval '1 second'` })
    .where(eq(schema.executionOperations.id, operationId))
}

/** Deletes test-owned AI operation rows (usage and attempts first). */
export async function cleanupAiOperationsForAccounts(accountIds: readonly string[]): Promise<void> {
  if (accountIds.length === 0) return
  const db = getDatabase()
  const ids = [...accountIds]
  await db.delete(schema.usageRecords).where(inArray(schema.usageRecords.accountId, ids))
  await db
    .delete(schema.executionOperationAttempts)
    .where(
      inArray(
        schema.executionOperationAttempts.operationId,
        db
          .select({ id: schema.executionOperations.id })
          .from(schema.executionOperations)
          .where(inArray(schema.executionOperations.accountId, ids)),
      ),
    )
  await db
    .delete(schema.executionOperations)
    .where(inArray(schema.executionOperations.accountId, ids))
}
