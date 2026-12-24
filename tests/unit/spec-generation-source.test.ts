import { describe, expect, it, vi } from 'vitest'
import {
  computeHandoffFingerprint,
  specSourceDriftFields,
  specStaleError,
  throttleProvisionalProgress,
} from '@/server/ai/spec-generation'
import {
  boundProvisionalSpec,
  buildProvisionalSpecDocument,
  provisionalSpecFromPartial,
  SPEC_PROGRESS_LIMITS,
  type SpecProvisionalDocument,
} from '@/features/prd/domain/generation/provisional-document'
import { FeatureGenerationHandoffSchema } from '@/schemas/tech-stack'

const handoff = FeatureGenerationHandoffSchema.parse({
  operationId: 'op_handoff_1',
  projectId: 'proj_handoff',
  projectName: 'PocketWise',
  discoveryRevision: 'disc_r1',
  stackRevision: 'stack_r1',
  status: 'ready',
  confirmedDiscovery: {
    projectId: 'proj_handoff',
    projectName: 'PocketWise',
    ideaText: 'Personal finance tracker',
    categoryKey: 'finance-fintrack',
    analysisSummary: 'Track spending and budgets.',
    items: [],
    confirmedAt: '2026-12-24T00:00:00.000Z',
  },
  categories: [],
  selections: [],
  customTechnologies: {},
  seedNodes: [
    { id: 'root', parentId: null, kind: 'project', title: 'PocketWise' },
    { id: 'mod_budget', parentId: 'root', kind: 'module', title: 'Budgets' },
    { id: 'feat_budget', parentId: 'mod_budget', kind: 'feature', title: 'Monthly budget' },
  ],
  generatedAt: '2026-12-24T00:00:00.000Z',
})

const sourceRevision = {
  projectId: 'proj_handoff',
  expectedProjectRevision: 7,
  expectedDiscoveryRevision: 'disc_r1',
  expectedStackRevision: 'stack_r1',
  expectedHierarchyRevision: 'hier_r1',
  expectedCanvasWriteRevision: 4,
  expectedWireframeRevision: null,
  expectedWireframeDecision: 'skipped',
  expectedHandoffFingerprint: 'fp_1',
} as const

const sourceExpectation = {
  projectId: 'proj_handoff',
  expectedDiscoveryRevision: 'disc_r1',
  expectedStackRevision: 'stack_r1',
  expectedHierarchyRevision: 'hier_r1',
  expectedWireframeRevision: null,
  expectedWireframeDecision: 'skipped',
  expectedHandoffFingerprint: 'fp_1',
} as const

describe('Spec source drift diagnostics', () => {
  it('ignores benign project and canvas write counters', () => {
    expect(
      specSourceDriftFields({
        expected: sourceExpectation,
        sourceRevision: {
          ...sourceRevision,
          expectedProjectRevision: 99,
          expectedCanvasWriteRevision: 42,
        },
        documentWriteRevision: null,
      }),
    ).toEqual([])
  })

  it('names every meaningful drifted field', () => {
    const fields = specSourceDriftFields({
      expected: {
        ...sourceExpectation,
        expectedWireframeRevision: null,
        expectedPrdWriteRevision: 2,
      },
      sourceRevision: {
        ...sourceRevision,
        expectedHierarchyRevision: 'hier_r2',
        expectedWireframeRevision: 'wf_r1',
        expectedWireframeDecision: 'included',
      },
      documentWriteRevision: 3,
    })
    expect(fields).toContain('hierarchyRevision')
    expect(fields).toContain('wireframeRevision')
    expect(fields).toContain('wireframeDecision')
    expect(fields).toContain('prdWriteRevision')
    expect(fields).not.toContain('discoveryRevision')
  })

  it('attaches a bounded safe detail to stale errors', () => {
    const error = specStaleError('Spec generation sources changed.', ['wireframeRevision'])
    expect(error.reason).toBe('stale')
    expect(error.detail).toBe('wireframeRevision')
    expect(error.message).not.toContain('wireframeRevision')
  })
})

const completeSection: SpecProvisionalDocument['sections'][number] = {
  heading: 'Product overview',
  level: 2,
  featureRefs: [],
  blocks: [{ kind: 'paragraph', text: 'Students track spending and budgets.' }],
}

describe('Provisional Spec preview', () => {
  it('keeps only structurally complete sections from a partial provider object', () => {
    const provisional = provisionalSpecFromPartial({
      title: 'StudentWallet',
      summary: 'A student finance app.',
      sections: [
        completeSection,
        { heading: 'Requirements', level: 2, blocks: [{ kind: 'paragraph' }] },
      ],
    })
    expect(provisional?.summary).toBe('A student finance app.')
    expect(provisional?.sections).toHaveLength(1)
    expect(provisional?.sections[0]?.heading).toBe('Product overview')
  })

  it('builds editor-compatible content with stable heading ids and a TOC', () => {
    const provisional = provisionalSpecFromPartial({
      title: 'StudentWallet',
      summary: 'A student finance app.',
      sections: [
        completeSection,
        {
          heading: 'Functional requirements',
          level: 2,
          featureRefs: [],
          blocks: [{ kind: 'list', ordered: false, items: ['Record expenses'] }],
        },
      ],
    })
    if (!provisional) throw new Error('Expected a provisional document.')
    const first = buildProvisionalSpecDocument(provisional)
    const second = buildProvisionalSpecDocument(provisional)
    expect(first?.headings.map((heading) => heading.text)).toEqual([
      'Product overview',
      'Functional requirements',
    ])
    expect(first?.headings.map((heading) => heading.sectionId)).toEqual(
      second?.headings.map((heading) => heading.sectionId),
    )
    expect(first?.headings[0]?.sectionId.startsWith('sec_')).toBe(true)
  })

  it('drops trailing sections to keep the persisted preview bounded', () => {
    const sections: SpecProvisionalDocument['sections'] = Array.from(
      { length: 12 },
      (_, index) => ({
        heading: `Section ${index}`,
        level: 2,
        featureRefs: [],
        blocks: [{ kind: 'paragraph', text: 'x'.repeat(7_000) }],
      }),
    )
    const bounded = boundProvisionalSpec({
      summary: 'Bounded preview',
      sections,
      updatedAt: '2026-12-25T00:00:00.000Z',
    })
    if (!bounded) throw new Error('Expected a bounded provisional document.')
    expect(bounded.sections.length).toBeLessThan(12)
    expect(new TextEncoder().encode(JSON.stringify(bounded)).byteLength).toBeLessThanOrEqual(
      SPEC_PROGRESS_LIMITS.maxSerializedBytes,
    )
  })

  it('writes the first snapshot immediately and coalesces later ones', async () => {
    vi.useFakeTimers()
    try {
      const writes: string[] = []
      const write = throttleProvisionalProgress(async (provisional) => {
        writes.push(provisional.updatedAt)
      }, 50)
      const base: SpecProvisionalDocument = {
        sections: [completeSection],
        updatedAt: '2026-12-25T00:00:00.000Z',
      }
      vi.setSystemTime(new Date('2026-12-25T00:00:00.000Z'))
      await write(base)
      vi.setSystemTime(new Date('2026-12-25T00:00:00.010Z'))
      await write({ ...base, updatedAt: '2026-12-25T00:00:00.010Z' })
      expect(writes).toHaveLength(1)
      vi.setSystemTime(new Date('2026-12-25T00:00:00.100Z'))
      await write({ ...base, updatedAt: '2026-12-25T00:00:00.100Z' })
      expect(writes).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('Spec generation source fingerprint', () => {
  it('ignores project rename metadata', () => {
    expect(computeHandoffFingerprint({ ...handoff, projectName: 'Renamed App' })).toBe(
      computeHandoffFingerprint(handoff),
    )
  })

  it('changes when confirmed discovery requirements change', () => {
    expect(
      computeHandoffFingerprint({
        ...handoff,
        discoveryRevision: 'disc_r2',
      }),
    ).not.toBe(computeHandoffFingerprint(handoff))
  })
})
