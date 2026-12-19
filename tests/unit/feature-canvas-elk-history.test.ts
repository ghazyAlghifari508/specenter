import { describe, expect, it } from 'vitest'
import { commandAddNode } from '@/features/feature-canvas/domain/hierarchy-commands'
import {
  type FeatureHierarchyNode,
  NODE_DIMENSIONS_BY_KIND,
  computeHierarchyRevision,
  measureCapabilityNodeDimensions,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { buildInitialCanvasStateFromHandoff } from '@/features/feature-canvas/domain/hierarchy-selectors'
import { runAutoLayoutInWorker } from '@/features/feature-canvas/layout/layout-worker'
import { useFeatureCanvasStore } from '@/features/feature-canvas/store/feature-canvas-store'
import type { ProjectRecord } from '@/schemas/project'

function createLargeProject(): { nodes: FeatureHierarchyNode[] } {
  const nodes: FeatureHierarchyNode[] = [
    {
      id: 'root_large',
      kind: 'project',
      parentId: null,
      title: 'Enterprise Suite',
      description: 'Large 8-module architecture test',
      priority: null,
      order: 0,
    },
  ]

  let featCount = 0
  for (let m = 0; m < 8; m += 1) {
    const modId = `mod_${m}`
    nodes.push({
      id: modId,
      kind: 'module',
      parentId: 'root_large',
      title: `Module ${m + 1}`,
      description: '',
      priority: null,
      order: m,
    })

    const countInMod = m < 6 ? 5 : 4 // 6*5 + 2*4 = 38 features total!
    for (let f = 0; f < countInMod; f += 1) {
      const featId = `feat_${featCount}`
      featCount += 1
      nodes.push({
        id: featId,
        kind: 'feature',
        parentId: modId,
        title: `Feature ${featCount}`,
        description: '',
        priority: 'must-have',
        order: f,
      })

      if (f === 0) {
        nodes.push({
          id: `sub_${featId}_1`,
          kind: 'subfeature',
          parentId: featId,
          title: `Subfeature ${featCount}.1`,
          description: '',
          priority: null,
          order: 0,
        })
      }
    }
  }

  return { nodes }
}

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

describe('F13 ELK Layout & Undo/Redo Store', () => {
  it('computes collision-free ELK layout on a large 8-module 38-feature hierarchy', async () => {
    const { nodes } = createLargeProject()
    const revision = computeHierarchyRevision(nodes)
    const result = await runAutoLayoutInWorker({
      operationId: 1,
      hierarchyRevision: revision,
      nodes,
    })

    // Every graph node gets a position; embedded behaviors are not separate
    // graph nodes and no subfeatures container positions exist.
    const graphNodes = nodes.filter((node) => node.kind !== 'subfeature')
    for (const node of graphNodes) {
      expect(result.positions[node.id]).toBeDefined()
    }
    for (const node of nodes.filter((candidate) => candidate.kind === 'subfeature')) {
      expect(result.positions[node.id]).toBeUndefined()
    }
    expect(result.positions['subfeatures:feat_0']).toBeUndefined()

    // Verify no pair of graph nodes overlaps across the entire large graph,
    // using each capability's measured height for its embedded behaviors.
    const behaviorCountByFeature = new Map<string, number>()
    for (const node of nodes) {
      if (node.kind === 'subfeature' && node.parentId) {
        behaviorCountByFeature.set(
          node.parentId,
          (behaviorCountByFeature.get(node.parentId) ?? 0) + 1,
        )
      }
    }
    const dimensionOf = (node: FeatureHierarchyNode) =>
      node.kind === 'feature'
        ? measureCapabilityNodeDimensions(behaviorCountByFeature.get(node.id) ?? 0)
        : NODE_DIMENSIONS_BY_KIND[node.kind]
    for (let i = 0; i < graphNodes.length; i += 1) {
      const nA = graphNodes[i]!
      const pA = result.positions[nA.id]!
      const dA = dimensionOf(nA)
      for (let j = i + 1; j < graphNodes.length; j += 1) {
        const nB = graphNodes[j]!
        const pB = result.positions[nB.id]!
        const dB = dimensionOf(nB)
        const overlap = boxesOverlap(
          { x: pA.x, y: pA.y, width: dA.width, height: dA.height },
          { x: pB.x, y: pB.y, width: dB.width, height: dB.height },
        )
        expect(overlap).toBe(false)
      }
    }
  })

  it('tracks undo/redo transactions, ignores selection/collapse noise, and guards stale layout responses', () => {
    const store = useFeatureCanvasStore
    store.getState().resetCanvasStore()

    const project: ProjectRecord = {
      id: 'proj_undo',
      ownerId: 'user_demo',
      name: 'PulseCRM',
      description: 'CRM workspace',
      lifecycle: 'active',
      planningStage: 'features',
      isDraft: true,
      createdAt: '2026-03-01T00:00:00.000Z',
      updatedAt: '2026-03-01T00:00:00.000Z',
      archivedAt: null,
      mainPreview: { kind: 'features', documentLabel: 'Feature Seed' },
      acceptancePreview: null,
      taskGraphPreview: null,
      featureGenerationHandoff: {
        operationId: 'op_crm_1',
        projectId: 'proj_undo',
        projectName: 'PulseCRM',
        discoveryRevision: 'd1',
        stackRevision: 's1',
        status: 'ready',
        confirmedDiscovery: {
          projectId: 'proj_undo',
          projectName: 'PulseCRM',
          ideaText: 'CRM workspace',
          categoryKey: 'project-management',
          analysisSummary: 'CRM workflow summary',
          items: [],
          confirmedAt: '2026-03-01T00:00:00.000Z',
        },
        categories: [],
        selections: [],
        customTechnologies: {},
        seedNodes: [
          { id: 'root_proj_undo', kind: 'project', parentId: null, title: 'PulseCRM' },
          { id: 'mod_a', kind: 'module', parentId: 'root_proj_undo', title: 'Contacts' },
          { id: 'feat_1', kind: 'feature', parentId: 'mod_a', title: 'CSV Import' },
        ],
        generatedAt: '2026-03-01T00:00:00.000Z',
      },
    }

    const seeded = buildInitialCanvasStateFromHandoff(project)!
    store.getState().initializeProjectCanvas('proj_undo', seeded)

    // Selection & collapse & viewport changes must NOT push undo history
    store.getState().setSelection(['mod_a'], { openInspector: true })
    store.getState().toggleCollapseNode('mod_a')
    store.getState().setViewport({ x: 50, y: 20, zoom: 1.25 })
    expect(store.getState().history.past).toHaveLength(0)

    // Applying a generated node creates a history frame.
    const added = commandAddNode(store.getState().canvasState!, {
      kind: 'feature',
      parentId: 'mod_a',
      title: 'Pipeline view',
    })
    store.getState().applyCanvasState(added.nextState!)
    expect(store.getState().history.past).toHaveLength(1)
    expect(store.getState().canvasState!.nodes.some((n) => n.title === 'Pipeline view')).toBe(true)

    // Automatic layout creates a history frame without manual positioning.
    const layoutOperationId = store.getState().beginAutoLayout()
    const layoutApplied = store
      .getState()
      .applyAutoLayoutResult(layoutOperationId, store.getState().canvasState!.hierarchyRevision, {
        mod_a: { x: 420, y: 180 },
      })
    expect(layoutApplied).toBe(true)
    expect(store.getState().history.past).toHaveLength(2)

    // History can restore generated changes and system layout.
    expect(store.getState().undo()).toBe(true)
    expect(store.getState().canvasState!.positions.mod_a).not.toEqual({ x: 420, y: 180 })
    expect(store.getState().undo()).toBe(true)
    expect(store.getState().canvasState!.nodes.some((n) => n.title === 'Pipeline view')).toBe(false)

    // Redo brings add back cleanly
    expect(store.getState().redo()).toBe(true)
    expect(store.getState().canvasState!.nodes.some((n) => n.title === 'Pipeline view')).toBe(true)

    // Stale Auto Layout worker response is safely discarded if operationId or revision mismatch
    const opId = store.getState().beginAutoLayout()
    const staleRev = 'stale_revision_hash'
    const appliedStale = store.getState().applyAutoLayoutResult(opId, staleRev, {
      mod_a: { x: 999, y: 999 },
    })
    expect(appliedStale).toBe(false)

    const appliedWrongOp = store
      .getState()
      .applyAutoLayoutResult(opId - 1, store.getState().canvasState!.hierarchyRevision, {
        mod_a: { x: 999, y: 999 },
      })
    expect(appliedWrongOp).toBe(false)
  })
})
