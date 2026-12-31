import { describe, expect, it, vi } from 'vitest'
import {
  buildScopeNodeId,
  type ScopeProvisionalProgress,
} from '@/features/feature-canvas/domain/generation/provisional-scope'
import { evaluateStackCompatibility } from '@/features/tech-stack/compatibility-rules'
import {
  buildRecommendedBaseline,
  createDraftFromBaseline,
} from '@/features/tech-stack/content/recommendation-fixtures'
import { computeDiscoveryRevision } from '@/schemas/tech-stack'
import type { AuthorizedAiProjectContext } from '@/server/ai/context'
import type {
  ExecutionHooks,
  StreamingGenerationRequest,
  StructuredStreamGenerator,
} from '@/server/ai/execution'
import { executeFeatureGeneration } from '@/server/ai/feature-generation'
import { BRIEF_REASONING_INSTRUCTION } from '@/server/ai/prompt-material'
import { toPublicOperationRecord } from '@/server/ai/operation-runner'
import type { AiOperationRow } from '@/server/ai/operations-store'

const OP_ID = '33333333-3333-4333-8333-333333333333'

function createTestHooks(): ExecutionHooks {
  return {
    beginAttempt: async ({ operationId }) => ({
      attemptId: `${operationId}-attempt-1`,
      attemptNumber: 1,
      startedAtMs: Date.now(),
      startedAtIso: new Date().toISOString(),
    }),
    finishAttempt: async () => undefined,
  }
}

function buildAuthorizedContext(options?: {
  platform?: 'web' | 'mobile'
  existingRootId?: string
}): AuthorizedAiProjectContext {
  const projectId = 'proj_stream_scope'
  const platform = options?.platform ?? 'web'
  const confirmedDiscovery = {
    projectId,
    projectName: platform === 'mobile' ? 'FieldNotes Mobile' : 'FieldNotes Web',
    platform,
    ideaText:
      platform === 'mobile'
        ? 'Offline-first mobile field inspection checklist app.'
        : 'Web app for tracking project budgets and expenses.',
    categoryKey: 'generic' as const,
    analysisSummary: 'Focused core workflows.',
    items: [],
    confirmedAt: '2026-12-29T00:00:00.000Z',
  }
  const techStackDraft = createDraftFromBaseline({
    projectId,
    baseline: buildRecommendedBaseline({
      projectName: confirmedDiscovery.projectName,
      confirmedDiscovery,
      mode: 'complete',
      platform,
    }),
  })
  techStackDraft.compatibility = evaluateStackCompatibility(techStackDraft)
  const discoveryRevision = computeDiscoveryRevision(confirmedDiscovery)
  const existingCanvas = options?.existingRootId
    ? {
        projectId,
        hierarchyRevision: 'hier_prev',
        writeRevision: 2,
        discoveryRevision,
        stackRevision: 'stk_old',
        nodes: [
          {
            id: options.existingRootId,
            kind: 'project' as const,
            parentId: null,
            title: confirmedDiscovery.projectName,
            description: confirmedDiscovery.ideaText,
            priority: null,
            order: 0,
          },
        ],
        positions: { [options.existingRootId]: { x: 0, y: 0 } },
        hasInitialLayout: true,
        collapsedIds: [],
        scopeExclusions: [],
        updatedAt: '2026-12-29T00:00:00.000Z',
      }
    : null

  return {
    confirmedDiscovery,
    discoveryDraft: null,
    techStackDraft,
    row: {
      id: projectId,
      ownerId: '00000000-0000-4000-8000-000000000001',
      name: confirmedDiscovery.projectName,
      description: confirmedDiscovery.ideaText,
      platform,
      lifecycle: 'active',
      planningStage: existingCanvas ? 'features' : 'tech-stack',
      isDraft: true,
      discoveryDraft: null,
      confirmedDiscovery,
      techStackDraft,
      featureGenerationHandoff: null,
      featureCanvasState: existingCanvas,
      initialPrdHandoff: null,
      assistantState: null,
      revision: 3,
      discoveryWriteRevision: 1,
      techStackWriteRevision: 2,
      assistantWriteRevision: 0,
      createdAt: new Date('2026-12-29T00:00:00.000Z'),
      updatedAt: new Date('2026-12-29T00:00:00.000Z'),
      archivedAt: null,
      deletedAt: null,
    },
  }
}

const VALID_OUTPUT = {
  nodes: [
    {
      ref: 'expenses',
      parentRef: null,
      kind: 'module',
      title: 'Expense Tracking',
      description: 'Organize recorded expenses.',
    },
    {
      ref: 'add_expense',
      parentRef: 'expenses',
      kind: 'feature',
      title: 'Add Expense',
      description: 'Record a new expense item.',
    },
    {
      ref: 'validate_amount',
      parentRef: 'add_expense',
      kind: 'subfeature',
      title: 'Validate Amount',
      description: 'Require a positive numeric amount.',
    },
  ],
}

describe('executeFeatureGeneration progressive streaming', () => {
  it('emits validated provisional snapshots incrementally with id parity against final handoff', async () => {
    const context = buildAuthorizedContext({ platform: 'mobile' })
    const snapshots: ScopeProvisionalProgress[] = []
    let capturedRequest: StreamingGenerationRequest | null = null

    const streamGenerator: StructuredStreamGenerator = (request) => {
      capturedRequest = request
      async function* partials() {
        yield { nodes: [VALID_OUTPUT.nodes[0]] } // trailing element withheld
        yield { nodes: [VALID_OUTPUT.nodes[0], { ref: 'add_exp', title: 'Add' }] } // emits module only
        yield { nodes: [VALID_OUTPUT.nodes[0], VALID_OUTPUT.nodes[1], { ref: 'val' }] } // emits module + feature
        yield VALID_OUTPUT // trailing subfeature withheld until final validating snapshot
      }
      return {
        partials: partials(),
        completed: Promise.resolve({
          output: VALID_OUTPUT,
          usage: { inputTokens: 20, outputTokens: 30, totalTokens: 50 },
          finishReason: 'stop',
        }),
      }
    }

    const handoff = await executeFeatureGeneration({
      operationId: OP_ID,
      context,
      runtime: { model: null, modelId: 'test-model', provider: 'test' },
      overrides: { structuredStreamGenerator: streamGenerator, limits: { backoffBaseMs: 0 } },
      hooks: createTestHooks(),
      signal: new AbortController().signal,
      onProvisional: (provisional) => {
        snapshots.push(provisional)
      },
    })

    // Prompt carries the confirmed mobile platform and warns against speculative tech-driven features.
    const captured = capturedRequest as StreamingGenerationRequest | null
    expect(captured?.prompt).toContain('"platform":"mobile"')
    expect(captured?.system).toContain('do not invent unrequested features')
    // Open-ended reasoning kept the canvas empty for over a minute and could
    // exceed the output budget before the answer was written.
    expect(captured?.system).toContain(BRIEF_REASONING_INSTRUCTION)

    // Progressive snapshots arrived before validating, with strictly monotonic sequence numbers.
    expect(snapshots.length).toBeGreaterThanOrEqual(3)
    expect(snapshots.map((snapshot) => snapshot.sequence)).toEqual(
      snapshots.map((_, index) => index + 1),
    )
    expect(snapshots[0]?.stage).toBe('generating')
    expect(snapshots[0]?.nodes.map((node) => node.id)).toEqual([
      `${OP_ID}:root`,
      buildScopeNodeId(OP_ID, 'expenses'),
    ])
    expect(snapshots[1]?.nodes.map((node) => node.id)).toEqual([
      `${OP_ID}:root`,
      buildScopeNodeId(OP_ID, 'expenses'),
      buildScopeNodeId(OP_ID, 'add_expense'),
    ])
    const finalSnapshot = snapshots.at(-1)!
    expect(finalSnapshot.stage).toBe('validating')
    expect(finalSnapshot.nodes.map((node) => node.id)).toEqual(
      handoff.seedNodes.map((node) => node.id),
    )
  })

  it('preserves existing root id and retains partial snapshots when the stream fails mid-way', async () => {
    const context = buildAuthorizedContext({ existingRootId: 'root_existing_1' })
    const snapshots: ScopeProvisionalProgress[] = []
    let callCount = 0

    const streamGenerator: StructuredStreamGenerator = () => {
      callCount += 1
      async function* partials() {
        if (callCount === 1) {
          yield { nodes: [VALID_OUTPUT.nodes[0], VALID_OUTPUT.nodes[1], { ref: 'partial' }] }
          throw new Error('stream interrupted')
        }
        // Retry attempt produces fewer nodes before failing; must not overwrite richer partial.
        yield { nodes: [VALID_OUTPUT.nodes[0], { ref: 'partial_2' }] }
        throw new Error('stream interrupted again')
      }
      return {
        partials: partials(),
        completed: Promise.reject(new Error('stream interrupted')),
      }
    }

    await expect(
      executeFeatureGeneration({
        operationId: OP_ID,
        context,
        runtime: { model: null, modelId: 'test-model', provider: 'test' },
        overrides: {
          structuredStreamGenerator: streamGenerator,
          limits: { maxAttempts: 2, backoffBaseMs: 0 },
        },
        hooks: createTestHooks(),
        signal: new AbortController().signal,
        onProvisional: (provisional) => {
          snapshots.push(provisional)
        },
      }),
    ).rejects.toThrow()

    expect(snapshots).toHaveLength(1)
    expect(snapshots[0]?.rootId).toBe('root_existing_1')
    expect(snapshots[0]?.nodes.map((node) => node.id)).toEqual([
      'root_existing_1',
      buildScopeNodeId(OP_ID, 'expenses'),
      buildScopeNodeId(OP_ID, 'add_expense'),
    ])
  })

  it('exposes retained features progress on failed/cancelled Scope operations but hides it on succeeded or other terminal operations', () => {
    const baseRow: AiOperationRow = {
      id: OP_ID,
      accountId: '00000000-0000-4000-8000-000000000001',
      projectId: 'proj_stream_scope',
      operationType: 'tech-stack.generate-features',
      executionMode: 'worker',
      status: 'failed',
      modelId: 'test-model',
      provider: '9router',
      requestFingerprint: 'fp',
      sourceRevisions: {},
      attemptCount: 1,
      workerJobId: 'job_1',
      executionOwner: null,
      executionGeneration: 1,
      leaseExpiresAt: null,
      lastHeartbeatAt: null,
      dispatchAttempts: 1,
      lastDispatchAt: null,
      recoveryAttempts: 0,
      lastRecoveryAt: null,
      interruptionReason: null,
      executableInput: null,
      result: null,
      progress: {
        features: {
          operationId: OP_ID,
          projectId: 'proj_stream_scope',
          rootId: `${OP_ID}:root`,
          sequence: 2,
          stage: 'generating',
          nodes: [
            {
              id: `${OP_ID}:root`,
              kind: 'project',
              parentId: null,
              title: 'FieldNotes Web',
              description: '',
              priority: null,
              order: 0,
            },
            {
              id: buildScopeNodeId(OP_ID, 'expenses'),
              kind: 'module',
              parentId: `${OP_ID}:root`,
              title: 'Expense Tracking',
              description: 'Track expenses.',
              priority: null,
              order: 0,
            },
          ],
          unresolvedRefCount: 0,
          updatedAt: '2026-12-29T00:00:00.000Z',
        },
      },
      progressUpdatedAt: new Date('2026-12-29T00:00:00.000Z'),
      errorCode: 'network',
      errorMessage: 'Network error.',
      errorDetail: null,
      createdAt: new Date('2026-12-29T00:00:00.000Z'),
      startedAt: new Date('2026-12-29T00:00:00.000Z'),
      completedAt: new Date('2026-12-29T00:00:00.000Z'),
      cancelledAt: null,
    }

    const failedScope = toPublicOperationRecord(baseRow)
    expect(failedScope.progress?.features?.nodes).toHaveLength(2)

    const cancelledScope = toPublicOperationRecord({ ...baseRow, status: 'cancelled' })
    expect(cancelledScope.progress?.features?.nodes).toHaveLength(2)

    const succeededScope = toPublicOperationRecord({ ...baseRow, status: 'succeeded' })
    expect(succeededScope.progress).toBeUndefined()

    const failedAc = toPublicOperationRecord({
      ...baseRow,
      operationType: 'ac.generate-criteria',
      progress: { prd: undefined },
    })
    expect(failedAc.progress).toBeUndefined()
  })

  it('buffers multi-level out-of-order streamed entities and attaches them once parents arrive', async () => {
    const context = buildAuthorizedContext()
    const snapshots: ScopeProvisionalProgress[] = []

    const streamGenerator: StructuredStreamGenerator = () => {
      async function* partials() {
        // Subfeature and feature arrive before module (out of order).
        yield { nodes: [VALID_OUTPUT.nodes[2], VALID_OUTPUT.nodes[1], { ref: 'tmp' }] }
        // Module arrives; all buffered descendants attach cleanly in one pass.
        yield {
          nodes: [
            VALID_OUTPUT.nodes[2],
            VALID_OUTPUT.nodes[1],
            VALID_OUTPUT.nodes[0],
            { ref: 't' },
          ],
        }
        yield { nodes: [VALID_OUTPUT.nodes[2], VALID_OUTPUT.nodes[1], VALID_OUTPUT.nodes[0]] }
      }
      return {
        partials: partials(),
        completed: Promise.resolve({
          output: { nodes: [VALID_OUTPUT.nodes[2], VALID_OUTPUT.nodes[1], VALID_OUTPUT.nodes[0]] },
          usage: { inputTokens: 15, outputTokens: 20, totalTokens: 35 },
          finishReason: 'stop',
        }),
      }
    }

    const handoff = await executeFeatureGeneration({
      operationId: OP_ID,
      context,
      runtime: { model: null, modelId: 'test-model', provider: 'test' },
      overrides: { structuredStreamGenerator: streamGenerator, limits: { backoffBaseMs: 0 } },
      hooks: createTestHooks(),
      signal: new AbortController().signal,
      onProvisional: (provisional) => {
        snapshots.push(provisional)
      },
    })

    // First partial had only orphan subfeature + feature -> nothing attached to root prematurely.
    expect(snapshots.length).toBeGreaterThanOrEqual(2)
    expect(snapshots[0]?.nodes.map((node) => node.kind)).toEqual([
      'project',
      'module',
      'feature',
      'subfeature',
    ])
    expect(snapshots[0]?.unresolvedRefCount).toBe(0)
    expect(handoff.seedNodes).toHaveLength(4)
  })

  it('keeps non-streaming executeFeatureGeneration path working when only structuredGenerator is provided', async () => {
    const context = buildAuthorizedContext()
    const generator = vi.fn().mockResolvedValue({
      output: VALID_OUTPUT,
      usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
      text: JSON.stringify(VALID_OUTPUT),
      finishReason: 'stop',
    })

    const handoff = await executeFeatureGeneration({
      operationId: OP_ID,
      context,
      runtime: { model: null, modelId: 'test-model', provider: 'test' },
      overrides: { structuredGenerator: generator, limits: { backoffBaseMs: 0 } },
      hooks: createTestHooks(),
      signal: new AbortController().signal,
    })

    expect(generator).toHaveBeenCalledTimes(1)
    expect(handoff.seedNodes).toHaveLength(4)
  })
})
