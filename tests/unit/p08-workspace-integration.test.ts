import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { eq } from 'drizzle-orm'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import type { StructuredGenerator, StructuredStreamGenerator } from '@/server/ai/execution'
import {
  cancelAiOperationOperation,
  getAiOperationStatusOperation,
} from '@/server/ai/operation-control'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import { startSpecGenerationForAccount } from '@/server/ai/spec-operations'
import { getOperationById, listUsageRecordsForOperation } from '@/server/ai/operations-store'
import { OperationProgressSchema } from '@/schemas/ai'
import { mutatePlanningArtifact } from '@/server/projects/planning-artifacts'
import { resolveProjectWireframe } from '@/features/wireframe/domain/wireframe-migration'
import { startAcGenerationForAccount } from '@/server/ai/ac-operations'
import { getProject } from '@/server/project-lifecycle'
import {
  acceptAcGeneration,
  acceptSpecGeneration,
  createSpecVersion,
  restoreSpecVersion,
  saveAcDocument,
  saveSpecDocument,
} from '@/server/projects/workspace-operations'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP08PlanningProject } from './p08-project-fixture'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

function response(output: unknown) {
  return {
    output,
    usage: { inputTokens: 60, outputTokens: 40, totalTokens: 100 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

describe.runIf(databaseConfigured)('P08 durable Spec and AC workflow on real PostgreSQL', () => {
  let actor: ProjectIntegrationActor
  let other: ProjectIntegrationActor
  const provider = vi.fn<StructuredGenerator>()
  const overrides = {
    structuredGenerator: provider,
    limits: { timeoutMs: 15_000, backoffBaseMs: 0 },
  }
  let featureId = ''
  let requirementId = ''
  let specAttempts = 0

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('p08-owner')
    other = await createProjectIntegrationActor('p08-other')
  })

  afterAll(async () => {
    await cleanupProjectIntegrationActors([actor, other].filter(Boolean))
    await closeDatabase()
  })

  /**
   * Delivers one durable job directly to the real worker handler against
   * PostgreSQL. pg-boss pickup is covered by the shared worker suites and the
   * opt-in live suite; this keeps deterministic Spec/AC coverage isolated from
   * the single shared test queue.
   */
  async function runJob(operationId: string) {
    const outcome = await runDurableAiOperationJob({ operationId }, { overrides })
    if (outcome.status === 'failed') {
      throw new Error(`Worker failed: ${outcome.reason}`)
    }
    return outcome
  }

  const fakeEnqueue = async () => globalThis.crypto.randomUUID()

  function deferred() {
    let resolve: () => void = () => undefined
    const promise = new Promise<void>((done) => {
      resolve = done
    })
    return { promise, resolve }
  }

  it('generates, accepts, persists, versions and drifts Spec and AC', async () => {
    // ── Setup: a real planning chain through the P07 features stage ─────
    const fixture = await createP08PlanningProject(actor, 'workspace')
    const projectId = fixture.projectId
    const name = fixture.projectName
    featureId = fixture.featureId

    // ── Provider doubles: one invalid Spec output (bounded repair), then valid
    provider.mockImplementation(async (request) => {
      if (request.system.includes('acceptance criteria')) {
        return response({
          criteria: [
            {
              title: 'Record a planting with a valid quantity',
              criterionKind: 'scenario',
              givenText: 'The plot workspace is open.',
              whenText: 'The user records a planting with a positive quantity.',
              thenText: 'The planting is saved and listed under the plot.',
              scenarioType: 'happy-path',
              featureRef: featureId,
              requirementRefs: requirementId ? [requirementId] : [],
            },
            {
              title: 'Reject a non-positive planting quantity',
              criterionKind: 'rule',
              statement: 'A planting quantity must be greater than zero.',
              featureRef: featureId,
              requirementRefs: requirementId ? [requirementId] : [],
            },
            {
              title: 'Project-wide data retention boundary',
              criterionKind: 'scenario',
              givenText: 'A project is archived.',
              whenText: 'The user lists active projects.',
              thenText: 'The archived project is excluded from active results.',
              scenarioType: 'access-control',
              featureRef: null,
              requirementRefs: [],
            },
          ],
          document: {
            scope: [{ kind: 'paragraph', text: 'Covers planting and retention behavior.' }],
          },
        })
      }
      specAttempts += 1
      if (specAttempts === 1) {
        return response({
          title: 'Invalid draft',
          summary: 'Invalid draft.',
          sections: [
            {
              heading: 'Overview',
              level: 2,
              featureRefs: ['invented_feature'],
              blocks: [{ kind: 'paragraph', text: 'Invalid reference.' }],
            },
            {
              heading: 'Details',
              level: 2,
              featureRefs: [],
              blocks: [{ kind: 'paragraph', text: 'Details.' }],
            },
          ],
        })
      }
      return response({
        title: `${name} specification`,
        summary: 'Garden planning with plot, planting and harvest workflows.',
        sections: [
          {
            heading: 'Product overview',
            level: 2,
            featureRefs: [],
            blocks: [
              {
                kind: 'paragraph',
                text: 'Garden Plot Manager helps gardeners plan **plots**, record plantings and review harvests.',
              },
            ],
          },
          {
            heading: 'Planting management',
            level: 2,
            featureRefs: [featureId],
            blocks: [
              {
                kind: 'list',
                ordered: false,
                items: ['Record a planting with a plot and quantity.', 'List plantings per plot.'],
              },
              {
                kind: 'table',
                headers: ['Field', 'Rule'],
                rows: [
                  ['quantity', 'greater than zero'],
                  ['plot', 'must exist'],
                ],
              },
            ],
          },
          {
            heading: 'Access boundaries',
            level: 2,
            featureRefs: [],
            blocks: [
              {
                kind: 'paragraph',
                text: 'Only the owning gardener can read or edit a plot.',
              },
            ],
          },
        ],
      })
    })

    // ── Durable Spec generation ─────────────────────────────────────────
    const specRequest = { projectId, confirmWithoutWireframe: true }
    expect(
      await startSpecGenerationForAccount(other.accountId, specRequest, overrides, async () =>
        globalThis.crypto.randomUUID(),
      ),
    ).toMatchObject({ ok: false, reason: 'not-found' })
    const startedSpec = await startSpecGenerationForAccount(
      actor.accountId,
      specRequest,
      overrides,
      fakeEnqueue,
    )
    if (!startedSpec.ok) throw new Error(startedSpec.reason)
    const specOperationId = startedSpec.operationId
    // Idempotent registration of the same request.
    expect(
      await startSpecGenerationForAccount(actor.accountId, specRequest, overrides, fakeEnqueue),
    ).toEqual({
      ok: true,
      operationId: specOperationId,
    })
    await runJob(specOperationId)
    expect(
      await runDurableAiOperationJob({ operationId: specOperationId }, { overrides }),
    ).toMatchObject({ status: 'skipped', reason: 'not-queued' })
    const specStatus = await getAiOperationStatusOperation(
      { operationId: specOperationId },
      actor.request,
    )
    expect(specStatus).toMatchObject({ ok: true, operation: { status: 'succeeded' } })
    if (!specStatus.ok || !specStatus.operation.result) throw new Error('Missing Spec result')
    expect(specStatus.operation.result.operationType).toBe('spec.generate-document')
    expect(
      await getAiOperationStatusOperation({ operationId: specOperationId }, other.request),
    ).toMatchObject({ ok: false, reason: 'not-found' })

    // Forged/missing acceptance identities are rejected.
    expect(
      await acceptSpecGeneration(
        { projectId, operationId: globalThis.crypto.randomUUID() },
        actor.request,
      ),
    ).toMatchObject({ ok: false })
    expect(
      await acceptSpecGeneration({ projectId, operationId: specOperationId }, other.request),
    ).toMatchObject({ ok: false })
    expect(
      await acceptSpecGeneration(
        {
          projectId: makeIntegrationProjectId('p08-wrong-project'),
          operationId: specOperationId,
        },
        actor.request,
      ),
    ).toMatchObject({ ok: false })

    const acceptedSpec = await acceptSpecGeneration(
      { projectId, operationId: specOperationId },
      actor.request,
    )
    if (!acceptedSpec.ok) throw new Error(acceptedSpec.reason)
    expect(acceptedSpec.project.planningStage).toBe('workspace')
    expect(acceptedSpec.project.prdWriteRevision).toBe(1)
    expect(acceptedSpec.project.prdWorkspaceState?.versions).toHaveLength(1)
    expect(acceptedSpec.project.prdWorkspaceState?.versions[0]?.source).toBe('generated')
    const acceptedDocument = acceptedSpec.project.prdWorkspaceState!.document
    requirementId = extractTocHeadings(acceptedDocument.content)[1]?.sectionId ?? ''
    // The P07 prototype handoff document is not the accepted Spec.
    expect(acceptedDocument.content.content?.[0]?.type).toBe('heading')
    expect(acceptedSpec.project.initialPrdHandoff?.sections.length).toBeGreaterThan(0)

    // Duplicate acceptance preserves current state.
    const repeatedSpec = await acceptSpecGeneration(
      { projectId, operationId: specOperationId },
      actor.request,
    )
    expect(repeatedSpec).toMatchObject({
      ok: true,
      project: { prdWriteRevision: 1 },
    })

    // ── Spec editing, stale writes, checkpoint and restore ─────────────
    const paragraphIndex = acceptedDocument.content.content!.findIndex(
      (node) => node.type === 'paragraph',
    )
    expect(paragraphIndex).toBeGreaterThanOrEqual(0)
    const replaceParagraph = (content: typeof acceptedDocument.content, value: string) => ({
      ...content,
      content: content.content!.map((node, index) =>
        index === paragraphIndex
          ? { ...node, content: [{ type: 'text' as const, text: value }] }
          : node,
      ),
    })
    const editedContent = replaceParagraph(
      acceptedDocument.content,
      'A manually revised requirement sentence.',
    )
    const saveInput = {
      projectId,
      document: { content: editedContent, sectionMappings: acceptedDocument.sectionMappings },
      expectedWriteRevision: 1,
    }
    const savedSpec = await saveSpecDocument(saveInput, actor.request)
    if (!savedSpec.ok) throw new Error(savedSpec.reason)
    expect(savedSpec.project.prdWriteRevision).toBe(2)
    expect(
      savedSpec.project.prdWorkspaceState?.document.content.content?.[paragraphIndex],
    ).toMatchObject({ content: [{ text: 'A manually revised requirement sentence.' }] })
    // Duplicate acceptance after manual editing returns the edited state.
    expect(
      await acceptSpecGeneration({ projectId, operationId: specOperationId }, actor.request),
    ).toMatchObject({
      ok: true,
      project: {
        prdWorkspaceState: {
          document: { content: editedContent },
        },
      },
    })
    // Stale write with the old revision is rejected.
    expect(await saveSpecDocument(saveInput, actor.request)).toEqual({
      ok: false,
      reason: 'stale',
    })
    // Cross-account writes are indistinguishable from missing.
    expect(
      await saveSpecDocument({ ...saveInput, expectedWriteRevision: 2 }, other.request),
    ).toMatchObject({ ok: false })

    const checkpoint = await createSpecVersion(
      { projectId, expectedWriteRevision: 2, source: 'manual' },
      actor.request,
    )
    if (!checkpoint.ok) throw new Error(checkpoint.reason)
    expect(checkpoint.project.prdWorkspaceState?.versions).toHaveLength(2)
    const originalVersionId = checkpoint.project.prdWorkspaceState!.versions[0]!.id
    const restoredSpec = await restoreSpecVersion(
      { projectId, versionId: originalVersionId, expectedWriteRevision: 2 },
      actor.request,
    )
    if (!restoredSpec.ok) throw new Error(restoredSpec.reason)
    expect(restoredSpec.project.prdWriteRevision).toBe(3)
    expect(restoredSpec.project.prdWorkspaceState?.document.content).toEqual(
      acceptedDocument.content,
    )
    expect(restoredSpec.project.prdWorkspaceState?.versions.at(-1)?.source).toBe('restored')
    expect(restoredSpec.project.prdWorkspaceState?.versions.at(-1)?.restoredFromVersionId).toBe(
      originalVersionId,
    )
    // Historical snapshot is unchanged.
    const [historicalRow] = await getDatabase()
      .select()
      .from(schema.prdVersions)
      .where(eq(schema.prdVersions.id, originalVersionId))
    expect(historicalRow?.content).toEqual(acceptedDocument.content)
    // Restoring with a stale write revision is rejected.
    expect(
      await restoreSpecVersion(
        { projectId, versionId: originalVersionId, expectedWriteRevision: 2 },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })

    // ── AC generation from the canonical Spec ──────────────────────────
    const currentSpec = await getProject({ projectId }, actor.request)
    if (!currentSpec.ok) throw new Error(currentSpec.reason)
    const currentDocument = currentSpec.project.prdWorkspaceState!.document
    const currentWriteRevision = currentSpec.project.prdWriteRevision!
    const acOperationId = globalThis.crypto.randomUUID()
    const acRequest = {
      projectId,
      operationId: acOperationId,
      expectedPrdRevision: currentDocument.documentRevision,
      expectedMeaningfulPrdRevision: currentDocument.meaningfulRevision,
      expectedPrdWriteRevision: currentWriteRevision,
    }
    expect(
      await startAcGenerationForAccount(other.accountId, acRequest, overrides, async () =>
        globalThis.crypto.randomUUID(),
      ),
    ).toMatchObject({ ok: false, reason: 'not-found' })
    expect(
      await startAcGenerationForAccount(actor.accountId, acRequest, overrides, fakeEnqueue),
    ).toEqual({
      ok: true,
      operationId: acOperationId,
    })
    await runJob(acOperationId)
    expect(
      await acceptAcGeneration({ projectId, operationId: specOperationId }, actor.request),
    ).toMatchObject({ ok: false })
    const acceptedAc = await acceptAcGeneration(
      { projectId, operationId: acOperationId },
      actor.request,
    )
    if (!acceptedAc.ok) throw new Error(acceptedAc.reason)
    expect(acceptedAc.project.acWriteRevision).toBe(1)
    expect(acceptedAc.project.acWorkspaceState?.criteria.length).toBe(3)
    expect(acceptedAc.project.acWorkspaceState?.versions).toHaveLength(1)
    expect(acceptedAc.project.acWorkspaceState?.source?.sourcePrdRevision).toBe(
      currentDocument.documentRevision,
    )
    expect(
      await acceptAcGeneration({ projectId, operationId: acOperationId }, actor.request),
    ).toMatchObject({ ok: true, project: { acWriteRevision: 1 } })

    // ── AC editing, stale write, checkpoint, restore ───────────────────
    const acState = acceptedAc.project.acWorkspaceState!
    const editedCriteria = acState.criteria.map((criterion, index) =>
      index === 0 ? { ...criterion, title: 'Manually revised criterion title' } : criterion,
    )
    const savedAc = await saveAcDocument(
      {
        projectId,
        criteria: editedCriteria,
        expectedWriteRevision: 1,
      },
      actor.request,
    )
    if (!savedAc.ok) throw new Error(savedAc.reason)
    expect(savedAc.project.acWriteRevision).toBe(2)
    expect(savedAc.project.acWorkspaceState?.criteria[0]?.title).toBe(
      'Manually revised criterion title',
    )
    // Duplicate acceptance after manual editing preserves the edit.
    const repeatedAc = await acceptAcGeneration(
      { projectId, operationId: acOperationId },
      actor.request,
    )
    expect(repeatedAc).toMatchObject({ ok: true })
    if (!repeatedAc.ok) throw new Error(repeatedAc.reason)
    expect(repeatedAc.project.acWorkspaceState?.criteria[0]?.title).toBe(
      'Manually revised criterion title',
    )
    expect(
      await saveAcDocument(
        { projectId, criteria: editedCriteria, expectedWriteRevision: 1 },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })
    // Invalid feature references are rejected.
    expect(
      await saveAcDocument(
        {
          projectId,
          criteria: editedCriteria.map((criterion, index) =>
            index === 0 ? { ...criterion, featureId: 'invented_feature' } : criterion,
          ),
          expectedWriteRevision: 2,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })

    // ── Drift detection: meaningful Spec change marks AC for review ────
    const acProject = savedAc.project
    const savedSpecDocument = acProject.prdWorkspaceState!.document
    const meaningfulContent = {
      ...savedSpecDocument.content,
      content: savedSpecDocument.content.content!.map((node, index) =>
        index === paragraphIndex
          ? {
              ...node,
              content: [
                { type: 'text' as const, text: 'A materially changed planting requirement.' },
              ],
            }
          : node,
      ),
    }
    const drifted = await saveSpecDocument(
      {
        projectId,
        document: {
          content: meaningfulContent,
          sectionMappings: savedSpecDocument.sectionMappings,
        },
        expectedWriteRevision: acProject.prdWriteRevision!,
      },
      actor.request,
    )
    if (!drifted.ok) throw new Error(drifted.reason)
    expect(drifted.project.downstreamArtifactStatus?.acNeedsReview).toBe(true)
    expect(drifted.project.downstreamArtifactStatus?.affectedRequirementIds.length).toBeGreaterThan(
      0,
    )
    expect(drifted.project.acWorkspaceState?.criteria.length).toBe(3)

    // Formatting-only change (bold mark) does not change the meaningful revision.
    const meaningfulBefore = drifted.project.prdWorkspaceState!.document.meaningfulRevision
    const driftedContent = drifted.project.prdWorkspaceState!.document.content
    const driftedParagraphText = (driftedContent.content?.[paragraphIndex]?.content ?? [])
      .map((child) => child.text ?? '')
      .join('')
    const boldContent = {
      ...driftedContent,
      content: driftedContent.content!.map((node, index) =>
        index === paragraphIndex && node.type === 'paragraph'
          ? {
              ...node,
              content: [
                {
                  type: 'text' as const,
                  text: driftedParagraphText,
                  marks: [{ type: 'bold' }],
                },
              ],
            }
          : node,
      ),
    }
    const formatted = await saveSpecDocument(
      {
        projectId,
        document: {
          content: boldContent,
          sectionMappings: drifted.project.prdWorkspaceState!.document.sectionMappings,
        },
        expectedWriteRevision: drifted.project.prdWriteRevision!,
      },
      actor.request,
    )
    if (!formatted.ok) throw new Error(formatted.reason)
    expect(formatted.project.prdWorkspaceState?.document.meaningfulRevision).toBe(meaningfulBefore)
    expect(formatted.project.prdWorkspaceState?.document.documentRevision).not.toBe(
      drifted.project.prdWorkspaceState?.document.documentRevision,
    )

    // ── Queued cancellation never initializes a new Spec ───────────────
    const startCancelled = await startSpecGenerationForAccount(
      actor.accountId,
      {
        projectId,
        confirmWithoutWireframe: true,
        expectedPrdWriteRevision: formatted.project.prdWriteRevision,
      },
      overrides,
      async () => globalThis.crypto.randomUUID(),
    )
    if (!startCancelled.ok) throw new Error(startCancelled.reason)
    const cancelledId = startCancelled.operationId
    expect(
      await cancelAiOperationOperation({ operationId: cancelledId }, actor.request),
    ).toMatchObject({ ok: true, operation: { status: 'cancelled' } })
    expect(
      await runDurableAiOperationJob({ operationId: cancelledId }, { overrides }),
    ).toMatchObject({ status: 'skipped', reason: 'not-queued' })
  }, 300_000)

  it('streams validated acceptance criteria progress and never writes canonical AC before acceptance', async () => {
    const fixture = await createP08PlanningProject(actor, 'ac-progress')
    const projectId = fixture.projectId
    provider.mockReset()
    provider.mockImplementation(async () =>
      response({
        title: `${fixture.projectName} specification`,
        summary: 'Garden planning with plot and planting workflows.',
        sections: [
          {
            heading: 'Product overview',
            level: 2,
            featureRefs: [],
            blocks: [
              { kind: 'paragraph', text: 'Garden Plot Manager helps gardeners plan plots.' },
            ],
          },
          {
            heading: 'Planting management',
            level: 2,
            featureRefs: [fixture.featureId],
            blocks: [{ kind: 'list', ordered: false, items: ['Record a planting.'] }],
          },
        ],
      }),
    )
    const specStarted = await startSpecGenerationForAccount(
      actor.accountId,
      { projectId, confirmWithoutWireframe: true },
      overrides,
      fakeEnqueue,
    )
    if (!specStarted.ok) throw new Error(specStarted.reason)
    await runJob(specStarted.operationId)
    const specAccepted = await acceptSpecGeneration(
      { projectId, operationId: specStarted.operationId },
      actor.request,
    )
    if (!specAccepted.ok) throw new Error(specAccepted.reason)
    const specDocument = specAccepted.project.prdWorkspaceState?.document
    if (!specDocument) throw new Error('Expected an accepted Spec document.')

    const criterion = (title: string, thenText: string) => ({
      title,
      criterionKind: 'scenario',
      statement: null,
      givenText: 'The plot workspace is open.',
      whenText: 'The user records a planting.',
      thenText,
      additionalConditions: [],
      scenarioType: 'happy-path',
      featureRef: fixture.featureId,
      requirementRefs: [],
      details: [],
    })
    const first = criterion('Record a planting', 'The planting is saved.')
    const second = criterion('List plantings', 'The planting is listed under the plot.')
    const gate = deferred()
    const partials: unknown[] = [
      { criteria: [first] },
      { criteria: [first, second, { title: '' }] },
    ]
    const stream: StructuredStreamGenerator = () => ({
      partials: (async function* () {
        yield partials[0]
        await gate.promise
        yield partials[1]
      })(),
      completed: Promise.resolve({
        output: { criteria: [first, second] },
        usage: { inputTokens: 40, outputTokens: 30, totalTokens: 70 },
        finishReason: 'stop',
      }),
    })
    const acOverrides = {
      structuredStreamGenerator: stream,
      limits: { timeoutMs: 15_000, backoffBaseMs: 0 },
    }
    const started = await startAcGenerationForAccount(
      actor.accountId,
      {
        projectId,
        operationId: globalThis.crypto.randomUUID(),
        expectedPrdRevision: specDocument.documentRevision,
        expectedMeaningfulPrdRevision: specDocument.meaningfulRevision,
        expectedPrdWriteRevision: specAccepted.project.prdWriteRevision ?? 0,
      },
      acOverrides,
      fakeEnqueue,
    )
    if (!started.ok) throw new Error(started.reason)
    const acOperationId = started.operationId
    const job = runDurableAiOperationJob({ operationId: acOperationId }, { overrides: acOverrides })

    await vi.waitFor(
      async () => {
        const row = await getOperationById(acOperationId)
        expect(OperationProgressSchema.parse(row?.progress).ac?.criteria).toHaveLength(1)
      },
      { interval: 50, timeout: 10_000 },
    )
    const running = await getOperationById(acOperationId)
    expect(running?.status).toBe('running')
    const runningProgress = OperationProgressSchema.parse(running?.progress)
    expect(runningProgress.ac?.criteria[0]?.displayId).toBe('AC-001')
    // Provisional criteria never touch canonical AC state before acceptance.
    const beforeAcceptance = await getProject({ projectId }, actor.request)
    if (!beforeAcceptance.ok) throw new Error(beforeAcceptance.reason)
    expect(beforeAcceptance.project.acWorkspaceState ?? null).toBeNull()

    gate.resolve()
    const outcome = await job
    expect(outcome.status).toBe('completed')
    const finished = await getOperationById(acOperationId)
    expect(finished?.status).toBe('succeeded')
    expect(finished?.progress).toBeNull()

    const accepted = await acceptAcGeneration(
      { projectId, operationId: acOperationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    expect(accepted.project.acWorkspaceState?.criteria.map((item) => item.title)).toEqual([
      'Record a planting',
      'List plantings',
    ])
  }, 300_000)

  it('keeps a validated Spec result when a source changes before acceptance and reuses it on retry', async () => {
    const fixture = await createP08PlanningProject(actor, 'post-success-drift')
    const projectId = fixture.projectId
    provider.mockReset()
    let providerCalls = 0
    provider.mockImplementation(async () => {
      providerCalls += 1
      return response({
        title: `${fixture.projectName} specification`,
        summary: 'Garden planning with plot and planting workflows.',
        sections: [
          {
            heading: 'Product overview',
            level: 2,
            featureRefs: [],
            blocks: [
              { kind: 'paragraph', text: 'Garden Plot Manager helps gardeners plan plots.' },
            ],
          },
          {
            heading: 'Planting management',
            level: 2,
            featureRefs: [fixture.featureId],
            blocks: [{ kind: 'list', ordered: false, items: ['Record a planting.'] }],
          },
        ],
      })
    })

    const started = await startSpecGenerationForAccount(
      actor.accountId,
      { projectId, confirmWithoutWireframe: true },
      overrides,
      fakeEnqueue,
    )
    if (!started.ok) throw new Error(started.reason)
    const operationId = started.operationId
    await runJob(operationId)

    const succeeded = await getOperationById(operationId)
    expect(succeeded?.status).toBe('succeeded')
    expect(succeeded?.result).not.toBeNull()

    // A late Wireframe acceptance changes a meaningful captured source after
    // the provider already produced a validated result.
    const before = await getProject({ projectId }, actor.request)
    if (!before.ok) throw new Error(before.reason)
    const wireframe = resolveProjectWireframe({ project: before.project }).state
    if (!wireframe) throw new Error('Expected a derivable Wireframe state.')
    const mutated = await mutatePlanningArtifact(
      {
        projectId,
        // No Wireframe artifact exists yet, so its write revision is 0.
        expectedRevision: 0,
        mutation: { type: 'wireframe', state: wireframe },
      },
      actor.request,
    )
    if (!mutated.ok) throw new Error(mutated.reason)

    const attemptsBefore = await listUsageRecordsForOperation(operationId)
    const rejected = await acceptSpecGeneration({ projectId, operationId }, actor.request)
    expect(rejected).toMatchObject({ ok: false, reason: 'stale' })
    if (rejected.ok) throw new Error('Expected acceptance rejection.')
    expect(rejected.detail).toContain('wireframeRevision')
    expect(rejected.detail).toContain('wireframeDecision')

    // Retrying acceptance re-checks the same stored result: no provider call,
    // no new attempt, and the validated result is still available.
    const retried = await acceptSpecGeneration({ projectId, operationId }, actor.request)
    expect(retried).toMatchObject({ ok: false, reason: 'stale' })
    const attemptsAfter = await listUsageRecordsForOperation(operationId)
    expect(attemptsAfter).toHaveLength(attemptsBefore.length)
    expect(providerCalls).toBe(1)
    const stillStored = await getOperationById(operationId)
    expect(stillStored?.status).toBe('succeeded')
    expect(stillStored?.result).not.toBeNull()
  }, 300_000)

  it('requires an explicit Wireframe decision and persists the canonical skipped choice', async () => {
    const fixture = await createP08PlanningProject(actor, 'wireframe-decision')
    const projectId = fixture.projectId
    provider.mockReset()
    provider.mockImplementation(async () =>
      response({
        title: `${fixture.projectName} specification`,
        summary: 'Garden planning with plot and planting workflows.',
        sections: [
          {
            heading: 'Product overview',
            level: 2,
            featureRefs: [],
            blocks: [
              { kind: 'paragraph', text: 'Garden Plot Manager helps gardeners plan plots.' },
            ],
          },
          {
            heading: 'Planting management',
            level: 2,
            featureRefs: [fixture.featureId],
            blocks: [{ kind: 'list', ordered: false, items: ['Record a planting.'] }],
          },
        ],
      }),
    )

    // Without a Wireframe artifact and without an explicit decision, the server
    // rejects registration before any provider call.
    const rejected = await startSpecGenerationForAccount(
      actor.accountId,
      { projectId },
      overrides,
      fakeEnqueue,
    )
    expect(rejected).toMatchObject({
      ok: false,
      reason: 'wireframe-decision-required',
      message: 'Choose whether to generate the Spec without a Wireframe before continuing.',
    })
    expect(provider).not.toHaveBeenCalled()

    const [before] = await getDatabase()
      .select({
        decision: schema.projects.wireframeDecision,
        canvas: schema.projects.featureCanvasState,
      })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
    expect(before?.decision).toBeNull()
    expect(before?.canvas?.hierarchyRevision).toBe(
      fixture.project.featureCanvasState?.hierarchyRevision,
    )

    // Explicit confirmation records the skipped decision bound to the current
    // hierarchy revision and registers the operation.
    const started = await startSpecGenerationForAccount(
      actor.accountId,
      { projectId, confirmWithoutWireframe: true },
      overrides,
      fakeEnqueue,
    )
    if (!started.ok) throw new Error(started.reason)

    const [after] = await getDatabase()
      .select({
        decision: schema.projects.wireframeDecision,
        canvas: schema.projects.featureCanvasState,
      })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
    expect(after?.decision).toMatchObject({
      status: 'skipped',
      hierarchyRevision: fixture.project.featureCanvasState?.hierarchyRevision,
    })
    // The decision never mutates the accepted Feature Canvas.
    expect(after?.canvas?.hierarchyRevision).toBe(
      fixture.project.featureCanvasState?.hierarchyRevision,
    )
    expect(after?.canvas?.writeRevision).toBe(fixture.project.featureCanvasState?.writeRevision)

    await runJob(started.operationId)
    const accepted = await acceptSpecGeneration(
      { projectId, operationId: started.operationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    expect(accepted.project.planningStage).toBe('workspace')

    const [final] = await getDatabase()
      .select({ decision: schema.projects.wireframeDecision })
      .from(schema.projects)
      .where(eq(schema.projects.id, projectId))
    expect(final?.decision).toMatchObject({ status: 'skipped' })
  }, 300_000)
})
