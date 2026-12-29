import { describe, expect, it } from 'vitest'
import { acRequestFingerprint } from '@/server/ai/ac-operations'
import { recoverableOperationProgress } from '@/server/ai/operation-progress'
import { toPublicOperationRecord } from '@/server/ai/operation-runner'
import type { AiOperationRow } from '@/server/ai/operations-store'

const at = '2026-12-29T00:00:00.000Z'

const prd = {
  title: 'LedgerLeaf',
  summary: 'Personal ledger.',
  sections: [
    {
      heading: 'Overview',
      level: 2,
      featureRefs: [],
      blocks: [{ kind: 'paragraph' as const, text: 'Users record expenses.' }],
    },
  ],
  updatedAt: at,
}

const ac = {
  operationId: 'op_ac',
  projectId: 'proj_ledger',
  projectName: 'LedgerLeaf',
  sourcePrdRevision: 'prd_1',
  sourceMeaningfulPrdRevision: 'prd_m1',
  sourceFeatureRevision: 'hier_1',
  criteria: [
    {
      id: 'AC-001',
      displayId: 'AC-001',
      featureId: 'feat_add',
      moduleTitle: 'Transactions',
      sourceRequirementIds: ['sec_overview'],
      title: 'Record an expense',
      criterionKind: 'scenario' as const,
      statement: null,
      details: [],
      givenText: 'The ledger is open.',
      whenText: 'An expense is recorded.',
      thenText: 'The expense is saved.',
      additionalConditions: [],
      scenarioType: null,
      order: 0,
    },
  ],
  document: null,
  generatedAt: at,
}

function row(overrides: Partial<AiOperationRow>): AiOperationRow {
  const date = new Date(at)
  return {
    id: '33333333-3333-4333-8333-333333333333',
    accountId: 'account_1',
    projectId: 'proj_ledger',
    operationType: 'spec.generate-document',
    executionMode: 'worker',
    status: 'failed',
    requestFingerprint: 'fp',
    sourceRevisions: {},
    executableInput: null,
    provider: 'test',
    modelId: 'test-model',
    attemptCount: 1,
    dispatchAttempts: 1,
    recoveryAttempts: 0,
    lastRecoveryAt: null,
    lastDispatchAt: null,
    lastHeartbeatAt: null,
    interruptionReason: null,
    workerJobId: null,
    executionOwner: null,
    executionGeneration: 1,
    leaseExpiresAt: null,
    result: null,
    progress: { prd },
    progressUpdatedAt: date,
    errorCode: 'network',
    errorMessage: 'Network error.',
    errorDetail: null,
    createdAt: date,
    startedAt: date,
    completedAt: date,
    cancelledAt: null,
    ...overrides,
  }
}

describe('partial Spec and Acceptance Criteria drafts after an interrupted generation', () => {
  it('retains only the draft that belongs to the operation type', () => {
    expect(
      recoverableOperationProgress('spec.generate-document', { prd, ac })?.prd?.sections,
    ).toHaveLength(1)
    expect(recoverableOperationProgress('spec.generate-document', { ac })).toBeNull()
    expect(recoverableOperationProgress('ac.generate-criteria', { ac })?.ac?.criteria).toHaveLength(
      1,
    )
    expect(recoverableOperationProgress('design.generate-screens', { prd })).toBeNull()
    expect(recoverableOperationProgress('spec.generate-document', { prd: 'corrupt' })).toBeNull()
  })

  it('does not treat a draft without a single valid section as recoverable', () => {
    expect(
      recoverableOperationProgress('spec.generate-document', { prd: { ...prd, sections: [] } }),
    ).toBeNull()
  })

  it('exposes the retained draft on failed and cancelled records but never as a result', () => {
    for (const status of ['failed', 'cancelled'] as const) {
      const record = toPublicOperationRecord(row({ status }))
      expect(record.progress?.prd?.sections[0]?.heading).toBe('Overview')
      expect(record.result).toBeNull()
    }
    const criteria = toPublicOperationRecord(
      row({ operationType: 'ac.generate-criteria', progress: { ac } }),
    )
    expect(criteria.progress?.ac?.criteria[0]?.displayId).toBe('AC-001')
    expect(toPublicOperationRecord(row({ status: 'succeeded' })).progress).toBeUndefined()
  })
})

describe('acceptance criteria recovery identity', () => {
  it('finds the operation that was started with an instruction', () => {
    const source = {
      projectId: 'proj_ledger',
      expectedPrdDocumentId: 'prd_1',
      expectedPrdRevision: 'prd_1',
      expectedMeaningfulPrdRevision: 'prd_m1',
      expectedPrdWriteRevision: 1,
      expectedFeatureRevision: 'hier_1',
    }
    expect(acRequestFingerprint({ ...source, instruction: 'Generate criteria.' })).toBe(
      acRequestFingerprint(source),
    )
    expect(acRequestFingerprint({ ...source, expectedPrdRevision: 'prd_2' })).not.toBe(
      acRequestFingerprint(source),
    )
  })
})
