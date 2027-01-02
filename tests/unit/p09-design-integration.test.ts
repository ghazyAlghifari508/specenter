import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { closeDatabase, getDatabase } from '@/db'
import * as schema from '@/db/schema'
import type { StructuredGenerator } from '@/server/ai/execution'
import {
  cancelAiOperationOperation,
  getAiOperationStatusOperation,
} from '@/server/ai/operation-control'
import { runDurableAiOperationJob } from '@/server/ai/worker-handler'
import { getOperationById } from '@/server/ai/operations-store'
import { OperationProgressSchema } from '@/schemas/ai'
import { startSpecGenerationForAccount } from '@/server/ai/spec-operations'
import { startAcGenerationForAccount } from '@/server/ai/ac-operations'
import {
  recoverDesignGenerationOperation,
  startDesignGenerationForAccount,
} from '@/server/ai/design-operations'
import {
  DESIGN_GENERATION_SYSTEM_PROMPT,
  DESIGN_SCREEN_SYSTEM_PROMPT,
} from '@/server/ai/design-generation'
import { assistWorkspaceForAccount } from '@/server/ai/workspace-assistant'
import { getProject } from '@/server/project-lifecycle'
import {
  acceptAcGeneration,
  acceptDesignGeneration,
  acceptSpecGeneration,
  applyDesignProposal,
  createDesignVersion,
  getDesignVersionOperation,
  listDesignVersionsOperation,
  restoreDesignVersion,
  saveDesignContent,
  saveDesignLayout,
  saveSpecDocument,
} from '@/server/projects/workspace-operations'
import {
  cleanupProjectIntegrationActors,
  createProjectIntegrationActor,
  makeIntegrationProjectId,
  type ProjectIntegrationActor,
} from './project-integration-helpers'
import { createP08PlanningProject, gardenAdaptiveSpec } from './p08-project-fixture'
import { createP09DesignProject } from './p09-project-fixture'

const databaseConfigured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET)

function response(output: unknown) {
  return {
    output,
    usage: { inputTokens: 60, outputTokens: 40, totalTokens: 100 },
    text: JSON.stringify(output),
    finishReason: 'stop',
  }
}

function designHtml(title: string, body: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>:root{--ink:#0f172a;--accent:#0f766e}body{font-family:Inter,system-ui,sans-serif;background:#f8fafc;color:var(--ink);margin:0}.shell{max-width:960px;margin:0 auto;padding:24px}@media (max-width:640px){.shell{padding:12px}}</style></head><body><div class="shell"><header><h1>${title}</h1></header><main>${body}</main></div></body></html>`
}

describe.runIf(databaseConfigured)('P09 durable Design workflow on real PostgreSQL', () => {
  let actor: ProjectIntegrationActor
  let other: ProjectIntegrationActor
  const provider = vi.fn<StructuredGenerator>()
  const overrides = {
    structuredGenerator: provider,
    limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
  }
  let featureId = ''
  let requirementId = ''
  let criterionId = ''

  beforeAll(async () => {
    actor = await createProjectIntegrationActor('p09-owner')
    other = await createProjectIntegrationActor('p09-other')
  })

  afterAll(async () => {
    await cleanupProjectIntegrationActors([actor, other].filter(Boolean))
    await closeDatabase()
  })

  async function runJob(operationId: string) {
    const outcome = await runDurableAiOperationJob({ operationId }, { overrides })
    if (outcome.status === 'failed') throw new Error(`Worker failed: ${outcome.reason}`)
    return outcome
  }

  const fakeEnqueue = async () => globalThis.crypto.randomUUID()

  it('generates, accepts, edits, versions and restores Design', async () => {
    const fixture = await createP08PlanningProject(actor, 'workspace')
    const projectId = fixture.projectId
    const name = fixture.projectName
    featureId = fixture.featureId

    let assistantPrompt = ''
    provider.mockImplementation(async (request) => {
      if (request.system.includes('Workspace Assistant')) {
        assistantPrompt = request.prompt
        const screenId = /"screens":\[\{"id":"([^"]+)"/.exec(request.prompt)?.[1] ?? ''
        return response({
          assistantMessage: 'Renamed the heading after the main task.',
          proposal: {
            kind: 'design',
            design: { screenId, html: designHtml('Plan your plots', '<p>North bed</p>') },
          },
        })
      }
      if (request.system === DESIGN_GENERATION_SYSTEM_PROMPT) {
        return response({
          screens: [
            {
              key: 'garden-dashboard',
              name: 'Garden dashboard',
              purpose: 'See plots, plantings and harvests at a glance.',
              screenType: 'application',
              featureIds: [featureId],
              acceptanceCriterionIds: criterionId ? [criterionId] : [],
              device: 'desktop',
              interactions: ['Open a plot', 'Record a planting'],
            },
          ],
          sharedVisualDirection: 'Calm garden palette with a teal accent.',
        })
      }
      if (request.system === DESIGN_SCREEN_SYSTEM_PROMPT) {
        return response({
          html: designHtml(
            'Garden dashboard',
            `<section aria-label="Plots"><h2>Your plots</h2><p>Two plots are ready for planting.</p>
            <table><thead><tr><th>Plot</th><th>Plantings</th></tr></thead><tbody><tr><td>North bed</td><td>12</td></tr></tbody></table>
            <button type="button">Record planting</button></section>`,
          ),
        })
      }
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
          ],
          document: {
            scope: [{ kind: 'paragraph', text: 'Covers planting behavior.' }],
          },
        })
      }
      return response(
        gardenAdaptiveSpec(fixture.project, {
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
                  text: 'Garden Plot Manager helps gardeners plan plots, record plantings and review harvests.',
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
                  items: [
                    'Record a planting with a plot and quantity.',
                    'List plantings per plot.',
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
        }),
      )
    })

    // ── Canonical Spec ────────────────────────────────────────────────────
    const startedSpec = await startSpecGenerationForAccount(
      actor.accountId,
      { projectId },
      overrides,
      fakeEnqueue,
    )
    if (!startedSpec.ok) throw new Error(startedSpec.reason)
    const specOperationId = startedSpec.operationId
    await runJob(specOperationId)
    const acceptedSpec = await acceptSpecGeneration(
      { projectId, operationId: specOperationId },
      actor.request,
    )
    if (!acceptedSpec.ok) throw new Error(acceptedSpec.reason)
    const specDocument = acceptedSpec.project.prdWorkspaceState!.document
    requirementId =
      specDocument.sectionMappings.find((mapping) => mapping.categories?.includes('functional'))
        ?.sectionId ?? ''

    // ── Canonical AC ─────────────────────────────────────────────────────
    const acOperationId = globalThis.crypto.randomUUID()
    expect(
      await startAcGenerationForAccount(
        actor.accountId,
        {
          projectId,
          operationId: acOperationId,
          expectedPrdRevision: specDocument.documentRevision,
          expectedMeaningfulPrdRevision: specDocument.meaningfulRevision,
          expectedPrdWriteRevision: acceptedSpec.project.prdWriteRevision!,
        },
        overrides,
        fakeEnqueue,
      ),
    ).toEqual({ ok: true, operationId: acOperationId })
    await runJob(acOperationId)
    const acceptedAc = await acceptAcGeneration(
      { projectId, operationId: acOperationId },
      actor.request,
    )
    if (!acceptedAc.ok) throw new Error(acceptedAc.reason)
    criterionId = acceptedAc.project.acWorkspaceState!.criteria[0]!.id

    // ── Durable Design generation ────────────────────────────────────────
    const designOperationId = globalThis.crypto.randomUUID()
    const designRequest = {
      projectId,
      operationId: designOperationId,
      expectedProjectRevision: acceptedAc.project.revision ?? 0,
      expectedSpecDocumentRevision: specDocument.documentRevision,
      expectedSpecMeaningfulRevision: specDocument.meaningfulRevision,
      expectedSpecWriteRevision: acceptedAc.project.prdWriteRevision!,
      expectedAcRevision: acceptedAc.project.acWorkspaceState!.revision,
      expectedAcWriteRevision: acceptedAc.project.acWriteRevision!,
    }
    expect(
      await startDesignGenerationForAccount(other.accountId, designRequest, overrides, fakeEnqueue),
    ).toMatchObject({ ok: false, reason: 'not-found' })
    expect(
      await startDesignGenerationForAccount(actor.accountId, designRequest, overrides, fakeEnqueue),
    ).toEqual({ ok: true, operationId: designOperationId })
    // Idempotent registration of the same request.
    expect(
      await startDesignGenerationForAccount(actor.accountId, designRequest, overrides, fakeEnqueue),
    ).toEqual({ ok: true, operationId: designOperationId })
    await runJob(designOperationId)
    // Duplicate delivery is safe.
    expect(
      await runDurableAiOperationJob({ operationId: designOperationId }, { overrides }),
    ).toMatchObject({ status: 'skipped', reason: 'not-queued' })
    const designStatus = await getAiOperationStatusOperation(
      { operationId: designOperationId },
      actor.request,
    )
    expect(designStatus).toMatchObject({ ok: true, operation: { status: 'succeeded' } })
    if (!designStatus.ok || !designStatus.operation.result) {
      throw new Error('Missing Design result')
    }
    expect(designStatus.operation.result.operationType).toBe('design.generate-screens')
    expect(
      await getAiOperationStatusOperation({ operationId: designOperationId }, other.request),
    ).toMatchObject({ ok: false, reason: 'not-found' })

    // Forged acceptance identities are rejected.
    expect(
      await acceptDesignGeneration(
        { projectId, operationId: globalThis.crypto.randomUUID() },
        actor.request,
      ),
    ).toMatchObject({ ok: false, reason: 'invalid' })
    expect(
      await acceptDesignGeneration({ projectId, operationId: designOperationId }, other.request),
    ).toMatchObject({ ok: false })
    expect(
      await acceptDesignGeneration(
        {
          projectId: makeIntegrationProjectId('p09-wrong-project'),
          operationId: designOperationId,
        },
        actor.request,
      ),
    ).toMatchObject({ ok: false })

    const accepted = await acceptDesignGeneration(
      { projectId, operationId: designOperationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    expect(accepted.project.designWriteRevision).toBe(1)
    expect(accepted.project.designLayoutRevision).toBe(1)
    expect(accepted.project.designGenerationResult?.screens).toHaveLength(1)
    expect(accepted.project.designGenerationResult?.history).toHaveLength(1)
    expect(accepted.project.designGenerationResult?.history?.[0]?.source).toBe('generated')
    expect(accepted.project.designGenerationResult?.screens[0]?.html).toContain('Garden dashboard')
    expect(accepted.project.designDirection?.source).toBe('deterministic-default')
    expect(accepted.project.designNeedsReview).toBe(false)
    // S03: the shared design contract revision is persisted with the artifact and
    // the deterministic application shell is composed into the accepted screen.
    expect(
      accepted.project.designGenerationResult?.history?.[0]?.sourceReferences
        ?.designContractRevision,
    ).toMatch(/^dc_[0-9a-f]{8}$/)
    expect(accepted.project.designGenerationResult?.screens[0]?.html).toContain('sp-shell-sidebar')
    const artifact = accepted.project.designGenerationResult!
    const screenId = artifact.screens[0]!.id

    // ── Assistant suggestions ────────────────────────────────────────────
    // A suggestion about a screen reaches the model with that screen's content
    // and its linked criteria, with or without a selection on the canvas.
    const ask = async (instruction: string) => {
      const outcome = await assistWorkspaceForAccount(
        actor.accountId,
        {
          projectId,
          target: 'design',
          instruction,
          conversationId: 'conversation_p09',
          messageId: globalThis.crypto.randomUUID(),
          baseRevision: artifact.versionId,
        },
        overrides,
      )
      if (!outcome.ok) throw new Error(outcome.reason)
      return outcome.result
    }
    const suggested = await ask(
      'On the Garden dashboard screen, show which plots need watering today.',
    )
    expect(assistantPrompt).toContain('Two plots are ready for planting.')
    expect(assistantPrompt).toContain('The user records a planting with a positive quantity.')
    expect(suggested.proposal).toMatchObject({
      target: 'design',
      proposal: { baseVersionId: artifact.versionId, screenId, status: 'ready' },
    })
    await ask('Which screens are missing?')
    expect(assistantPrompt).not.toContain('Two plots are ready for planting.')

    // Duplicate acceptance preserves current state.
    const repeated = await acceptDesignGeneration(
      { projectId, operationId: designOperationId },
      actor.request,
    )
    expect(repeated).toMatchObject({
      ok: true,
      project: { designWriteRevision: 1, designLayoutRevision: 1 },
    })

    // ── Content editing: independent from layout ─────────────────────────
    const editedHtml = designHtml(
      'Garden dashboard',
      '<section aria-label="Plots"><h2>Your plots</h2><p>North bed needs water today.</p><button type="button">Water plot</button></section>',
    )
    const savedContent = await saveDesignContent(
      {
        projectId,
        baseVersionId: artifact.versionId,
        screens: [{ id: screenId, html: editedHtml }],
        title: 'Edit dashboard copy',
        source: 'manual',
        expectedWriteRevision: 1,
      },
      actor.request,
    )
    if (!savedContent.ok) throw new Error(savedContent.reason)
    expect(savedContent.project.designWriteRevision).toBe(2)
    expect(savedContent.project.designLayoutRevision).toBe(1)
    expect(savedContent.project.designGenerationResult?.screens[0]?.html).toBe(editedHtml)
    expect(savedContent.project.designGenerationResult?.history).toHaveLength(1)
    // Stale content write is rejected.
    expect(
      await saveDesignContent(
        {
          projectId,
          baseVersionId: artifact.versionId,
          screens: [{ id: screenId, html: editedHtml }],
          title: 'Stale edit',
          source: 'manual',
          expectedWriteRevision: 1,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })
    // Invalid HTML is rejected.
    expect(
      await saveDesignContent(
        {
          projectId,
          baseVersionId: savedContent.project.designGenerationResult!.versionId,
          screens: [{ id: screenId, html: '<html><body><script>alert(1)</script></body></html>' }],
          title: 'Unsafe edit',
          source: 'manual',
          expectedWriteRevision: 2,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })

    // ── Layout editing: independent revision, no history/version ────────
    const savedLayout = await saveDesignLayout(
      {
        projectId,
        screens: [{ id: screenId, position: { x: 320, y: 180 }, device: 'tablet' }],
        canvasState: {
          viewport: { zoom: 1.2, pan: { x: 40, y: -20 } },
          selectedScreenId: screenId,
        },
        expectedLayoutRevision: 1,
      },
      actor.request,
    )
    if (!savedLayout.ok) throw new Error(savedLayout.reason)
    expect(savedLayout.project.designLayoutRevision).toBe(2)
    expect(savedLayout.project.designWriteRevision).toBe(2)
    expect(savedLayout.project.designGenerationResult?.versionId).toBe(
      savedContent.project.designGenerationResult!.versionId,
    )
    expect(savedLayout.project.designGenerationResult?.history).toHaveLength(1)
    expect(savedLayout.project.designGenerationResult?.screens[0]?.html).toBe(editedHtml)
    expect(savedLayout.project.designGenerationResult?.screens[0]?.position).toEqual({
      x: 320,
      y: 180,
    })
    expect(savedLayout.project.designGenerationResult?.screens[0]?.device).toBe('tablet')
    expect(savedLayout.project.designGenerationResult?.canvasState?.viewport).toEqual({
      zoom: 1.2,
      pan: { x: 40, y: -20 },
    })
    // Stale layout write is rejected.
    expect(
      await saveDesignLayout(
        {
          projectId,
          screens: [{ id: screenId, position: { x: 1, y: 1 } }],
          expectedLayoutRevision: 1,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })
    // Unknown screen membership is rejected.
    expect(
      await saveDesignLayout(
        {
          projectId,
          screens: [{ id: 'screen_invented', position: { x: 1, y: 1 } }],
          expectedLayoutRevision: 2,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })
    // Non-finite coordinates and unsupported zoom are rejected.
    expect(
      await saveDesignLayout(
        {
          projectId,
          screens: [{ id: screenId, position: { x: Number.NaN, y: 0 } }],
          expectedLayoutRevision: 2,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(
      await saveDesignLayout(
        {
          projectId,
          canvasState: { viewport: { zoom: 99, pan: { x: 0, y: 0 } } },
          expectedLayoutRevision: 2,
        },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'invalid' })

    // Content save preserves the newer layout.
    const secondContent = await saveDesignContent(
      {
        projectId,
        baseVersionId: savedLayout.project.designGenerationResult!.versionId,
        screens: [{ id: screenId, html: designHtml('Garden dashboard', '<p>Updated copy.</p>') }],
        title: 'Second edit',
        source: 'manual',
        expectedWriteRevision: 2,
      },
      actor.request,
    )
    if (!secondContent.ok) throw new Error(secondContent.reason)
    expect(secondContent.project.designWriteRevision).toBe(3)
    expect(secondContent.project.designLayoutRevision).toBe(2)
    expect(secondContent.project.designGenerationResult?.screens[0]?.position).toEqual({
      x: 320,
      y: 180,
    })
    // Duplicate acceptance after manual content and layout edits preserves them.
    const duplicateAfterEdits = await acceptDesignGeneration(
      { projectId, operationId: designOperationId },
      actor.request,
    )
    if (!duplicateAfterEdits.ok) throw new Error(duplicateAfterEdits.reason)
    expect(duplicateAfterEdits.project.designWriteRevision).toBe(3)
    expect(duplicateAfterEdits.project.designLayoutRevision).toBe(2)
    expect(duplicateAfterEdits.project.designGenerationResult?.screens[0]?.html).toBe(
      secondContent.project.designGenerationResult?.screens[0]?.html,
    )
    expect(duplicateAfterEdits.project.designGenerationResult?.screens[0]?.position).toEqual({
      x: 320,
      y: 180,
    })

    // ── Checkpoint, history retrieval and restoration ───────────────────
    const checkpoint = await createDesignVersion(
      { projectId, expectedWriteRevision: 3, source: 'manual', title: 'Reviewed design' },
      actor.request,
    )
    if (!checkpoint.ok) throw new Error(checkpoint.reason)
    const versions = await listDesignVersionsOperation({ projectId }, actor.request)
    expect(versions).toMatchObject({ ok: true })
    if (!versions.ok) throw new Error(versions.reason)
    expect(versions.versions.length).toBeGreaterThanOrEqual(3)
    const initialVersionId = versions.versions[0]!.id
    expect(
      await getDesignVersionOperation({ projectId, versionId: initialVersionId }, other.request),
    ).toMatchObject({ ok: false, reason: 'not-found' })
    const restored = await restoreDesignVersion(
      { projectId, versionId: initialVersionId, expectedWriteRevision: 3 },
      actor.request,
    )
    if (!restored.ok) throw new Error(restored.reason)
    expect(restored.project.designWriteRevision).toBe(4)
    expect(restored.project.designLayoutRevision).toBe(2)
    expect(restored.project.designGenerationResult?.history?.at(-1)?.source).toBe('restored')
    expect(restored.project.designGenerationResult?.history?.at(-1)?.id).not.toBe(initialVersionId)
    // Layout is reconciled by stable screen id, so the moved frame survives.
    expect(restored.project.designGenerationResult?.screens[0]?.position).toEqual({
      x: 320,
      y: 180,
    })
    // Stale restoration is rejected.
    expect(
      await restoreDesignVersion(
        { projectId, versionId: initialVersionId, expectedWriteRevision: 3 },
        actor.request,
      ),
    ).toEqual({ ok: false, reason: 'stale' })

    // ── Existing proposal application through canonical mutation ────────
    const currentArtifact = restored.project.designGenerationResult!
    const proposal = await applyDesignProposal(
      {
        projectId,
        proposalId: 'proposal_p09',
        baseVersionId: currentArtifact.versionId,
        screenId,
        html: designHtml('Garden dashboard', '<p>AI-assisted revision.</p>'),
        expectedWriteRevision: 4,
      },
      actor.request,
    )
    if (!proposal.ok) throw new Error(proposal.reason)
    expect(proposal.project.designWriteRevision).toBe(5)
    expect(proposal.project.designLayoutRevision).toBe(2)
    expect(proposal.project.designGenerationResult?.screens[0]?.html).toContain(
      'AI-assisted revision',
    )

    // ── Source consistency: meaningful Spec change, no auto regeneration ─
    const currentSpec = await getProject({ projectId }, actor.request)
    if (!currentSpec.ok) throw new Error(currentSpec.reason)
    const currentDocument = currentSpec.project.prdWorkspaceState!.document
    const paragraphIndex = currentDocument.content.content!.findIndex(
      (node) => node.type === 'paragraph',
    )
    expect(paragraphIndex).toBeGreaterThanOrEqual(0)
    const changedSpec = await saveSpecDocument(
      {
        projectId,
        document: {
          content: {
            ...currentDocument.content,
            content: currentDocument.content.content!.map((node, index) =>
              index === paragraphIndex
                ? {
                    ...node,
                    content: [{ type: 'text' as const, text: 'A materially new requirement.' }],
                  }
                : node,
            ),
          },
          sectionMappings: currentDocument.sectionMappings,
        },
        expectedWriteRevision: currentSpec.project.prdWriteRevision!,
      },
      actor.request,
    )
    if (!changedSpec.ok) throw new Error(changedSpec.reason)
    expect(changedSpec.project.designNeedsReview).toBe(true)
    expect(changedSpec.project.designGenerationResult?.screens[0]?.html).toContain(
      'AI-assisted revision',
    )
    expect(changedSpec.project.designGenerationResult?.history?.at(-1)?.sourceReferences).toEqual(
      restored.project.designGenerationResult?.history?.at(-1)?.sourceReferences,
    )

    // ── Queued cancellation never initializes another Design ────────────
    const cancelledId = globalThis.crypto.randomUUID()
    const startCancelled = await startDesignGenerationForAccount(
      actor.accountId,
      {
        projectId,
        operationId: cancelledId,
        expectedProjectRevision: changedSpec.project.revision ?? 0,
        expectedSpecDocumentRevision:
          changedSpec.project.prdWorkspaceState!.document.documentRevision,
        expectedSpecMeaningfulRevision:
          changedSpec.project.prdWorkspaceState!.document.meaningfulRevision,
        expectedSpecWriteRevision: changedSpec.project.prdWriteRevision!,
        expectedAcRevision: changedSpec.project.acWorkspaceState!.revision,
        expectedAcWriteRevision: changedSpec.project.acWriteRevision!,
      },
      overrides,
      fakeEnqueue,
    )
    // An existing Design artifact cannot be regenerated by the initial generation path.
    expect(startCancelled).toMatchObject({ ok: false, reason: 'conflict' })

    // Screen documents are long; thinking first made frames miss their time.
    const screenRequests = provider.mock.calls.filter(
      ([request]) => request.system === DESIGN_SCREEN_SYSTEM_PROMPT,
    )
    expect(new Set(screenRequests.map(([request]) => request.reasoning))).toEqual(new Set(['off']))
  }, 420_000)

  it('cancels a queued Design operation without provider execution', async () => {
    const fixture = await createP08PlanningProject(actor, 'cancel')
    const projectId = fixture.projectId
    const operationId = globalThis.crypto.randomUUID()
    // Minimal canonical prerequisites are absent, so registration must fail
    // honestly rather than silently run the provider.
    const result = await startDesignGenerationForAccount(
      actor.accountId,
      {
        projectId,
        operationId,
        expectedProjectRevision: fixture.project.revision ?? 0,
        expectedSpecDocumentRevision: 'missing',
        expectedSpecMeaningfulRevision: 'missing',
        expectedSpecWriteRevision: 0,
        expectedAcRevision: 'missing',
        expectedAcWriteRevision: 0,
      },
      overrides,
      fakeEnqueue,
    )
    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
    expect(await cancelAiOperationOperation({ operationId }, actor.request)).toMatchObject({
      ok: false,
    })
  })

  it('cancels a running Design operation and never initializes the artifact', async () => {
    const fixture = await createP09DesignProject(actor, 'running-cancel')
    const project = fixture.project
    let releaseScreen: () => void = () => {}
    const screenBlocked = new Promise<void>((resolve) => {
      releaseScreen = resolve
    })
    let screenStartedResolve: () => void = () => {}
    const screenStarted = new Promise<void>((resolve) => {
      screenStartedResolve = resolve
    })
    provider.mockImplementation(async (request) => {
      if (request.system === DESIGN_GENERATION_SYSTEM_PROMPT) {
        return response({
          screens: [
            {
              key: 'cancel-screen',
              name: 'Cancel screen',
              purpose: 'Exercise running cancellation.',
              screenType: 'application',
              featureIds: [fixture.featureId],
              acceptanceCriterionIds: [fixture.criterionId],
              device: 'desktop',
              interactions: [],
            },
          ],
        })
      }
      if (request.system === DESIGN_SCREEN_SYSTEM_PROMPT) {
        screenStartedResolve()
        await screenBlocked
        return response({ html: designHtml('Cancel screen', '<p>Cancelled content.</p>') })
      }
      throw new Error('Unexpected prompt in cancellation test')
    })
    const operationId = globalThis.crypto.randomUUID()
    const started = await startDesignGenerationForAccount(
      actor.accountId,
      {
        projectId: fixture.projectId,
        operationId,
        expectedProjectRevision: project.revision ?? 0,
        expectedSpecDocumentRevision: project.prdWorkspaceState!.document.documentRevision,
        expectedSpecMeaningfulRevision: project.prdWorkspaceState!.document.meaningfulRevision,
        expectedSpecWriteRevision: project.prdWriteRevision!,
        expectedAcRevision: project.acWorkspaceState!.revision,
        expectedAcWriteRevision: project.acWriteRevision!,
      },
      overrides,
      fakeEnqueue,
    )
    expect(started).toEqual({ ok: true, operationId })
    const job = runDurableAiOperationJob({ operationId }, { overrides })
    await screenStarted
    expect(await cancelAiOperationOperation({ operationId }, actor.request)).toMatchObject({
      ok: true,
    })
    releaseScreen()
    const outcome = await job
    expect(outcome.status).toBe('failed')
    const row = await getOperationById(operationId)
    expect(row?.status).toBe('cancelled')
    const current = await getProject({ projectId: fixture.projectId }, actor.request)
    if (!current.ok) throw new Error(current.reason)
    expect(current.project.designGenerationResult).toBeUndefined()
  }, 120_000)

  it('repairs an invalid screen manifest with unknown references', async () => {
    const fixture = await createP09DesignProject(actor, 'manifest-repair')
    const project = fixture.project
    let manifestCalls = 0
    provider.mockImplementation(async (request) => {
      if (request.system === DESIGN_GENERATION_SYSTEM_PROMPT) {
        manifestCalls += 1
        return response({
          screens: [
            {
              key: 'repair-screen',
              name: 'Repair screen',
              purpose: 'Exercise bounded manifest repair.',
              screenType: 'application',
              featureIds: manifestCalls === 1 ? ['invented_feature'] : [fixture.featureId],
              acceptanceCriterionIds: [fixture.criterionId],
              device: 'desktop',
              interactions: [],
            },
          ],
        })
      }
      if (request.system === DESIGN_SCREEN_SYSTEM_PROMPT) {
        return response({
          html: designHtml('Repair screen', '<p>Repaired manifest content.</p>'),
        })
      }
      throw new Error('Unexpected prompt in manifest repair test')
    })
    const operationId = globalThis.crypto.randomUUID()
    const started = await startDesignGenerationForAccount(
      actor.accountId,
      {
        projectId: fixture.projectId,
        operationId,
        expectedProjectRevision: project.revision ?? 0,
        expectedSpecDocumentRevision: project.prdWorkspaceState!.document.documentRevision,
        expectedSpecMeaningfulRevision: project.prdWorkspaceState!.document.meaningfulRevision,
        expectedSpecWriteRevision: project.prdWriteRevision!,
        expectedAcRevision: project.acWorkspaceState!.revision,
        expectedAcWriteRevision: project.acWriteRevision!,
      },
      overrides,
      fakeEnqueue,
    )
    expect(started).toEqual({ ok: true, operationId })
    await runJob(operationId)
    expect(manifestCalls).toBe(2)
    const accepted = await acceptDesignGeneration(
      { projectId: fixture.projectId, operationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    expect(accepted.project.designGenerationResult?.screens).toHaveLength(1)
    expect(accepted.project.designGenerationResult?.screens[0]?.featureIds).toEqual([
      fixture.featureId,
    ])
  }, 180_000)

  it('gives every frame of a mobile project a mobile size and plans no page twice', async () => {
    const fixture = await createP09DesignProject(actor, 'mobile-frames')
    const project = fixture.project
    await getDatabase()
      .update(schema.projects)
      .set({ platform: 'mobile' })
      .where(eq(schema.projects.id, fixture.projectId))
    const screen = (key: string, name: string, device: string) => ({
      key,
      name,
      purpose: `The ${name} screen.`,
      screenType: 'application',
      featureIds: [fixture.featureId],
      acceptanceCriterionIds: [fixture.criterionId],
      device,
      interactions: [],
    })
    let manifestCalls = 0
    provider.mockImplementation(async (request) => {
      if (request.system === DESIGN_GENERATION_SYSTEM_PROMPT) {
        manifestCalls += 1
        // A desktop and a mobile variant are one page in a mobile project.
        return response({
          screens:
            manifestCalls === 1
              ? [screen('plots', 'Plots', 'desktop'), screen('plots-mobile', 'plots', 'mobile')]
              : [screen('plots', 'Plots', 'desktop'), screen('planting', 'Planting', 'mobile')],
        })
      }
      return response({
        html: designHtml('Plots', '<p>Two plots are ready for planting this week.</p>'),
      })
    })
    const operationId = globalThis.crypto.randomUUID()
    const started = await startDesignGenerationForAccount(
      actor.accountId,
      {
        projectId: fixture.projectId,
        operationId,
        expectedProjectRevision: project.revision ?? 0,
        expectedSpecDocumentRevision: project.prdWorkspaceState!.document.documentRevision,
        expectedSpecMeaningfulRevision: project.prdWorkspaceState!.document.meaningfulRevision,
        expectedSpecWriteRevision: project.prdWriteRevision!,
        expectedAcRevision: project.acWorkspaceState!.revision,
        expectedAcWriteRevision: project.acWriteRevision!,
      },
      overrides,
      fakeEnqueue,
    )
    expect(started).toEqual({ ok: true, operationId })
    await runJob(operationId)
    expect(manifestCalls).toBe(2)
    const accepted = await acceptDesignGeneration(
      { projectId: fixture.projectId, operationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    expect(
      accepted.project.designGenerationResult?.screens.map(({ name, device, viewport }) => ({
        name,
        device,
        viewport,
      })),
    ).toEqual([
      { name: 'Plots', device: 'mobile', viewport: { width: 390, height: 844 } },
      { name: 'Planting', device: 'mobile', viewport: { width: 390, height: 844 } },
    ])
  }, 180_000)

  it('never accepts a Design whose canonical source changed during execution', async () => {
    const fixture = await createP09DesignProject(actor, 'source-change')
    const project = fixture.project
    let releaseScreen: () => void = () => {}
    const screenBlocked = new Promise<void>((resolve) => {
      releaseScreen = resolve
    })
    let screenStartedResolve: () => void = () => {}
    const screenStarted = new Promise<void>((resolve) => {
      screenStartedResolve = resolve
    })
    provider.mockImplementation(async (request) => {
      if (request.system === DESIGN_GENERATION_SYSTEM_PROMPT) {
        return response({
          screens: [
            {
              key: 'source-screen',
              name: 'Source screen',
              purpose: 'Exercise source revalidation.',
              screenType: 'application',
              featureIds: [fixture.featureId],
              acceptanceCriterionIds: [fixture.criterionId],
              device: 'desktop',
              interactions: [],
            },
          ],
        })
      }
      if (request.system === DESIGN_SCREEN_SYSTEM_PROMPT) {
        screenStartedResolve()
        await screenBlocked
        return response({ html: designHtml('Source screen', '<p>Source screen content.</p>') })
      }
      throw new Error('Unexpected prompt in source change test')
    })
    const operationId = globalThis.crypto.randomUUID()
    const started = await startDesignGenerationForAccount(
      actor.accountId,
      {
        projectId: fixture.projectId,
        operationId,
        expectedProjectRevision: project.revision ?? 0,
        expectedSpecDocumentRevision: project.prdWorkspaceState!.document.documentRevision,
        expectedSpecMeaningfulRevision: project.prdWorkspaceState!.document.meaningfulRevision,
        expectedSpecWriteRevision: project.prdWriteRevision!,
        expectedAcRevision: project.acWorkspaceState!.revision,
        expectedAcWriteRevision: project.acWriteRevision!,
      },
      overrides,
      fakeEnqueue,
    )
    expect(started).toEqual({ ok: true, operationId })
    const job = runDurableAiOperationJob({ operationId }, { overrides })
    await screenStarted
    const document = project.prdWorkspaceState!.document
    const paragraphIndex = document.content.content!.findIndex((node) => node.type === 'paragraph')
    const changed = await saveSpecDocument(
      {
        projectId: fixture.projectId,
        document: {
          content: {
            ...document.content,
            content: document.content.content!.map((node, index) =>
              index === paragraphIndex
                ? {
                    ...node,
                    content: [{ type: 'text' as const, text: 'A changed source requirement.' }],
                  }
                : node,
            ),
          },
          sectionMappings: document.sectionMappings,
        },
        expectedWriteRevision: project.prdWriteRevision!,
      },
      actor.request,
    )
    if (!changed.ok) throw new Error(changed.reason)
    releaseScreen()
    await job
    // Acceptance owns the source check: the finished result stays on its
    // operation and is rejected before it can become the Design.
    expect(
      await acceptDesignGeneration({ projectId: fixture.projectId, operationId }, actor.request),
    ).toMatchObject({ ok: false, reason: 'stale' })
    const current = await getProject({ projectId: fixture.projectId }, actor.request)
    if (!current.ok) throw new Error(current.reason)
    expect(current.project.designGenerationResult).toBeUndefined()
  }, 120_000)

  it('keeps ready frames when one fails and retries only that frame', async () => {
    const fixture = await createP09DesignProject(actor, 'frame-retry')
    const project = fixture.project
    let failing = true
    const generated: string[] = []
    let plans = 0
    provider.mockImplementation(async (request) => {
      if (request.system === DESIGN_GENERATION_SYSTEM_PROMPT) {
        plans += 1
        return response({
          screens: ['Overview', 'Detail', 'Settings'].map((name) => ({
            key: name.toLowerCase(),
            name,
            purpose: `Show the ${name}.`,
            screenType: 'application',
            featureIds: [fixture.featureId],
            acceptanceCriterionIds: [fixture.criterionId],
            device: 'desktop',
            interactions: [],
          })),
          sharedVisualDirection: 'Quiet surfaces with a teal accent.',
        })
      }
      if (request.system !== DESIGN_SCREEN_SYSTEM_PROMPT) throw new Error('Unexpected prompt')
      const { screen } = JSON.parse(
        request.prompt.replace(/^<project_data>\n/, '').replace(/\n<\/project_data>[\s\S]*$/, ''),
      ) as { screen: { key: string; name: string } }
      generated.push(screen.key)
      // HTML with a script is rejected by the canonical safety validator.
      if (screen.key === 'detail' && failing) {
        return response({ html: designHtml(screen.name, '<script>alert(1)</script>') })
      }
      return response({
        html: designHtml(
          screen.name,
          `<section><h2>${screen.name} content</h2><p>Two plots are ready for planting this week.</p></section>`,
        ),
      })
    })
    const input = {
      projectId: fixture.projectId,
      expectedProjectRevision: project.revision ?? 0,
      expectedSpecDocumentRevision: project.prdWorkspaceState!.document.documentRevision,
      expectedSpecMeaningfulRevision: project.prdWorkspaceState!.document.meaningfulRevision,
      expectedSpecWriteRevision: project.prdWriteRevision!,
      expectedAcRevision: project.acWorkspaceState!.revision,
      expectedAcWriteRevision: project.acWriteRevision!,
    }
    const start = (
      accountId: string,
      operationId: string,
      retry?: { operationId: string; frameIds: string[] },
    ) =>
      startDesignGenerationForAccount(
        accountId,
        { ...input, operationId, ...(retry ? { retry } : {}) },
        overrides,
        fakeEnqueue,
      )

    const firstId = globalThis.crypto.randomUUID()
    expect(await start(actor.accountId, firstId)).toEqual({ ok: true, operationId: firstId })
    const outcome = await runDurableAiOperationJob({ operationId: firstId }, { overrides })
    expect(outcome.status).toBe('failed')

    // The failed operation still owns the plan and both finished frames.
    const draft = OperationProgressSchema.parse((await getOperationById(firstId))?.progress).design
    expect(draft?.frames?.map((frame) => [frame.name, frame.status])).toEqual([
      ['Overview', 'ready'],
      ['Detail', 'failed'],
      ['Settings', 'ready'],
    ])
    expect(draft?.screens.map((screen) => screen.name)).toEqual(['Overview', 'Settings'])
    expect(
      await acceptDesignGeneration(
        { projectId: fixture.projectId, operationId: firstId },
        actor.request,
      ),
    ).toMatchObject({ ok: false })
    expect(
      await recoverDesignGenerationOperation({ projectId: fixture.projectId }, actor.request),
    ).toMatchObject({ partialOperationId: firstId })

    const failedId = draft?.frames?.[1]?.id ?? ''
    const readyId = draft?.frames?.[0]?.id ?? ''
    const retryId = globalThis.crypto.randomUUID()
    // A finished frame, and another account's draft, cannot be retried.
    expect(
      await start(actor.accountId, globalThis.crypto.randomUUID(), {
        operationId: firstId,
        frameIds: [readyId],
      }),
    ).toMatchObject({ ok: false })
    expect(
      await start(other.accountId, globalThis.crypto.randomUUID(), {
        operationId: firstId,
        frameIds: [failedId],
      }),
    ).toMatchObject({ ok: false })

    failing = false
    generated.length = 0
    const retry = { operationId: firstId, frameIds: [failedId] }
    expect(await start(actor.accountId, retryId, retry)).toEqual({ ok: true, operationId: retryId })
    // A second request while the retry is active joins it.
    expect(await start(actor.accountId, globalThis.crypto.randomUUID(), retry)).toEqual({
      ok: true,
      operationId: retryId,
    })
    await runJob(retryId)
    expect(generated).toEqual(['detail'])
    expect(plans).toBe(1)

    const accepted = await acceptDesignGeneration(
      { projectId: fixture.projectId, operationId: retryId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    const screens = accepted.project.designGenerationResult?.screens ?? []
    expect(screens.map((screen) => screen.id)).toEqual(draft?.frames?.map((frame) => frame.id))
    expect(screens[0]?.html).toBe(draft?.screens[0]?.html)
    expect(screens[1]?.html).toContain('Detail content')
  }, 180_000)

  it('streams validated Design screens progressively without writing canonical Design before acceptance', async () => {
    const fixture = await createP08PlanningProject(actor, 'design-progress')
    const projectId = fixture.projectId
    const deterministic: StructuredGenerator = async (request) => {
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
              featureRef: fixture.featureId,
              requirementRefs: ['Planting management'],
            },
          ],
        })
      }
      return response(
        gardenAdaptiveSpec(fixture.project, {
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
    }
    const deterministicOverrides = {
      structuredGenerator: deterministic,
      limits: { timeoutMs: 15_000, backoffBaseMs: 0 },
    }
    const specStart = await startSpecGenerationForAccount(
      actor.accountId,
      { projectId },
      deterministicOverrides,
      fakeEnqueue,
    )
    if (!specStart.ok) throw new Error(specStart.reason)
    await runDurableAiOperationJob(
      { operationId: specStart.operationId },
      { overrides: deterministicOverrides },
    )
    const specAccepted = await acceptSpecGeneration(
      { projectId, operationId: specStart.operationId },
      actor.request,
    )
    if (!specAccepted.ok) throw new Error(specAccepted.reason)
    const specDocument = specAccepted.project.prdWorkspaceState?.document
    if (!specDocument) throw new Error('Expected an accepted Spec document.')
    const acOperationId = globalThis.crypto.randomUUID()
    const acStart = await startAcGenerationForAccount(
      actor.accountId,
      {
        projectId,
        operationId: acOperationId,
        expectedPrdRevision: specDocument.documentRevision,
        expectedMeaningfulPrdRevision: specDocument.meaningfulRevision,
        expectedPrdWriteRevision: specAccepted.project.prdWriteRevision ?? 0,
      },
      deterministicOverrides,
      fakeEnqueue,
    )
    if (!acStart.ok) throw new Error(acStart.reason)
    await runDurableAiOperationJob(
      { operationId: acOperationId },
      { overrides: deterministicOverrides },
    )
    const acAccepted = await acceptAcGeneration(
      { projectId, operationId: acOperationId },
      actor.request,
    )
    if (!acAccepted.ok) throw new Error(acAccepted.reason)
    const acRevision = acAccepted.project.acWorkspaceState?.revision
    if (!acRevision) throw new Error('Expected accepted AC.')
    const criterionId = acAccepted.project.acWorkspaceState?.criteria[0]?.id ?? ''

    let releaseSecondScreen: () => void = () => undefined
    const secondScreenGate = new Promise<void>((resolve) => {
      releaseSecondScreen = resolve
    })
    const designGenerator: StructuredGenerator = async (request) => {
      if (request.system === DESIGN_GENERATION_SYSTEM_PROMPT) {
        return response({
          screens: [
            {
              key: 'garden-dashboard',
              name: 'Garden dashboard',
              purpose: 'See plots at a glance.',
              screenType: 'application',
              featureIds: [fixture.featureId],
              acceptanceCriterionIds: criterionId ? [criterionId] : [],
              device: 'desktop',
              interactions: ['Open a plot'],
            },
            {
              key: 'plot-detail',
              name: 'Plot detail',
              purpose: 'Review and record plantings in one plot.',
              screenType: 'detail',
              featureIds: [fixture.featureId],
              acceptanceCriterionIds: criterionId ? [criterionId] : [],
              device: 'desktop',
              interactions: ['Record planting'],
            },
          ],
          sharedVisualDirection: 'Calm garden palette with a teal accent.',
        })
      }
      if (request.system === DESIGN_SCREEN_SYSTEM_PROMPT) {
        // The screen being generated is identified by its structured key field;
        // the shared contract now also lists every sibling name and navigation
        // label, so a plain substring search would match both screens.
        const screenKey = (
          JSON.parse(
            request.prompt.replace(/^<project_data>\n/, '').replace(/\n<\/project_data>$/, ''),
          ) as { screen: { key: string } }
        ).screen.key
        const isPlotDetail = screenKey === 'plot-detail'
        if (isPlotDetail) await secondScreenGate
        return response({
          html: designHtml(
            isPlotDetail ? 'Plot detail' : 'Garden dashboard',
            `<section aria-label="Plots"><h2>Your plots</h2><p>Two plots are ready for planting.</p></section>`,
          ),
        })
      }
      throw new Error(`Unexpected prompt: ${request.system.slice(0, 60)}`)
    }
    const designOverrides = {
      structuredGenerator: designGenerator,
      limits: { timeoutMs: 30_000, backoffBaseMs: 0 },
    }
    const designOperationId = globalThis.crypto.randomUUID()
    const started = await startDesignGenerationForAccount(
      actor.accountId,
      {
        projectId,
        operationId: designOperationId,
        expectedProjectRevision: acAccepted.project.revision ?? 0,
        expectedSpecDocumentRevision: specDocument.documentRevision,
        expectedSpecMeaningfulRevision: specDocument.meaningfulRevision,
        expectedSpecWriteRevision: acAccepted.project.prdWriteRevision ?? 0,
        expectedAcRevision: acRevision,
        expectedAcWriteRevision: acAccepted.project.acWriteRevision ?? 0,
      },
      designOverrides,
      fakeEnqueue,
    )
    if (!started.ok) throw new Error(started.reason)
    const job = runDurableAiOperationJob(
      { operationId: designOperationId },
      { overrides: designOverrides },
    )

    await vi.waitFor(
      async () => {
        const row = await getOperationById(designOperationId)
        expect(OperationProgressSchema.parse(row?.progress).design?.screens).toHaveLength(1)
      },
      { interval: 50, timeout: 15_000 },
    )
    const running = await getOperationById(designOperationId)
    expect(running?.status).toBe('running')
    const runningProgress = OperationProgressSchema.parse(running?.progress)
    expect(runningProgress.design?.screens[0]?.name).toBe('Garden dashboard')
    expect(runningProgress.design?.totalScreens).toBe(2)
    expect(runningProgress.design?.completedScreens).toBe(1)
    // Provisional screens never initialize canonical Design state.
    const beforeAcceptance = await getProject({ projectId }, actor.request)
    if (!beforeAcceptance.ok) throw new Error(beforeAcceptance.reason)
    expect(beforeAcceptance.project.designGenerationResult ?? null).toBeNull()

    releaseSecondScreen()
    const outcome = await job
    expect(outcome.status).toBe('completed')
    const finished = await getOperationById(designOperationId)
    expect(finished?.status).toBe('succeeded')
    expect(finished?.progress).toBeNull()

    const accepted = await acceptDesignGeneration(
      { projectId, operationId: designOperationId },
      actor.request,
    )
    if (!accepted.ok) throw new Error(accepted.reason)
    expect(accepted.project.designGenerationResult?.screens.map((screen) => screen.name)).toEqual([
      'Garden dashboard',
      'Plot detail',
    ])
  }, 180_000)
})
