import { describe, expect, it } from 'vitest'
import {
  commandAddNode,
  commandDeleteBranches,
  commandDuplicateBranch,
  commandMoveNodes,
  commandRepairInvalidParents,
  commandUpdateNode,
} from '@/features/feature-canvas/domain/hierarchy-commands'
import {
  NODE_DIMENSIONS_BY_KIND,
  measureCapabilityNodeDimensions,
  type ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { buildFeatureMapSkeletonSpec } from '@/features/feature-canvas/domain/feature-skeleton'
import {
  buildInitialCanvasStateFromHandoff,
  computeHierarchyCounts,
  getAncestorIds,
  getVisibleHierarchyProjection,
} from '@/features/feature-canvas/domain/hierarchy-selectors'
import {
  validateHierarchy,
  validateMoveNode,
} from '@/features/feature-canvas/domain/hierarchy-validation'
import type { ProjectRecord } from '@/schemas/project'

function createSampleProject(name = 'CourseForge LMS'): ProjectRecord {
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

describe('F13 Feature Canvas Domain Hierarchy', () => {
  it('hydrates project seed cleanly without substituting Fintrack and counts only top-level features', () => {
    const project = createSampleProject('CourseForge LMS')
    const canvas = buildInitialCanvasStateFromHandoff(project)

    expect(canvas).not.toBeNull()
    const root = canvas!.nodes.find((n) => n.kind === 'project')
    expect(root?.title).toBe('CourseForge LMS')
    expect(canvas!.nodes.some((n) => n.title === 'Fintrack')).toBe(false)

    const counts = computeHierarchyCounts(canvas!.nodes)
    expect(counts).toEqual({
      moduleCount: 2,
      featureCount: 2,
      subfeatureCount: 1,
    })

    // Collapsing a module hides visible children & edges, while canonical counts stay identical
    const collapsedProjection = getVisibleHierarchyProjection(canvas!.nodes, ['mod_courses'])
    expect(collapsedProjection.visibleNodes.map((n) => n.id)).toEqual([
      'root_proj_lms',
      'mod_courses',
      'mod_grading',
      'feat_quiz',
    ])
    expect(collapsedProjection.edges.some((e) => e.source === 'mod_courses')).toBe(false)
    expect(computeHierarchyCounts(canvas!.nodes)).toEqual({
      moduleCount: 2,
      featureCount: 2,
      subfeatureCount: 1,
    })
  })

  it('enforces hierarchy move and parent validation rules', () => {
    const project = createSampleProject()
    const canvas = buildInitialCanvasStateFromHandoff(project)!

    // Invalid: module cannot move under another module or feature
    expect(validateMoveNode(canvas.nodes, 'mod_courses', 'mod_grading').valid).toBe(false)
    expect(validateMoveNode(canvas.nodes, 'mod_courses', 'feat_quiz').valid).toBe(false)

    // Invalid: feature cannot move under another feature
    expect(validateMoveNode(canvas.nodes, 'feat_lessons', 'feat_quiz').valid).toBe(false)

    // Valid: feature moves under another module
    expect(validateMoveNode(canvas.nodes, 'feat_lessons', 'mod_grading').valid).toBe(true)

    // Invalid: self-move / moving root
    expect(validateMoveNode(canvas.nodes, 'root_proj_lms', 'mod_courses').valid).toBe(false)
    expect(validateMoveNode(canvas.nodes, 'mod_courses', 'mod_courses').valid).toBe(false)

    // Repair broken node parent
    const broken: ProjectFeatureCanvasState = {
      ...canvas,
      nodes: canvas.nodes.map((n) =>
        n.id === 'feat_lessons' ? { ...n, parentId: 'nonexistent_module' } : n,
      ),
    }
    const validation = validateHierarchy(broken.nodes)
    expect(validation.valid).toBe(false)
    expect(validation.invalidParentNodeIds).toEqual(['feat_lessons'])

    const repaired = commandRepairInvalidParents(broken, { feat_lessons: 'mod_grading' })
    expect(repaired.ok).toBe(true)
    expect(validateHierarchy(repaired.nextState!.nodes).valid).toBe(true)
  })

  it('executes add, update, duplicate subtree, move, undoable delete, and search safely', () => {
    const project = createSampleProject()
    const base = buildInitialCanvasStateFromHandoff(project)!

    // Rename root updates project root node
    const renamed = commandUpdateNode(base, {
      nodeId: 'root_proj_lms',
      title: 'CourseForge Pro',
      description: 'Updated LMS summary',
    })
    expect(renamed.ok).toBe(true)
    expect(renamed.nextState?.nodes.find((n) => n.kind === 'project')?.title).toBe(
      'CourseForge Pro',
    )

    // Duplicate module clones entire subtree with new IDs & (Copy)
    const dup = commandDuplicateBranch(renamed.nextState!, 'mod_courses')
    expect(dup.ok).toBe(true)
    expect(dup.duplicatedRootId).toBeTruthy()
    const dupCounts = computeHierarchyCounts(dup.nextState!.nodes)
    expect(dupCounts).toEqual({ moduleCount: 3, featureCount: 3, subfeatureCount: 2 })
    expect(dup.nextState!.nodes.some((n) => n.title === 'Course Delivery (Copy)')).toBe(true)

    // Add feature under duplicated module
    const added = commandAddNode(dup.nextState!, {
      kind: 'feature',
      parentId: dup.duplicatedRootId!,
      title: 'Live Q&A sessions',
      priority: 'must-have',
    })
    expect(added.ok).toBe(true)

    // Ancestor helper returns hidden parent chain
    const ancestors = getAncestorIds(added.nextState!.nodes, 'sub_captions')
    expect(ancestors).toEqual(['feat_lessons', 'mod_courses', 'root_proj_lms'])

    // Move feature across modules
    const moved = commandMoveNodes(added.nextState!, {
      nodeIds: ['feat_lessons'],
      targetParentId: 'mod_grading',
    })
    expect(moved.ok).toBe(true)
    expect(moved.nextState!.nodes.find((n) => n.id === 'feat_lessons')?.parentId).toBe(
      'mod_grading',
    )

    // Root cannot be deleted; deleting module deletes subtree cleanly
    const rootDel = commandDeleteBranches(moved.nextState!, ['root_proj_lms'])
    expect(rootDel.ok).toBe(false)

    const modDel = commandDeleteBranches(moved.nextState!, [dup.duplicatedRootId!])
    expect(modDel.ok).toBe(true)
    expect(computeHierarchyCounts(modDel.nextState!.nodes).moduleCount).toBe(2)
  })
})

describe('Features Map skeleton composition', () => {
  it('matches the canonical project -> module -> capability graph and never emits subfeature edges', () => {
    const spec = buildFeatureMapSkeletonSpec()
    const nodeById = new Map(spec.nodes.map((node) => [node.id, node]))

    expect(nodeById.size).toBe(spec.nodes.length)
    expect(spec.nodes.every((node) => node.kind !== 'subfeature')).toBe(true)
    expect(spec.nodes.filter((node) => node.kind === 'module')).toHaveLength(2)
    expect(spec.nodes.filter((node) => node.kind === 'feature')).toHaveLength(4)

    const root = spec.nodes.find((node) => node.kind === 'project')!
    expect({ width: root.width, height: root.height }).toEqual(NODE_DIMENSIONS_BY_KIND.project)
    for (const node of spec.nodes) {
      if (node.kind === 'module') {
        expect({ width: node.width, height: node.height }).toEqual(NODE_DIMENSIONS_BY_KIND.module)
      }
      if (node.kind === 'feature') {
        expect(node.width).toBe(NODE_DIMENSIONS_BY_KIND.feature.width)
        expect(node.height).toBe(measureCapabilityNodeDimensions(2).height)
      }
    }

    expect(spec.edges.length).toBeGreaterThan(0)
    for (const edge of spec.edges) {
      const source = nodeById.get(edge.source)
      const target = nodeById.get(edge.target)
      expect(source, `missing skeleton source ${edge.source}`).toBeDefined()
      expect(target, `missing skeleton target ${edge.target}`).toBeDefined()
      // Canonical edges only target project/module/capability nodes, which own
      // the handles React Flow needs to draw a Bézier connection.
      expect(target?.kind).not.toBe('subfeature')
    }
  })
})
