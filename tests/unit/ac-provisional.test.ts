import { describe, expect, it } from 'vitest'
import {
  provisionalAcResultFromPartial,
  type CanonicalAcBuildContext,
} from '@/server/ai/ac-generation'
import {
  AC_PROGRESS_LIMITS,
  boundAcProvisional,
  provisionalAcSize,
  type AcProvisionalDocument,
} from '@/features/ac/domain/generation/provisional-criteria'
import { createLatestProgressWriter } from '@/server/ai/progress-writer'
import { ProjectFeatureCanvasStateSchema } from '@/features/feature-canvas/domain/hierarchy-schema'

const canvas = ProjectFeatureCanvasStateSchema.parse({
  projectId: 'proj_ac',
  hierarchyRevision: 'hier_1',
  discoveryRevision: 'disc_1',
  stackRevision: 'stack_1',
  nodes: [
    {
      id: 'root',
      kind: 'project',
      parentId: null,
      title: 'LedgerLeaf',
      description: '',
      priority: null,
      order: 0,
    },
    {
      id: 'mod_tx',
      kind: 'module',
      parentId: 'root',
      title: 'Transactions',
      description: '',
      priority: null,
      order: 1,
    },
    {
      id: 'feat_add',
      kind: 'feature',
      parentId: 'mod_tx',
      title: 'Record expense',
      description: '',
      priority: 'must-have',
      order: 2,
    },
  ],
  positions: {},
  updatedAt: '2026-12-25T00:00:00.000Z',
})

const context: CanonicalAcBuildContext = {
  projectId: 'proj_ac',
  projectName: 'LedgerLeaf',
  operationId: 'op_ac',
  spec: {
    id: 'prd_ac',
    documentRevision: 'prd_rev_1',
    meaningfulRevision: 'prd_meaningful_1',
    writeRevision: 1,
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2, blockId: 'sec_overview' },
          content: [{ type: 'text', text: 'Overview' }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Users record expenses.' }],
        },
      ],
    },
    sectionMappings: [],
  },
  canvas,
  validRequirementIds: new Set(['sec_overview']),
  validFeatureIds: new Set(['feat_add']),
}

function criterion(title: string, overrides: Record<string, unknown> = {}) {
  return {
    title,
    criterionKind: 'scenario',
    statement: null,
    givenText: 'The ledger is open.',
    whenText: 'The user records an expense.',
    thenText: 'The expense is saved.',
    additionalConditions: [],
    scenarioType: null,
    featureRef: 'feat_add',
    requirementRefs: ['sec_overview'],
    details: [],
    ...overrides,
  }
}

const generatedAt = '2026-12-25T00:00:00.000Z'

describe('provisional acceptance criteria extraction', () => {
  it('keeps only complete schema-valid criteria and stops at the first incomplete one', () => {
    const provisional = provisionalAcResultFromPartial(
      {
        criteria: [
          criterion('Record an expense'),
          criterion('List expenses'),
          { title: 'Half written', criterionKind: 'scenario', givenText: '' },
        ],
      },
      context,
      generatedAt,
    )
    if (!provisional) throw new Error('Expected provisional criteria.')
    expect(provisional.criteria.map((item) => item.displayId)).toEqual(['AC-001', 'AC-002'])
    expect(provisional.criteria.map((item) => item.title)).toEqual([
      'Record an expense',
      'List expenses',
    ])
    expect(provisional.criteria[0]?.featureId).toBe('feat_add')
    expect(provisional.criteria[0]?.moduleTitle).toBe('Transactions')
    expect(provisional.document).toBeNull()
  })

  it('buffers the criterion still being written even when its fragment already validates', () => {
    const streaming = provisionalAcResultFromPartial(
      { criteria: [criterion('Record an expense'), criterion('List', { thenText: 'The exp' })] },
      context,
      generatedAt,
    )
    expect(streaming?.criteria.map((item) => item.title)).toEqual(['Record an expense'])
    // A field after the array proves the last criterion was closed.
    const closed = provisionalAcResultFromPartial(
      { criteria: [criterion('Record an expense'), criterion('List expenses')], document: {} },
      context,
      generatedAt,
    )
    expect(closed?.criteria.map((item) => item.title)).toEqual([
      'Record an expense',
      'List expenses',
    ])
  })

  it('adds each document section once the provider has finished writing it', () => {
    const paragraph = (text: string) => ({ kind: 'paragraph', text })
    const read = (document: Record<string, unknown>) =>
      provisionalAcResultFromPartial(
        { criteria: [criterion('Record an expense')], document },
        context,
        generatedAt,
      )?.document
    expect(read({ scope: [paragraph('Covers exp')] })?.scope ?? []).toEqual([])
    expect(read({ scope: [paragraph('Covers expenses.'), paragraph('And')] })?.scope).toEqual([
      paragraph('Covers expenses.'),
    ])
    const later = read({
      scope: [paragraph('Covers expenses.')],
      glossary: paragraph('Ledger: the list of expenses.'),
      nonFunctional: [{ kind: 'unknown' }],
      definitionOfDone: [],
    })
    expect(later?.scope).toHaveLength(1)
    expect(later?.glossary).toEqual(paragraph('Ledger: the list of expenses.'))
    expect(later?.nonFunctional).toEqual([])
  })

  it('shows document sections the provider wrote before the first criterion', () => {
    const provisional = provisionalAcResultFromPartial(
      {
        document: { scope: [{ kind: 'paragraph', text: 'Covers expenses.' }] },
        criteria: [criterion('Being written')],
      },
      context,
      generatedAt,
    )
    expect(provisional?.criteria).toEqual([])
    expect(provisional?.document?.scope).toHaveLength(1)
  })

  it('keeps document sections on screen while a repair attempt catches up', async () => {
    const read = (count: number, document?: Record<string, unknown>) =>
      provisionalAcResultFromPartial(
        {
          criteria: Array.from({ length: count }, (_, index) => criterion(`Criterion ${index}`)),
          document: document ?? {},
        },
        context,
        generatedAt,
      )!
    const written: Array<[number, number]> = []
    const writer = createLatestProgressWriter<AcProvisionalDocument>(
      (value) => {
        written.push([value.criteria.length, value.document?.scope.length ?? 0])
        return Promise.resolve()
      },
      { minIntervalMs: 0, measure: provisionalAcSize },
    )
    const scope = [{ kind: 'paragraph', text: 'Covers expenses.' }]
    for (const value of [read(2), read(2, { scope, glossary: null }), read(1), read(2)]) {
      writer.push(value)
      await writer.flush()
    }
    expect(written).toEqual([
      [2, 0],
      [2, 1],
    ])
  })

  it('drops invalid reference criteria without keeping later ones', () => {
    const provisional = provisionalAcResultFromPartial(
      {
        criteria: [
          criterion('Valid first'),
          criterion('Unknown feature', { featureRef: 'invented_feature' }),
          criterion('Valid after invalid'),
        ],
      },
      context,
      generatedAt,
    )
    if (!provisional) throw new Error('Expected provisional criteria.')
    expect(provisional.criteria.map((item) => item.title)).toEqual(['Valid first'])
  })

  it('returns null when no criterion is complete or valid', () => {
    expect(provisionalAcResultFromPartial({ criteria: [] }, context, generatedAt)).toBeNull()
    expect(
      provisionalAcResultFromPartial(
        { criteria: [criterion('Unknown requirement', { requirementRefs: ['invented'] })] },
        context,
        generatedAt,
      ),
    ).toBeNull()
    expect(provisionalAcResultFromPartial(null, context, generatedAt)).toBeNull()
  })

  it('bounds the persisted preview by dropping trailing criteria', () => {
    const provisional = provisionalAcResultFromPartial(
      {
        criteria: Array.from({ length: 201 }, (_, index) =>
          criterion(`Criterion ${index}`, {
            statement: 'A rule statement that is long enough to grow the snapshot quickly. '.repeat(
              10,
            ),
            criterionKind: 'rule',
            details: [{ kind: 'paragraph', text: 'x'.repeat(2_000) }],
          }),
        ),
      },
      context,
      generatedAt,
    )
    if (!provisional) throw new Error('Expected provisional criteria.')
    const bounded = boundAcProvisional(provisional)
    if (!bounded) throw new Error('Expected bounded criteria.')
    expect(bounded.criteria.length).toBeLessThan(200)
    expect(new TextEncoder().encode(JSON.stringify(bounded)).byteLength).toBeLessThanOrEqual(
      AC_PROGRESS_LIMITS.maxSerializedBytes,
    )
    expect(bounded.criteria[0]?.displayId).toBe('AC-001')
  })
})
