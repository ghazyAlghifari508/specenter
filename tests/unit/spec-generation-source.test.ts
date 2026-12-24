import { describe, expect, it } from 'vitest'
import { computeHandoffFingerprint } from '@/server/ai/spec-generation'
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
