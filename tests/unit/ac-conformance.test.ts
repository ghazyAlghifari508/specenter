import { describe, expect, it } from 'vitest'
import { validateAcFeatureCoverage } from '@/server/ai/ac-generation'
import {
  allocateAcIdentity,
  computeCoverage,
  createAcWorkspaceFromGeneration,
  createBlankCriterion,
  filterCriteria,
  groupCriteriaByModule,
  normalizeAcWorkspace,
  restoreAcVersion,
  validateAcceptanceCriterion,
  serializeCriterionMarkdown,
  upsertCriterion,
  validateAcWorkspace,
} from '@/features/ac/domain/criteria'
import {
  computeAcDiff,
  computeAcVersionDiff,
  createAcProposal,
  validateAcProposal,
} from '@/features/ac/domain/diff'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { AcChange, AcceptanceCriterion, AcVersion, AcWorkspaceState } from '@/schemas/ac'
import type { AcceptanceCriteriaGenerationResult, AcceptanceCriterionSeed } from '@/schemas/prd'

const NOW = '2026-11-29T10:00:00.000Z'
const PROJECT_ID = 'proj_fintrack'

function nodes(): FeatureHierarchyNode[] {
  return [
    {
      id: 'project_root',
      kind: 'project',
      parentId: null,
      title: 'Fintrack',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'module_transactions',
      kind: 'module',
      parentId: 'project_root',
      title: 'Transactions',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'feat_add_transaction',
      kind: 'feature',
      parentId: 'module_transactions',
      title: 'Add transaction',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'feat_budget',
      kind: 'feature',
      parentId: 'module_transactions',
      title: 'Monthly budget',
      description: '',
      priority: null,
      order: 1,
    },
  ]
}

function seed(overrides: Partial<AcceptanceCriterionSeed> = {}): AcceptanceCriterionSeed {
  return {
    ...overrides,
    id: overrides.id ?? 'AC-001',
    featureId: overrides.featureId === undefined ? 'feat_add_transaction' : overrides.featureId,
    moduleTitle: overrides.moduleTitle ?? 'Transactions',
    sourceRequirementIds: overrides.sourceRequirementIds ?? ['sec_4_2'],
    title: overrides.title ?? 'Record a valid expense',
    givenText: overrides.givenText ?? 'The user is signed in.',
    whenText: overrides.whenText ?? 'A valid expense is submitted.',
    thenText: overrides.thenText ?? 'The transaction is saved.',
    additionalConditions: overrides.additionalConditions ?? [],
    scenarioType: overrides.scenarioType === undefined ? null : overrides.scenarioType,
    order: overrides.order ?? 0,
  }
}

function workspace(seeds: AcceptanceCriterionSeed[] = [seed()]): AcWorkspaceState {
  const generation: AcceptanceCriteriaGenerationResult = {
    operationId: 'op_ac_conformance',
    projectId: PROJECT_ID,
    projectName: 'Fintrack',
    sourcePrdRevision: 'rev_prd_1',
    sourceMeaningfulPrdRevision: 'rev_meaningful_1',
    sourceFeatureRevision: 'rev_features_1',
    criteria: seeds,
    generatedAt: NOW,
  }
  return createAcWorkspaceFromGeneration(PROJECT_ID, generation, NOW, nodes())
}

function proposalFor(state: AcWorkspaceState, changes: readonly AcChange[]) {
  return createAcProposal({
    projectId: PROJECT_ID,
    baseRevision: state.revision,
    instruction: 'Review the structured changes.',
    assistantSummary: 'Prepared structured changes.',
    changes,
    sourcePrdRevision: 'rev_prd_1',
    sourceFeatureRevision: 'rev_features_1',
    createdAt: NOW,
  })
}

describe('F15 conformance invariants', () => {
  it('recovers invalid records into unique identities without losing criterion content', () => {
    const base = workspace([seed(), seed({ id: 'AC-002', title: 'Reject an invalid amount' })])
    const broken: AcWorkspaceState = {
      ...base,
      criteria: [
        { ...base.criteria[0]!, id: '', displayId: '', projectId: 'other_project' },
        { ...base.criteria[1]!, id: 'AC-001', displayId: 'AC-001' },
      ],
    }

    const normalized = normalizeAcWorkspace(broken, PROJECT_ID, NOW)

    expect(
      validateAcWorkspace(normalized, PROJECT_ID).filter((issue) => issue.severity === 'error'),
    ).toEqual([])
    expect(new Set(normalized.criteria.map((criterion) => criterion.id)).size).toBe(2)
    expect(new Set(normalized.criteria.map((criterion) => criterion.displayId)).size).toBe(2)
    expect(normalized.criteria.map((criterion) => criterion.title)).toEqual([
      'Record a valid expense',
      'Reject an invalid amount',
    ])
  })

  it('allocates fresh display IDs after restoring an older version', () => {
    const base = workspace([seed(), seed({ id: 'AC-002', title: 'Reject an invalid amount' })])
    const version: AcVersion = {
      id: 'acver_initial',
      projectId: PROJECT_ID,
      revision: 'rev_initial',
      criteria: [base.criteria[0]!],
      source: 'manual',
      title: 'Initial criteria',
      createdAt: NOW,
      sourcePrdRevision: 'rev_prd_1',
      sourceFeatureRevision: 'rev_features_1',
      nextDisplayNumber: 2,
    }

    const current = upsertCriterion(base, { ...base.criteria[0]!, title: 'Edited before restore' })
    const restored = restoreAcVersion(current, version, NOW)
    const allocated = allocateAcIdentity(restored, NOW)

    expect(restored.criteria.map((criterion) => criterion.displayId)).toEqual(['AC-001'])
    expect(allocated.displayId).toBe('AC-003')
    expect(restored.versions.at(-1)?.source).toBe('restored')
    expect(restored.versions.some((item) => item.title === 'Before restore')).toBe(true)
  })

  it('invalidates ready proposals even when restore returns to the same content revision', () => {
    const base = workspace()
    const version: AcVersion = {
      ...base.versions[0]!,
      revision: base.revision,
      criteria: base.criteria,
    }
    const proposal = proposalFor(base, [])
    const current: AcWorkspaceState = {
      ...base,
      conversations: base.conversations.map((conversation) => ({
        ...conversation,
        proposals: [proposal],
      })),
    }

    const restored = restoreAcVersion(current, version, NOW)

    expect(restored.revision).toBe(base.revision)
    expect(restored.conversations[0]?.proposals[0]?.status).toBe('outdated')
  })

  it('compares historical criterion content while ignoring revision bookkeeping and condition IDs', () => {
    const base = workspace([
      seed({ id: 'AC-001', sourceRequirementIds: ['sec_4_2', 'sec_1'] }),
      seed({ id: 'AC-002', title: 'Reject an invalid amount', order: 1 }),
    ])
    const before = {
      ...base.criteria[0]!,
      sourcePrdRevision: 'prd_old',
      additionalConditions: [
        { id: 'condition_old', phase: 'then' as const, text: 'A receipt is sent.' },
      ],
    }
    const modified = {
      ...before,
      sourceRequirementIds: ['sec_1', 'sec_4_2'],
      sourcePrdRevision: 'prd_current',
      thenText: 'The transaction is saved and confirmed.',
      additionalConditions: [
        { id: 'condition_new', phase: 'then' as const, text: 'A receipt is sent.' },
      ],
    }
    const added = { ...base.criteria[0]!, id: 'AC-003', displayId: 'AC-003', order: 2 }

    const changes = computeAcVersionDiff([before, base.criteria[1]!], [modified, added])

    expect(changes.map((change) => change.kind)).toEqual(['modify', 'remove', 'add'])
    expect(changes[0]?.fieldChanges.map((change) => change.field)).toEqual(['thenText'])
    expect(
      computeAcVersionDiff(
        [before],
        [
          {
            ...before,
            sourceRequirementIds: ['sec_1', 'sec_4_2'],
            sourcePrdRevision: 'prd_current',
            additionalConditions: [
              { id: 'condition_new', phase: 'then', text: 'A receipt is sent.' },
            ],
          },
        ],
      ),
    ).toEqual([])
  })

  it('keeps a manual criterion uncommitted until valid required fields are saved', () => {
    const base = workspace()
    const identity = allocateAcIdentity(base, NOW)
    const draft = createBlankCriterion(PROJECT_ID, 'Transactions', identity, 2, 'rev_prd_1', NOW)

    expect(base.criteria).toHaveLength(1)
    expect(validateAcceptanceCriterion(draft, PROJECT_ID).map((issue) => issue.path)).toEqual(
      expect.arrayContaining(['title', 'givenText', 'whenText', 'thenText']),
    )

    const saved = upsertCriterion(base, {
      ...draft,
      title: 'Archive an expense',
      givenText: 'The user is signed in.',
      whenText: 'An archive action is confirmed.',
      thenText: 'The expense is archived.',
    })

    expect(saved.criteria).toHaveLength(2)
    expect(saved.criteria[1]?.displayId).toBe('AC-002')
    expect(
      validateAcWorkspace(saved, PROJECT_ID).filter((issue) => issue.severity === 'error'),
    ).toEqual([])
  })

  it('retains additional-condition phases and marks unresolved references in export', () => {
    const base = workspace()
    const edited: AcceptanceCriterion = {
      ...base.criteria[0]!,
      sourceRequirementIds: [],
      featureId: 'feat_missing',
      additionalConditions: [{ id: 'cond_1', phase: 'then', text: 'A receipt is emailed.' }],
    }

    const markdown = serializeCriterionMarkdown(edited, null, nodes())

    expect(markdown).toContain('**And (then):** A receipt is emailed.')
    expect(markdown).toContain('Unresolved reference (feat_missing)')
    expect(markdown).toContain('Source requirement: Unlinked')
  })

  it('composes search and filters while totals remain independent', () => {
    const base = workspace([
      seed(),
      seed({
        id: 'AC-002',
        title: 'Reject an invalid amount',
        featureId: null,
        sourceRequirementIds: [],
        scenarioType: 'validation',
        order: 1,
      }),
    ])
    const filtered = filterCriteria(
      base.criteria,
      { query: 'REJECT', scenarioTypes: ['validation'], unlinkedOnly: true },
      nodes(),
      new Set(['sec_4_2']),
    )

    expect(filtered.map((criterion) => criterion.displayId)).toEqual(['AC-002'])
    expect(filterCriteria(base.criteria, { query: 'no matching text' }, nodes())).toEqual([])
    expect(filterCriteria(base.criteria, {}, nodes())).toHaveLength(2)
    expect(
      groupCriteriaByModule(base.criteria, nodes()).reduce(
        (total, group) => total + group.count,
        0,
      ),
    ).toBe(2)
  })

  it('counts features rather than criterion quantity and tolerates no-feature projects', () => {
    const base = workspace([
      seed(),
      seed({ id: 'AC-002', featureId: 'feat_add_transaction', order: 1 }),
    ])

    const coverage = computeCoverage(base.criteria, nodes())

    expect(coverage.totalFeatures).toBe(2)
    expect(coverage.coveredFeatureIds).toEqual(['feat_add_transaction'])
    expect(coverage.uncovered.map((item) => item.featureId)).toEqual(['feat_budget'])
    expect(computeCoverage(base.criteria, []).totalFeatures).toBe(0)
  })

  it('rejects generated criteria that leave any confirmed feature uncovered', () => {
    const partial = workspace([seed()])
    const incomplete = validateAcFeatureCoverage(partial.criteria, nodes())
    expect(incomplete.ok).toBe(false)
    if (!incomplete.ok) {
      expect(incomplete.errors[0]).toContain('Monthly budget')
      expect(incomplete.errors[0]).toContain('feat_budget')
    }

    const complete = workspace([seed(), seed({ id: 'AC-002', featureId: 'feat_budget', order: 1 })])
    expect(validateAcFeatureCoverage(complete.criteria, nodes())).toEqual({ ok: true })
  })

  it('rejects invalid proposals and exposes actual source-reference changes', () => {
    const base = workspace()
    const target = base.criteria[0]!
    const modified: AcceptanceCriterion = {
      ...target,
      sourceRequirementIds: ['sec_4_3'],
    }
    const changes = computeAcDiff(base.criteria, [modified])

    expect(changes).toHaveLength(1)
    expect(changes[0]?.fieldChanges).toEqual([
      expect.objectContaining({
        field: 'sourceRequirementIds',
        before: 'sec_4_2',
        after: 'sec_4_3',
      }),
    ])
    const duplicate = validateAcProposal(
      proposalFor(base, [
        {
          kind: 'add',
          criterionId: 'AC-002',
          before: null,
          after: { ...target, id: 'AC-002', displayId: 'AC-001' },
          fieldChanges: [],
        },
      ]),
      base,
    )
    expect(duplicate.some((issue) => issue.message.includes('already exists'))).toBe(true)

    const missing = validateAcProposal(
      proposalFor(base, [
        {
          kind: 'modify',
          criterionId: 'AC-999',
          before: target,
          after: target,
          fieldChanges: [],
        },
      ]),
      base,
    )
    expect(missing.some((issue) => issue.message.includes('missing criterion'))).toBe(true)

    const contradictory = validateAcProposal(
      proposalFor(base, [
        { kind: 'remove', criterionId: target.id, before: target, after: null, fieldChanges: [] },
        {
          kind: 'modify',
          criterionId: target.id,
          before: target,
          after: target,
          fieldChanges: [],
        },
      ]),
      base,
    )
    expect(contradictory.some((issue) => issue.message.includes('Contradictory'))).toBe(true)
  })

  it('reports cross-project and unresolved references without deleting criteria', () => {
    const base = workspace()
    const issues = validateAcceptanceCriterion(
      {
        ...base.criteria[0]!,
        projectId: 'other_project',
        featureId: 'feat_other',
        sourceRequirementIds: ['sec_other'],
      },
      PROJECT_ID,
      new Set(nodes().map((node) => node.id)),
      new Set(['sec_4_2']),
    )

    expect(issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining(['projectId', 'featureId', 'sourceRequirementIds']),
    )
    expect(issues.find((issue) => issue.path === 'projectId')?.severity).toBe('error')
    expect(issues.find((issue) => issue.path === 'featureId')?.severity).toBe('review')
  })
})
