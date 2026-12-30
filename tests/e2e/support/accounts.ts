import { eq } from 'drizzle-orm'
import type { BrowserContext } from '@playwright/test'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { StructuredGenerator } from '@/server/ai/execution'
import { startBuildGenerationForAccount } from '@/server/ai/build-operations'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import { acceptBuildGeneration } from '@/server/projects/workspace-operations'
import { createP10BuildProject } from '../../unit/p10-project-fixture'
import {
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from '../../unit/project-integration-helpers'
import { answerFor } from './ai-answers'
import { E2E_BASE_URL } from './environment'

export interface E2eAccount extends ProjectIntegrationActor {
  name: string
}

export interface E2eAccountOptions {
  name?: string
  onboarded?: boolean
  isAdmin?: boolean
  planId?: 'free' | 'pro'
}

/** Creates an account of its own for one test; tests never share records. */
export async function createAccount(options: E2eAccountOptions = {}): Promise<E2eAccount> {
  const { name = 'Jordan Lee', onboarded = true, isAdmin = false, planId = 'pro' } = options
  const actor = await createProjectIntegrationActor('e2e', { planId })
  const db = getDatabase()
  await db.update(schema.user).set({ name }).where(eq(schema.user.id, actor.userId))
  // Every real account is linked to the provider it signed up with.
  const providerLink = globalThis.crypto.randomUUID()
  await db.insert(schema.account).values({
    id: providerLink,
    userId: actor.userId,
    providerId: 'google',
    accountId: providerLink,
  })
  await db
    .update(schema.accounts)
    .set({
      fullName: name,
      isAdmin,
      onboardingStatus: onboarded ? 'completed' : 'not-started',
    })
    .where(eq(schema.accounts.id, actor.accountId))
  return { ...actor, name }
}

/** Gives the browser the account's real, signed Better Auth session cookie. */
export async function signIn(context: BrowserContext, account: E2eAccount): Promise<void> {
  const header = account.request.headers.get('cookie') ?? ''
  await context.addCookies(
    header.split('; ').map((pair) => {
      const separator = pair.indexOf('=')
      return {
        name: pair.slice(0, separator),
        value: encodeURIComponent(pair.slice(separator + 1)),
        url: E2E_BASE_URL,
        httpOnly: true,
        sameSite: 'Lax' as const,
      }
    }),
  )
}

/** A project with a committed Spec, acceptance criteria, Design and Build plan. */
export async function createCompletedProject(account: E2eAccount, label: string) {
  const fixture = await createP10BuildProject(account, label)
  const { project, projectId } = fixture
  const structuredGenerator: StructuredGenerator = async ({ system, prompt }) => {
    const output = answerFor(system, prompt)
    return { output, usage: undefined, text: JSON.stringify(output), finishReason: 'stop' }
  }
  const overrides = { structuredGenerator }
  const operationId = globalThis.crypto.randomUUID()
  const started = await startBuildGenerationForAccount(
    account.accountId,
    {
      projectId,
      operationId,
      expectedProjectRevision: project.revision ?? 0,
      expectedSpecDocumentRevision: project.prdWorkspaceState!.document.documentRevision,
      expectedSpecMeaningfulRevision: project.prdWorkspaceState!.document.meaningfulRevision,
      expectedSpecWriteRevision: project.prdWriteRevision!,
      expectedAcRevision: project.acWorkspaceState!.revision,
      expectedAcWriteRevision: project.acWriteRevision!,
    },
    overrides,
    // Run here instead of in the worker, so the project is complete on return.
    async () => globalThis.crypto.randomUUID(),
  )
  if (!started.ok) throw new Error(started.reason)
  const outcome = await runDurableAiOperationJob({ operationId }, { overrides })
  if (outcome.status === 'failed') throw new Error(outcome.reason)
  const accepted = await acceptBuildGeneration({ projectId, operationId }, account.request)
  if (!accepted.ok) throw new Error(accepted.reason)
  return { ...fixture, project: accepted.project }
}
