import { describe, expect, it } from 'vitest'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  computeAcRevision,
  computeCoverage,
  createAcWorkspaceFromGeneration,
  duplicateCriterion,
  filterCriteria,
  groupCriteriaByModule,
  removeCriterion,
  serializeAcToMarkdown,
  upsertCriterion,
} from '@/features/ac/domain/criteria'
import { applyAcProposal, computeAcDiff, invalidateStaleProposals } from '@/features/ac/domain/diff'
import { detectAcUpstreamDrift } from '@/features/ac/domain/drift'
import type { AcceptanceCriteriaGenerationResult, AcceptanceCriterionSeed } from '@/schemas/prd'

const NOW = '2026-11-29T10:00:00.000Z'

function seed(overrides: Partial<AcceptanceCriterionSeed> = {}): AcceptanceCriterionSeed {
  return {
    id: 'AC-001',
    featureId: 'feat_add_transaction',
    moduleTitle: 'Transactions',
    sourceRequirementIds: ['sec_4_2'],
    title: 'Record a valid expense',
    givenText: 'The user is signed in.',
    whenText: 'A valid expense is submitted.',
    thenText: 'The transaction is saved.',
    additionalConditions: overrides.additionalConditions ?? [],
    scenarioType: overrides.scenarioType ?? null,
    ...overrides,
  }
}

function generation(
  criteria: AcceptanceCriterionSeed[] = [seed()],
): AcceptanceCriteriaGenerationResult {
  return {
    operationId: 'op_ac_1',
    projectId: 'proj_fintrack',
    projectName: 'Fintrack',
    sourcePrdRevision: 'rev_prd_1',
    sourceMeaningfulPrdRevision: 'rev_meaningful_1',
    sourceFeatureRevision: 'rev_features_1',
    criteria,
    generatedAt: NOW,
  }
}

describe('F15 acceptance criteria domain', () => {
  it('seeds a workspace from generation with stable identities and deterministic scenario types', () => {
    const workspace = createAcWorkspaceFromGeneration(
      'proj_fintrack',
      generation([seed(), seed({ id: 'AC-002', title: 'Reject an invalid amount' })]),
      NOW,
    )

    expect(workspace.criteria.map((criterion) => criterion.id)).toEqual(['AC-001', 'AC-002'])
    expect(workspace.criteria[0]?.scenarioType).toBe('happy-path')
    expect(workspace.criteria[1]?.scenarioType).toBe('validation')
    expect(workspace.source?.sourceMeaningfulPrdRevision).toBe('rev_meaningful_1')
    expect(workspace.revision).toBe(computeAcRevision(workspace.criteria))
  })

  it('computes an order-independent revision that changes with criterion content', () => {
    const first = createAcWorkspaceFromGeneration('proj_fintrack', generation([seed()]), NOW)
    const second = createAcWorkspaceFromGeneration(
      'proj_fintrack',
      generation([seed({ id: 'AC-002', title: 'Other criterion' })]),
      NOW,
    )

    expect(computeAcRevision([...first.criteria])).toBe(
      computeAcRevision([...first.criteria].reverse()),
    )
    expect(computeAcRevision(second.criteria)).not.toBe(computeAcRevision(first.criteria))
  })

  it('groups criteria by module and preserves first appearance order', () => {
    const workspace = createAcWorkspaceFromGeneration(
      'proj_fintrack',
      generation([
        seed({ id: 'AC-001' }),
        seed({ id: 'AC-002', moduleTitle: 'Budgets' }),
        seed({ id: 'AC-003', moduleTitle: 'Transactions' }),
      ]),
      NOW,
    )

    const groups = groupCriteriaByModule(workspace.criteria)
    expect(groups.map((group) => group.title)).toEqual(['Transactions', 'Budgets'])
    expect(groups[0]?.criteria.map((criterion) => criterion.id)).toEqual(['AC-001', 'AC-003'])
    expect(groups[0]?.count).toBe(2)
  })

  it('filters criteria by query, module, scenario type, and unlinked state', () => {
    const criteria = [
      seed({ id: 'AC-001' }),
      seed({
        id: 'AC-002',
        moduleTitle: 'Budgets',
        featureId: null,
        title: 'Reject invalid budget',
        whenText: 'A negative limit is entered.',
      }),
    ]
    const workspace = createAcWorkspaceFromGeneration('proj_fintrack', generation(criteria), NOW)

    expect(filterCriteria(workspace.criteria, { query: 'negative' }).map((c) => c.id)).toEqual([
      'AC-002',
    ])
    expect(filterCriteria(workspace.criteria, { moduleId: 'Budgets' }).map((c) => c.id)).toEqual([
      'AC-002',
    ])
    expect(
      filterCriteria(workspace.criteria, { scenarioTypes: ['validation'] }).map((c) => c.id),
    ).toEqual(['AC-002'])
    expect(filterCriteria(workspace.criteria, { unlinkedOnly: true }).map((c) => c.id)).toEqual([
      'AC-002',
    ])
  })

  it('computes coverage against feature hierarchy nodes', () => {
    const nodes: FeatureHierarchyNode[] = [
      {
        id: 'mod_transactions',
        kind: 'module',
        parentId: 'root',
        title: 'Transactions',
        description: '',
        priority: null,
        order: 0,
      },
      {
        id: 'feat_add_transaction',
        kind: 'feature',
        parentId: 'mod_transactions',
        title: 'Add transaction',
        description: '',
        priority: null,
        order: 0,
      },
      {
        id: 'feat_categories',
        kind: 'feature',
        parentId: 'mod_transactions',
        title: 'Categories',
        description: '',
        priority: null,
        order: 1,
      },
    ]
    const workspace = createAcWorkspaceFromGeneration(
      'proj_fintrack',
      generation([seed({ featureId: 'feat_add_transaction' })]),
      NOW,
    )

    const coverage = computeCoverage(workspace.criteria, nodes)
    expect(coverage.totalFeatures).toBe(2)
    expect(coverage.coveredFeatureIds).toEqual(['feat_add_transaction'])
    expect(coverage.uncovered.map((item) => item.featureId)).toEqual(['feat_categories'])
  })

  it('updates, duplicates and removes criteria with a fresh workspace revision', () => {
    const workspace = createAcWorkspaceFromGeneration('proj_fintrack', generation(), NOW)
    const original = workspace.criteria[0]!

    const updated = upsertCriterion(workspace, { ...original, title: 'Updated title' }, NOW)
    expect(updated.criteria[0]?.title).toBe('Updated title')
    expect(updated.revision).not.toBe(workspace.revision)

    const duplicated = duplicateCriterion(updated, original.id, NOW)
    expect(duplicated.criteria).toHaveLength(2)
    expect(duplicated.criteria[1]?.id).toBe('AC-002')

    const removed = removeCriterion(duplicated, original.id)
    expect(removed.criteria.map((c) => c.id)).toEqual(['AC-002'])
  })

  it('computes structured additions, modifications and removals', () => {
    const before = createAcWorkspaceFromGeneration(
      'proj_fintrack',
      generation([seed({ id: 'AC-001' }), seed({ id: 'AC-002', title: 'Second' })]),
      NOW,
    )
    const after = upsertCriterion(
      upsertCriterion(before, { ...before.criteria[1]!, title: 'Second updated' }, NOW),
      {
        ...seed({ id: 'AC-003', title: 'Third' }),
        createdAt: NOW,
        updatedAt: NOW,
        displayId: 'AC-003',
        sourcePrdRevision: null,
        order: 0,
        scenarioType: 'happy-path',
        projectId: 'proj_fintrack',
      },
      NOW,
    )
    const removed = removeCriterion(after, 'AC-001')

    const changes = computeAcDiff(before.criteria, removed.criteria)
    expect(changes.map((change) => change.kind)).toEqual(['remove', 'modify', 'add'])
    expect(changes.find((change) => change.kind === 'modify')?.fieldChanges).toEqual([
      { field: 'title', before: 'Second', after: 'Second updated' },
    ])
  })

  it('applies a proposal only on its base revision and invalidates stale proposals', () => {
    const workspace = createAcWorkspaceFromGeneration('proj_fintrack', generation(), NOW)
    const changed = upsertCriterion(workspace, { ...workspace.criteria[0]!, title: 'Changed' }, NOW)
    const proposal = {
      id: 'prop_ac_1',
      projectId: 'proj_fintrack',
      target: 'ac' as const,
      artifactId: 'ac_proj_fintrack',
      baseRevision: workspace.revision,
      sourcePrdRevision: null,
      sourceFeatureRevision: null,
      instruction: 'Improve title',
      assistantSummary: 'Improved the title.',
      status: 'ready' as const,
      createdAt: NOW,
      changes: computeAcDiff(workspace.criteria, changed.criteria),
    }

    expect(applyAcProposal(workspace, proposal)?.criteria[0]?.title).toBe('Changed')
    expect(
      applyAcProposal(
        upsertCriterion(workspace, { ...workspace.criteria[0]!, title: 'Manual edit' }, NOW),
        proposal,
      ),
    ).toBeNull()

    const stale = invalidateStaleProposals(changed, [{ ...proposal, baseRevision: 'rev_old' }])
    expect(stale.conversations[0]?.proposals[0]?.status).toBe('outdated')
  })

  it('detects upstream PRD drift from the meaningful revision', () => {
    const result = generation()
    expect(
      detectAcUpstreamDrift(result, {
        meaningfulRevision: 'rev_meaningful_2',
        documentRevision: 'rev_prd_2',
      }),
    ).toEqual({ hasDrift: true })
    expect(
      detectAcUpstreamDrift(result, {
        meaningfulRevision: 'rev_meaningful_1',
        documentRevision: 'rev_prd_1',
      }),
    ).toEqual({ hasDrift: false })
  })

  it('exports structured Given/When/Then markdown with requirement references', () => {
    const workspace = createAcWorkspaceFromGeneration('proj_fintrack', generation(), NOW)
    const markdown = serializeAcToMarkdown('Fintrack', workspace.criteria)

    expect(markdown).toContain('## Transactions')
    expect(markdown).toContain('### AC-001 - Record a valid expense')
    expect(markdown).toContain('Given: The user is signed in.')
    expect(markdown).toContain('When: A valid expense is submitted.')
    expect(markdown).toContain('Then: The transaction is saved.')
    expect(markdown).toContain('Source requirement: sec_4_2')
  })
})
