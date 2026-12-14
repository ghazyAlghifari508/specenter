import { beforeEach, describe, expect, it } from 'vitest'
import {
  commandAddExclusion,
  commandAddNode,
  commandCommitPositions,
  commandDeleteBranches,
  commandExcludeBranch,
  commandIncludeManualExclusion,
  commandRemoveExclusion,
  commandReorderNode,
  commandRestoreExclusion,
  commandUpdateExclusion,
} from '@/features/feature-canvas/domain/hierarchy-commands'
import {
  ProjectFeatureCanvasStateSchema,
  computeHierarchyRevision,
  type ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  buildInitialCanvasStateFromHandoff,
  searchScopeExclusions,
} from '@/features/feature-canvas/domain/hierarchy-selectors'
import { useFeatureCanvasStore } from '@/features/feature-canvas/store/feature-canvas-store'
import { buildAdaptivePrd } from '@/features/prd/domain/generation/build-prd'
import type { ProjectRecord } from '@/schemas/project'

function createSampleProject(): ProjectRecord {
  const name = 'CourseForge LMS'
  return {
    id: 'proj_lms',
    ownerId: 'user_demo',
    name,
    description: 'Cohort learning platform with assignments and live workshops.',
    lifecycle: 'active',
    planningStage: 'features',
    isDraft: true,
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    archivedAt: null,
    mainPreview: {
      kind: 'features',
      documentLabel: 'Feature Seed',
      overviewHeading: 'Prepared modules',
      featureItems: ['Course Delivery', 'Assessments'],
    },
    acceptancePreview: null,
    taskGraphPreview: null,
    featureGenerationHandoff: {
      operationId: 'op_lms_1',
      projectId: 'proj_lms',
      projectName: name,
      discoveryRevision: 'disc_1',
      stackRevision: 'stack_1',
      status: 'ready',
      confirmedDiscovery: {
        projectId: 'proj_lms',
        projectName: name,
        ideaText: 'Cohort learning platform with assignments and live workshops.',
        categoryKey: 'learning',
        analysisSummary: 'Cohort LMS core workflows.',
        items: [],
        confirmedAt: '2026-03-01T10:00:00.000Z',
      },
      categories: [],
      selections: [],
      customTechnologies: {},
      seedNodes: [
        { id: 'root_proj_lms', kind: 'project', parentId: null, title: name },
        { id: 'mod_courses', kind: 'module', parentId: 'root_proj_lms', title: 'Course Delivery' },
        { id: 'feat_lessons', kind: 'feature', parentId: 'mod_courses', title: 'Lesson player' },
        {
          id: 'sub_captions',
          kind: 'subfeature',
          parentId: 'feat_lessons',
          title: 'Closed captions',
        },
        { id: 'mod_grading', kind: 'module', parentId: 'root_proj_lms', title: 'Assessments' },
        { id: 'feat_quiz', kind: 'feature', parentId: 'mod_grading', title: 'Auto-graded quizzes' },
      ],
      generatedAt: '2026-03-01T10:05:00.000Z',
    },
  }
}

function createState(): ProjectFeatureCanvasState {
  const state = buildInitialCanvasStateFromHandoff(createSampleProject())
  if (!state) throw new Error('seed state missing')
  return {
    ...state,
    positions: Object.fromEntries(state.nodes.map((node) => [node.id, { x: 10, y: 20 }])),
  }
}

describe('R39.3 Scope boundaries schema + revision', () => {
  it('defaults scopeExclusions to [] for legacy states without the field', () => {
    const legacy = { ...createState() } as Record<string, unknown>
    delete legacy.scopeExclusions
    const parsed = ProjectFeatureCanvasStateSchema.parse(legacy)
    expect(parsed.scopeExclusions).toEqual([])
  })

  it('keeps the legacy hierarchy hash byte-identical when exclusions are empty', () => {
    const state = createState()
    expect(computeHierarchyRevision(state.nodes, [])).toBe(computeHierarchyRevision(state.nodes))

    // Manual FNV-1a over the legacy canonical payload.
    const canonical = [...state.nodes]
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
      .map((node) => ({
        id: node.id,
        kind: node.kind,
        parentId: node.parentId,
        title: node.title,
        description: node.description,
        priority: node.priority,
        order: node.order,
      }))
    const payload = JSON.stringify(canonical)
    let hash = 2166136261
    for (let i = 0; i < payload.length; i += 1) {
      hash ^= payload.charCodeAt(i)
      hash = Math.imul(hash, 16777619)
    }
    expect(computeHierarchyRevision(state.nodes, [])).toBe(`hier_${(hash >>> 0).toString(36)}`)
  })

  it('changes the revision when exclusions exist and leaves it alone on position commits', () => {
    const state = createState()
    const excluded = commandExcludeBranch(state, 'feat_lessons', 'Later')
    expect(excluded.ok).toBe(true)
    expect(excluded.nextState?.hierarchyRevision).not.toBe(state.hierarchyRevision)

    const moved = commandCommitPositions(excluded.nextState!, { mod_courses: { x: 99, y: 99 } })
    expect(moved.hierarchyRevision).toBe(excluded.nextState!.hierarchyRevision)
  })
})

describe('R39.3 exclude / restore commands', () => {
  it('excludes a feature branch atomically from active nodes, positions, and collapsed ids', () => {
    const state = createState()
    const result = commandExcludeBranch(state, 'feat_lessons', 'Deferred to phase two')
    expect(result.ok).toBe(true)
    const next = result.nextState!
    expect(next.nodes.map((n) => n.id)).not.toContain('feat_lessons')
    expect(next.nodes.map((n) => n.id)).not.toContain('sub_captions')
    expect(next.positions.feat_lessons).toBeUndefined()
    expect(next.positions.sub_captions).toBeUndefined()
    expect(next.scopeExclusions).toHaveLength(1)
    expect(next.scopeExclusions[0]?.title).toBe('Lesson player')
    expect(next.scopeExclusions[0]?.reason).toBe('Deferred to phase two')
    expect(next.scopeExclusions[0]?.branchNodes.map((n) => n.id).sort()).toEqual([
      'feat_lessons',
      'sub_captions',
    ])
  })

  it('excludes a single subfeature without touching its parent feature', () => {
    const state = createState()
    const result = commandExcludeBranch(state, 'sub_captions')
    expect(result.ok).toBe(true)
    expect(result.nextState?.nodes.map((n) => n.id)).toContain('feat_lessons')
    expect(result.nextState?.nodes.map((n) => n.id)).not.toContain('sub_captions')
    expect(result.nextState?.scopeExclusions[0]?.branchNodes.map((n) => n.id)).toEqual([
      'sub_captions',
    ])
  })

  it('rejects excluding modules and the project root', () => {
    const state = createState()
    expect(commandExcludeBranch(state, 'mod_courses').ok).toBe(false)
    expect(commandExcludeBranch(state, 'root_proj_lms').ok).toBe(false)
  })

  it('restores a branch with original ids and parent when the parent still exists', () => {
    const state = createState()
    const excluded = commandExcludeBranch(state, 'feat_lessons', 'Later').nextState!
    const result = commandRestoreExclusion(excluded, excluded.scopeExclusions[0]!.id)
    expect(result.ok).toBe(true)
    const next = result.nextState!
    expect(next.scopeExclusions).toEqual([])
    const feature = next.nodes.find((n) => n.id === 'feat_lessons')
    const subfeature = next.nodes.find((n) => n.id === 'sub_captions')
    expect(feature?.parentId).toBe('mod_courses')
    expect(subfeature?.parentId).toBe('feat_lessons')
    expect(next.positions.feat_lessons).toEqual({ x: 10, y: 20 })
  })

  it('requires a destination when the original parent is gone, then restores under it', () => {
    const state = createState()
    const excluded = commandExcludeBranch(state, 'feat_lessons', 'Later').nextState!
    const exclusionId = excluded.scopeExclusions[0]!.id
    const withoutModule = commandDeleteBranches(excluded, ['mod_courses'])
    expect(withoutModule.ok).toBe(true)
    const orphaned = withoutModule.nextState!

    expect(commandRestoreExclusion(orphaned, exclusionId).ok).toBe(false)

    const restored = commandRestoreExclusion(orphaned, exclusionId, {
      destinationParentId: 'mod_grading',
    })
    expect(restored.ok).toBe(true)
    expect(restored.nextState?.nodes.find((n) => n.id === 'feat_lessons')?.parentId).toBe(
      'mod_grading',
    )
  })
})

describe('R39.3 manual exclusions', () => {
  it('adds, rejects duplicates/empty titles, updates, and removes exclusion records', () => {
    const state = createState()
    const added = commandAddExclusion(state, { title: 'Live chat', reason: 'Phase two' })
    expect(added.ok).toBe(true)
    const withExclusion = added.nextState!
    expect(withExclusion.scopeExclusions[0]?.branchNodes).toEqual([])

    expect(commandAddExclusion(withExclusion, { title: 'live chat' }).ok).toBe(false)
    expect(commandAddExclusion(withExclusion, { title: '  ' }).ok).toBe(false)

    const exclusionId = withExclusion.scopeExclusions[0]!.id
    const updated = commandUpdateExclusion(withExclusion, {
      exclusionId,
      title: 'Live chat support',
      reason: 'Phase three',
    })
    expect(updated.ok).toBe(true)
    expect(updated.nextState?.scopeExclusions[0]?.title).toBe('Live chat support')
    expect(updated.nextState?.hierarchyRevision).not.toBe(withExclusion.hierarchyRevision)

    const removed = commandRemoveExclusion(updated.nextState!, exclusionId)
    expect(removed.ok).toBe(true)
    expect(removed.nextState?.scopeExclusions).toEqual([])
  })

  it('includes a manual exclusion as a new node and removes the record atomically', () => {
    const state = createState()
    const withExclusion = commandAddExclusion(state, { title: 'Live chat' }).nextState!
    const exclusionId = withExclusion.scopeExclusions[0]!.id

    const asFeature = commandIncludeManualExclusion(withExclusion, exclusionId, {
      parentId: 'mod_courses',
      title: 'Live chat',
      description: '',
      priority: 'should-have',
    })
    expect(asFeature.ok).toBe(true)
    expect(asFeature.nextState?.scopeExclusions).toEqual([])
    const created = asFeature.nextState?.nodes.find((n) => n.id === asFeature.createdNodeId)
    expect(created?.kind).toBe('feature')
    expect(created?.parentId).toBe('mod_courses')
    expect(created?.priority).toBe('should-have')

    const asSubfeature = commandIncludeManualExclusion(withExclusion, exclusionId, {
      parentId: 'feat_lessons',
      title: 'Live chat',
      description: '',
      priority: null,
    })
    expect(asSubfeature.ok).toBe(true)
    expect(
      asSubfeature.nextState?.nodes.find((n) => n.id === asSubfeature.createdNodeId)?.kind,
    ).toBe('subfeature')
  })
})

describe('R39.3 reorder + history + search', () => {
  it('swaps adjacent siblings and normalizes group order', () => {
    const state = createState()
    const withExtra = commandAddNode(state, {
      kind: 'feature',
      parentId: 'mod_courses',
      title: 'Workshop scheduler',
    }).nextState!
    const schedulerId = withExtra.nodes.find((n) => n.title === 'Workshop scheduler')!.id
    const moved = commandReorderNode(withExtra, schedulerId, 'up')
    const siblings = moved
      .nextState!.nodes.filter((n) => n.parentId === 'mod_courses')
      .sort((a, b) => a.order - b.order)
    expect(siblings.map((n) => n.title)).toEqual(['Workshop scheduler', 'Lesson player'])
    expect(siblings.map((n) => n.order)).toEqual([0, 1])
  })

  it('undo/redo restore exclusions through canvas history', () => {
    const store = useFeatureCanvasStore.getState()
    store.resetCanvasStore()
    const state = createState()
    const excluded = commandExcludeBranch(state, 'feat_quiz', 'Later').nextState!
    useFeatureCanvasStore.getState().applyCanvasState(state)
    useFeatureCanvasStore.getState().applyCanvasState(excluded)

    expect(useFeatureCanvasStore.getState().canvasState?.scopeExclusions).toHaveLength(1)
    expect(useFeatureCanvasStore.getState().undo()).toBe(true)
    const afterUndo = useFeatureCanvasStore.getState().canvasState!
    expect(afterUndo.scopeExclusions).toEqual([])
    expect(afterUndo.nodes.some((n) => n.id === 'feat_quiz')).toBe(true)

    expect(useFeatureCanvasStore.getState().redo()).toBe(true)
    const afterRedo = useFeatureCanvasStore.getState().canvasState!
    expect(afterRedo.scopeExclusions).toHaveLength(1)
    expect(afterRedo.nodes.some((n) => n.id === 'feat_quiz')).toBe(false)
  })

  it('searches exclusions by case-insensitive title substring', () => {
    const state = createState()
    const withExclusions = commandAddExclusion(state, { title: 'Crypto payouts' }).nextState!
    expect(searchScopeExclusions(withExclusions.scopeExclusions, 'crypto')).toHaveLength(1)
    expect(searchScopeExclusions(withExclusions.scopeExclusions, 'live')).toEqual([])
    expect(searchScopeExclusions(withExclusions.scopeExclusions, '  ')).toEqual([])
  })

  it('seeds an empty exclusion list from a generation handoff', () => {
    expect(createState().scopeExclusions).toEqual([])
  })
})

describe('R39.3 Spec generation consumes exclusions', () => {
  it('puts excluded capabilities in the Out of scope subsection and out of traceability', () => {
    const project = createSampleProject()
    const state = createState()
    const excluded = commandExcludeBranch(state, 'feat_lessons', 'Deferred to phase two').nextState!

    const { handoff } = buildAdaptivePrd({
      project,
      canvasState: excluded,
      operationId: 'op_scope_1',
    })

    const overview = handoff.sections.find((s) => s.content.includes('**Out of scope**'))
    expect(overview?.content).toContain('Lesson player')
    expect(overview?.content).toContain('Deferred to phase two')
    expect(handoff.featureTraceability.map((t) => t.featureId)).not.toContain('feat_lessons')
    expect(handoff.scopeExclusions?.[0]?.title).toBe('Lesson player')
  })

  it('omits the Out of scope subsection when there are no exclusions', () => {
    const { handoff } = buildAdaptivePrd({
      project: createSampleProject(),
      canvasState: createState(),
      operationId: 'op_scope_2',
    })
    expect(handoff.sections.some((s) => s.content.includes('**Out of scope**'))).toBe(false)
    expect(handoff.scopeExclusions).toEqual([])
  })
})

beforeEach(() => {
  useFeatureCanvasStore.getState().resetCanvasStore()
})
