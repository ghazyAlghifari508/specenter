import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { StructuredGenerator } from '@/server/ai/execution'
import { evaluateAiOperationAccess } from '@/server/ai/access-policy'
import { suggestWorkspaceForAccount } from '@/server/ai/workspace-suggestions'
import { saveSpecDocument } from '@/server/projects/workspace-operations'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP10BuildProject, type P10BuildFixture } from './p10-project-fixture'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

function answer(labels: string[]) {
  const output = {
    suggestions: labels.map((label) => ({
      label,
      prompt: `Extend the garden planner: ${label.toLowerCase()} for gardeners who manage several plots.`,
      icon: 'add',
    })),
  }
  return {
    output,
    usage: { inputTokens: 60, outputTokens: 40, totalTokens: 100 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

describe.runIf(databaseConfigured)('workspace suggestions on real PostgreSQL', () => {
  let actor: ProjectIntegrationActor
  let other: ProjectIntegrationActor
  let fixture: P10BuildFixture
  const provider = vi.fn<StructuredGenerator>()
  const overrides = {
    structuredGenerator: provider,
    limits: { timeoutMs: 20_000, backoffBaseMs: 0 },
  }
  const suggest = (
    input: Omit<Parameters<typeof suggestWorkspaceForAccount>[1], 'projectId'>,
    accountId = actor.accountId,
  ) => suggestWorkspaceForAccount(accountId, { projectId: fixture.projectId, ...input }, overrides)

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('suggest-owner')
    other = await createProjectIntegrationActor('suggest-other')
    fixture = await createP10BuildProject(actor, 'suggestions')
  }, 60_000)

  beforeEach(() => {
    provider.mockReset()
    provider.mockResolvedValue(answer(['Add watering reminders', 'Plan crop rotation']))
  })

  afterAll(async () => {
    await cleanupProjectIntegrationActors([actor, other].filter(Boolean))
    await closeDatabase()
  })

  it('asks once per content and again after the artifact changed', async () => {
    const first = await suggest({ target: 'prd' })
    expect(first).toMatchObject({
      ok: true,
      result: {
        target: 'prd',
        suggestions: [{ label: 'Add watering reminders' }, { label: 'Plan crop rotation' }],
      },
    })
    expect(await suggest({ target: 'prd' })).toEqual(first)
    expect(provider).toHaveBeenCalledTimes(1)
    expect(provider.mock.calls[0]![0].prompt).toContain('Record a planting with a plot')

    const state = fixture.project.prdWorkspaceState!
    const saved = await saveSpecDocument(
      {
        projectId: fixture.projectId,
        document: {
          content: {
            ...state.document.content,
            content: [
              ...(state.document.content.content ?? []),
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Plots can be shared with a neighbour.' }],
              },
            ],
          },
          sectionMappings: state.document.sectionMappings,
        },
        expectedWriteRevision: fixture.project.prdWriteRevision!,
      },
      actor.request,
    )
    if (!saved.ok) throw new Error(saved.reason)
    expect(await suggest({ target: 'prd' })).toMatchObject({ ok: true })
    expect(provider).toHaveBeenCalledTimes(2)
    expect(provider.mock.calls[1]![0].prompt).toContain('shared with a neighbour')
  })

  it('reads the open workspace and the selected part from the saved artifacts', async () => {
    await suggest({ target: 'ac' })
    await suggest({ target: 'design' })
    await suggest({ target: 'design', selection: { kind: 'screen', screenId: fixture.screenId } })
    const [ac, design, selected] = provider.mock.calls.map(([request]) => request.prompt)
    expect(ac).toContain('"workspace":"ac"')
    expect(ac).not.toContain('Two plots are ready for planting.')
    expect(design).toContain('Two plots are ready for planting.')
    expect(design).not.toContain('"selection"')
    expect(selected).toContain('"selection":{"screen":"Garden dashboard"')
  })

  it('replaces checks of the artifact within the same bounded operation', async () => {
    provider.mockReset()
    provider
      .mockResolvedValueOnce(answer(['Find missing screens', 'Review overlapping criteria']))
      .mockResolvedValueOnce(answer(['Show frost warnings', 'Compare plot yields']))
    const outcome = await suggest({
      target: 'design',
      selection: { kind: 'screen', screenId: fixture.screenId, element: 'Record planting' },
    })
    expect(outcome).toMatchObject({
      ok: true,
      result: { suggestions: [{ label: 'Show frost warnings' }, { label: 'Compare plot yields' }] },
    })
    expect(provider).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(provider.mock.calls[1]![0])).toContain('Find missing screens')
  })

  it('refuses other accounts and artifacts that do not exist', async () => {
    expect(await suggest({ target: 'prd' }, other.accountId)).toMatchObject({
      ok: false,
      reason: 'not-found',
    })
    expect(await suggest({ target: 'tasks' })).toMatchObject({ ok: false, reason: 'invalid' })
    expect(provider).not.toHaveBeenCalled()
  })

  it('never takes a place from requests the user is waiting for', async () => {
    const background = Array.from({ length: 3 }, () => ({
      accountId: actor.accountId,
      projectId: fixture.projectId,
      operationType: 'workspace.suggest' as const,
      executionMode: 'interactive' as const,
      status: 'running' as const,
      modelId: 'test',
      requestFingerprint: globalThis.crypto.randomUUID(),
    }))
    await getDatabase().insert(schema.executionOperations).values(background)
    const access = (operationType: 'workspace.assist' | 'workspace.suggest') =>
      evaluateAiOperationAccess({
        accountId: actor.accountId,
        projectId: fixture.projectId,
        operationType,
      })
    expect(await access('workspace.assist')).toEqual({ allowed: true })
    expect(await access('workspace.suggest')).toEqual({
      allowed: false,
      reason: 'concurrency-limit',
    })
  })
})
