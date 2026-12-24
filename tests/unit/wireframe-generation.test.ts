import { describe, expect, it } from 'vitest'
import {
  WireframeStructureModelSchema,
  buildWireframeStateFromModel,
} from '@/features/wireframe/domain/wireframe-generation'
import { ProjectFeatureCanvasStateSchema } from '@/features/feature-canvas/domain/hierarchy-schema'

const canvas = ProjectFeatureCanvasStateSchema.parse({
  projectId: 'proj_wire_ai',
  hierarchyRevision: 'hier_r1',
  discoveryRevision: 'disc_r1',
  stackRevision: 'stack_r1',
  nodes: [
    { id: 'root', kind: 'project', parentId: null, title: 'Acme', description: '', order: 0 },
    {
      id: 'mod_ops',
      kind: 'module',
      parentId: 'root',
      title: 'Operations',
      description: '',
      order: 0,
    },
    {
      id: 'feat_tickets',
      kind: 'feature',
      parentId: 'mod_ops',
      title: 'Ticket inbox',
      description: 'Review incoming tickets.',
      order: 0,
    },
  ],
  positions: {},
  hasInitialLayout: true,
  collapsedIds: [],
  scopeExclusions: [],
  updatedAt: '2026-12-24T00:00:00.000Z',
})

const model = WireframeStructureModelSchema.parse({
  applicability: 'applicable',
  screens: [
    {
      ref: 'tickets',
      name: 'Ticket inbox',
      description: 'Review and triage incoming tickets.',
      layout: 'table-list',
      featureRefs: ['feat_tickets'],
      sections: [
        {
          ref: 'queue',
          title: 'Ticket queue',
          layoutType: 'table-list',
          description: 'Tickets awaiting triage.',
          featureRefs: ['feat_tickets'],
        },
      ],
    },
  ],
})

describe('AI wireframe structure validation', () => {
  it('builds canonical pages and sections with stable linked feature ids', () => {
    const result = buildWireframeStateFromModel({
      projectId: 'proj_wire_ai',
      sourceRevision: canvas.hierarchyRevision,
      model,
      featureCanvas: canvas,
      nowIso: '2026-12-24T00:00:00.000Z',
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.state.pages).toHaveLength(1)
    expect(result.state.pages[0]).toMatchObject({
      name: 'Ticket inbox',
      layout: 'table-list',
      linkedFeatureIds: ['feat_tickets'],
    })
    expect(result.state.pages[0]?.sectionLayouts[0]).toMatchObject({
      title: 'Ticket queue',
      layoutType: 'table-list',
      linkedFeatureIds: ['feat_tickets'],
    })
    expect(result.state.revision).toMatch(/.+/)
    expect(result.state.sourceRevision).toBe('hier_r1')
  })

  it('rejects screens that reference unknown features', () => {
    const result = buildWireframeStateFromModel({
      projectId: 'proj_wire_ai',
      sourceRevision: canvas.hierarchyRevision,
      model: {
        ...model,
        screens: [{ ...model.screens[0]!, featureRefs: ['feat_missing'] }],
      },
      featureCanvas: canvas,
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(' ')).toContain('feat_missing')
  })

  it('rejects a not-applicable model that still contains screens', () => {
    const result = buildWireframeStateFromModel({
      projectId: 'proj_wire_ai',
      sourceRevision: canvas.hierarchyRevision,
      model: {
        applicability: 'not-applicable',
        notApplicableReason: 'API only',
        screens: model.screens,
      },
      featureCanvas: canvas,
    })
    expect(result.ok).toBe(false)
  })
})
