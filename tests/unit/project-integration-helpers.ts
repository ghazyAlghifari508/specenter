import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { testUtils } from 'better-auth/plugins'
import { eq, inArray } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { buildContextualDefaultQuestions } from '@/features/discovery/content/discovery-fixtures'
import { createEmptyAnswer, type DiscoveryAnswer, type DiscoveryDraft } from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'

export interface ProjectIntegrationActor {
  userId: string
  email: string
  accountId: string
  request: Request
}

function createIntegrationAuth() {
  const secret = process.env.BETTER_AUTH_SECRET
  const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3002'
  if (!secret) {
    throw new Error('BETTER_AUTH_SECRET is required for project integration tests')
  }
  return betterAuth({
    database: drizzleAdapter(getDatabase(), {
      provider: 'pg',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    baseURL,
    secret,
    plugins: [testUtils()],
  })
}

export interface ProjectIntegrationActorOptions {
  /**
   * Effective plan seeded for the actor.
   *
   * Defaults to Pro (unlimited projects) so persistence/AI suites stay focused
   * on their own contract instead of commercial limits. P12 billing suites
   * request an explicit plan (Free by default for their actors).
   */
  planId?: 'free' | 'starter' | 'pro' | 'max'
}

/**
 * Creates an isolated Better Auth user + real signed session cookie. Session
 * resolution, account creation, ownership checks, and database writes all run
 * through the real application boundary.
 */
export async function createProjectIntegrationActor(
  label: string,
  options: ProjectIntegrationActorOptions = {},
): Promise<ProjectIntegrationActor> {
  const auth = createIntegrationAuth()
  const context = await auth.$context
  const suffix = globalThis.crypto.randomUUID()
  const user = context.test.createUser({
    email: `p04-${label}-${suffix}@example.test`,
    name: `P04 ${label}`,
    emailVerified: true,
  })
  await context.test.saveUser(user)
  const login = await context.test.login({ userId: user.id })
  const request = new Request('http://localhost:3000/api/project-integration', {
    headers: login.headers,
  })
  const { requireAuthenticatedAccount } = await import('@/server/auth/request-account')
  const account = await requireAuthenticatedAccount(request)

  const planId = options.planId ?? 'pro'
  if (planId !== 'free') {
    const now = new Date()
    await getDatabase()
      .insert(schema.subscriptions)
      .values({
        accountId: account.accountId,
        planId,
        status: 'active',
        billingInterval: 'monthly',
        periodStart: new Date(now.getTime() - 24 * 60 * 60 * 1000),
        periodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      })
      .onConflictDoNothing({ target: schema.subscriptions.accountId })
  }

  return {
    userId: user.id,
    email: user.email,
    accountId: account.accountId,
    request,
  }
}

export async function cleanupProjectIntegrationActors(
  actors: ProjectIntegrationActor[],
): Promise<void> {
  if (actors.length === 0) return
  const db = getDatabase()
  const accountIds = actors.map((actor) => actor.accountId)
  const userIds = actors.map((actor) => actor.userId)
  // Billing rows reference accounts and execution operations with restrict.
  await db.delete(schema.usageLedger).where(inArray(schema.usageLedger.accountId, accountIds))
  await db.delete(schema.usagePeriods).where(inArray(schema.usagePeriods.accountId, accountIds))
  const orderIds = db
    .select({ id: schema.paymentOrders.id })
    .from(schema.paymentOrders)
    .where(inArray(schema.paymentOrders.accountId, accountIds))
  await db
    .delete(schema.paymentEvents)
    .where(inArray(schema.paymentEvents.paymentOrderId, orderIds))
  await db.delete(schema.paymentOrders).where(inArray(schema.paymentOrders.accountId, accountIds))
  await db.delete(schema.subscriptions).where(inArray(schema.subscriptions.accountId, accountIds))
  const ownedProjects = await db
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(inArray(schema.projects.ownerId, accountIds))
  const projectIds = ownedProjects.map((project) => project.id)
  if (projectIds.length > 0) {
    // P08/P09 workspace artifacts reference projects and generation operations.
    await db
      .delete(schema.designVersions)
      .where(inArray(schema.designVersions.projectId, projectIds))
    await db
      .delete(schema.designArtifacts)
      .where(inArray(schema.designArtifacts.projectId, projectIds))
    await db
      .delete(schema.designDirections)
      .where(inArray(schema.designDirections.projectId, projectIds))
    await db.delete(schema.acVersions).where(inArray(schema.acVersions.projectId, projectIds))
    await db.delete(schema.acDocuments).where(inArray(schema.acDocuments.projectId, projectIds))
    await db.delete(schema.prdVersions).where(inArray(schema.prdVersions.projectId, projectIds))
    await db.delete(schema.prdDocuments).where(inArray(schema.prdDocuments.projectId, projectIds))
    await db.delete(schema.taskVersions).where(inArray(schema.taskVersions.projectId, projectIds))
    await db.delete(schema.taskArtifacts).where(inArray(schema.taskArtifacts.projectId, projectIds))
  }
  const operations = db
    .select({ id: schema.executionOperations.id })
    .from(schema.executionOperations)
    .where(inArray(schema.executionOperations.accountId, accountIds))
  await db.delete(schema.usageRecords).where(inArray(schema.usageRecords.accountId, accountIds))
  await db
    .delete(schema.executionOperationAttempts)
    .where(inArray(schema.executionOperationAttempts.operationId, operations))
  await db
    .delete(schema.executionOperations)
    .where(inArray(schema.executionOperations.accountId, accountIds))
  await db.delete(schema.projects).where(inArray(schema.projects.ownerId, accountIds))
  // Deleting the Better Auth user cascades sessions, OAuth links, accounts, and
  // onboarding preferences for only the test-owned users.
  await db.delete(schema.user).where(inArray(schema.user.id, userIds))
}

export function makeIntegrationProjectId(label = 'project'): string {
  return `proj_it_${label}_${globalThis.crypto.randomUUID().replaceAll('-', '_')}`
}

export function makeIntegrationDiscoveryDraft(
  overrides: Partial<DiscoveryDraft> = {},
): DiscoveryDraft {
  return {
    ideaText: 'A project idea for integration verification',
    categoryKey: 'generic',
    inferredName: 'Integration Project',
    analysisSummary: 'Focused integration verification scope.',
    currentQuestionIndex: 0,
    viewMode: 'questions',
    questions: [],
    answers: {},
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}

/**
 * A Discovery draft that satisfies the existing review completion rules
 * (every required baseline question answered, no unresolved conflicts).
 */
export function makeCompletableIntegrationDiscoveryDraft(
  overrides: Partial<DiscoveryDraft> = {},
  platform: ProjectPlatform = 'web',
): DiscoveryDraft {
  const ideaText = overrides.ideaText ?? 'A project idea for integration verification'
  const categoryKey = overrides.categoryKey ?? 'generic'
  const inferredName = overrides.inferredName ?? 'Integration Project'
  const analysisSummary = overrides.analysisSummary ?? 'Focused integration verification scope.'
  let baseline = buildContextualDefaultQuestions({ ideaText, answers: {}, platform })
  const answers: Record<string, DiscoveryAnswer> = {}
  for (const question of baseline) {
    if (question.id !== 'BL01' && question.id !== 'BL02' && question.id !== 'BL03') {
      continue
    }
    const option = question.options[0]
    answers[question.id] = option
      ? { ...createEmptyAnswer(question.id), selectedIds: [option.id] }
      : { ...createEmptyAnswer(question.id), otherSelected: true, otherText: 'Primary users' }
  }
  baseline = buildContextualDefaultQuestions({ ideaText, answers, platform })
  for (const question of baseline) {
    if (answers[question.id]) {
      continue
    }
    if (question.id === 'BL06') {
      const exclusiveId = question.exclusiveOptionIds?.[0] ?? question.options[0]?.id
      answers[question.id] = exclusiveId
        ? { ...createEmptyAnswer(question.id), selectedIds: [exclusiveId] }
        : { ...createEmptyAnswer(question.id), optionalDeclined: true }
      continue
    }
    if (question.type === 'single-choice' || question.type === 'multiple-choice') {
      const option = question.options[0]
      answers[question.id] = option
        ? { ...createEmptyAnswer(question.id), selectedIds: [option.id] }
        : {
            ...createEmptyAnswer(question.id),
            otherSelected: true,
            otherText: 'Primary capability',
          }
      continue
    }
    answers[question.id] = {
      ...createEmptyAnswer(question.id),
      freeText: 'Confirmed requirement',
    }
  }
  return {
    ideaText,
    categoryKey,
    inferredName,
    analysisSummary,
    currentQuestionIndex: 0,
    currentSection: 'details',
    sequenceVersion: 2,
    viewMode: 'review',
    questions: [],
    answers,
    resolvedConflictIds: [],
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}

/** Simulates an already completed worker operation for persistence-only integration suites. */
export async function storeSuccessfulFeatureOperation(
  handoff: import('@/schemas/tech-stack').FeatureGenerationHandoff,
): Promise<void> {
  const db = getDatabase()
  const [project] = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, handoff.projectId))
  if (!project) throw new Error('Expected test project before seeding Feature Generation')
  await db.insert(schema.executionOperations).values({
    id: handoff.operationId,
    accountId: project.ownerId,
    projectId: project.id,
    operationType: 'tech-stack.generate-features',
    executionMode: 'worker',
    status: 'succeeded',
    modelId: 'integration-fixture',
    requestFingerprint: handoff.operationId,
    executableInput: {
      projectId: project.id,
      expectedDiscoveryRevision: handoff.discoveryRevision,
      expectedDiscoveryWriteRevision: project.discoveryWriteRevision,
      expectedStackRevision: handoff.stackRevision,
      expectedStackWriteRevision: project.techStackWriteRevision,
      expectedProjectRevision: project.revision,
    },
    result: { operationType: 'tech-stack.generate-features', result: handoff },
    completedAt: new Date(),
  })
}
