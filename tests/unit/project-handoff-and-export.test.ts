import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import { buildSplitProposal } from '@/features/tasks/domain/task-proposal'
import type { ProjectRecord } from '@/schemas/project'
import type { AcceptanceCriteriaGenerationResult, PrdDocument } from '@/schemas/prd'
import type { TaskGenerationResult, TaskSeed, TaskWorkspaceState } from '@/schemas/task'
import { buildImplementationPrompt } from '@/features/project-handoff/domain/implementation-prompt'
import { createMockCliConnectionService } from '@/features/project-handoff/domain/cli-connection'
import {
  buildExportManifest,
  buildExportSnapshot,
  defaultSelectedArtifacts,
  getExportArtifactInventory,
  pendingProposalKinds,
  resolveEffectiveFormat,
} from '@/features/project-export/domain/export-snapshot'
import { sanitizeProjectSlug } from '@/features/project-export/domain/filenames'
import { createZipBytes } from '@/features/project-export/domain/file-generation'
import * as projectExportFiles from '@/features/project-export/domain/file-generation'
import { serializeTasksToMarkdown } from '@/features/project-export/domain/tasks-markdown'

const OWNER = 'owner_f17'
const PROJECT = 'proj_f17_fintrack'
const NOW = '2026-11-29T10:00:00.000Z'

function prdDocument(): PrdDocument {
  return {
    id: 'doc_f17',
    projectId: PROJECT,
    documentRevision: 'prd-1',
    meaningfulRevision: 'prd-meaningful-1',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Fintrack Spec' }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Track expenses and monthly budgets.' }],
        },
      ],
    },
    sectionMappings: [],
    sourceDiscoveryRevision: 'disc-1',
    sourceStackRevision: 'stack-1',
    sourceFeatureRevision: 'features-1',
    updatedAt: NOW,
  }
}

function acGeneration(): AcceptanceCriteriaGenerationResult {
  return {
    operationId: 'op_ac_f17',
    projectId: PROJECT,
    projectName: 'Fintrack / Ünicode',
    sourcePrdRevision: 'prd-1',
    sourceMeaningfulPrdRevision: 'prd-meaningful-1',
    sourceFeatureRevision: 'features-1',
    criteria: [
      {
        id: 'AC-001',
        displayId: 'AC-001',
        featureId: 'feat_expenses',
        moduleTitle: 'Expenses',
        sourceRequirementIds: ['req_1'],
        title: 'Record an expense',
        givenText: 'A user is signed in.',
        whenText: 'A valid expense is submitted.',
        thenText: 'The expense is saved.',
        additionalConditions: [],
        scenarioType: null,
      },
    ],
    generatedAt: NOW,
  }
}

function taskSeed(overrides: Partial<TaskSeed> = {}): TaskSeed {
  return {
    id: 'task_001',
    displayId: 'T-001',
    title: 'Define data model',
    description: 'Describe the expense entities.',
    groupId: 'foundation',
    featureIds: ['feat_expenses'],
    sourceRequirementIds: ['req_1'],
    sourceCriterionIds: ['AC-001'],
    prerequisiteTaskIds: [],
    status: 'To do',
    ...overrides,
  }
}

function taskGeneration(): TaskGenerationResult {
  return {
    operationId: 'op_tasks_f17',
    projectId: PROJECT,
    sourcePrdRevision: 'prd-1',
    sourceAcRevision: 'ac-1',
    sourceFeatureRevision: 'features-1',
    sourceStackRevision: 'stack-1',
    tasks: [
      taskSeed(),
      taskSeed({
        id: 'task_002',
        displayId: 'T-002',
        title: 'Build expense form',
        description: 'Create the expense UI.',
        groupId: 'features',
        prerequisiteTaskIds: ['task_001'],
      }),
    ],
    generatedAt: NOW,
  }
}

function taskWorkspace(): TaskWorkspaceState {
  return initializeTaskWorkspace(PROJECT, taskGeneration(), NOW)
}

function projectFixture(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  const acResult = acGeneration()
  const acWorkspace = createAcWorkspaceFromGeneration(PROJECT, acResult, NOW)
  return {
    id: PROJECT,
    ownerId: OWNER,
    name: 'Fintrack / Ünicode',
    description: 'Finance planning fixture.',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    mainPreview: { kind: 'prd', documentLabel: 'Spec' },
    acceptancePreview: null,
    taskGraphPreview: null,
    confirmedDiscovery: {
      projectId: PROJECT,
      projectName: 'Fintrack / Ünicode',
      ideaText: 'Track expenses.',
      categoryKey: 'finance-fintrack',
      analysisSummary: 'A finance app.',
      items: [],
      confirmedAt: NOW,
    },
    techStackDraft: {
      projectId: PROJECT,
      discoveryRevision: 'disc-1',
      stackRevision: 'stack-1',
      categories: [],
      baseline: null,
      selections: [
        {
          categoryId: 'frontend',
          technologyId: 'react',
          recommendationStatus: 'manual',
          rationale: '',
        },
      ],
      customTechnologies: {},
      compatibility: { stackRevision: 'stack-1', status: 'not-checked', issues: [] },
      updatedAt: NOW,
    },
    featureCanvasState: null,
    prdWorkspaceState: {
      document: prdDocument(),
      versions: [],
      conversations: [],
      activeConversationId: 'conv',
    },
    acWorkspaceState: acWorkspace,
    acceptanceCriteriaGenerationResult: acResult,
    taskGenerationResult: taskGeneration(),
    taskWorkspaceState: taskWorkspace(),
    downstreamArtifactStatus: {
      acNeedsReview: false,
      tasksNeedsReview: false,
      affectedRequirementIds: [],
    },
    ...overrides,
  }
}

describe('F17 implementation handoff', () => {
  it('builds the canonical prompt without invented commands or credentials', () => {
    const prompt = buildImplementationPrompt('Fintrack')
    expect(prompt).toContain('Fintrack')
    expect(prompt).toContain('configured Specenter CLI, if available')
    expect(prompt).toContain('exported planning files')
    expect(prompt).not.toMatch(/npm install|npx |specenter login|access token/i)
  })

  it('resolves deterministic simulated connection outcomes without claiming real connectivity', async () => {
    const authorized = createMockCliConnectionService({ defaultOutcome: 'authorized' })
    const result = await authorized.checkAuthorization({ projectId: PROJECT })
    expect(result).toMatchObject({
      projectId: PROJECT,
      state: 'authorized',
      connectedProjectId: PROJECT,
      simulated: true,
    })
    const unavailable = createMockCliConnectionService({ defaultOutcome: 'unavailable' })
    const failed = await unavailable.checkAuthorization({ projectId: PROJECT })
    expect(failed.state).toBe('authorization-failed')
    expect(failed.message).toMatch(/not available/i)
    const mismatch = createMockCliConnectionService({ defaultOutcome: 'mismatch' })
    const mismatched = await mismatch.checkAuthorization({
      projectId: PROJECT,
      otherProjectId: 'other-project',
    })
    expect(mismatched.state).toBe('project-mismatch')
    expect(mismatched.connectedProjectId).toBe('other-project')
  })

  it('derives artifact inventory and selection/format policy from committed data', () => {
    const project = projectFixture()
    const inventory = getExportArtifactInventory(project)
    expect(inventory.every((artifact) => artifact.available)).toBe(true)
    expect(defaultSelectedArtifacts(project)).toEqual(['prd', 'ac', 'tasks'])
    expect(resolveEffectiveFormat(['prd'], 'zip')).toBe('markdown')
    expect(resolveEffectiveFormat(['prd', 'ac'], 'zip')).toBe('zip')
    expect(resolveEffectiveFormat(['prd', 'ac'], 'markdown')).toBe('markdown')

    const manifest = buildExportManifest(project, ['prd', 'ac', 'tasks'], 'zip')
    expect(manifest.filename).toBe('fintrack-unicode-plan.zip')
    expect(manifest.files.map((file) => file.path)).toEqual([
      'fintrack-unicode/spec.md',
      'fintrack-unicode/acceptance-criteria.md',
      'fintrack-unicode/tasks.md',
    ])
    expect(manifest.fileCount).toBe(3)

    const direct = buildExportManifest(project, ['prd'], 'zip')
    expect(direct.format).toBe('markdown')
    expect(direct.filename).toBe('fintrack-unicode-spec.md')
    expect(direct.fileCount).toBe(1)

    const combined = buildExportManifest(project, ['prd', 'ac'], 'markdown')
    expect(combined.filename).toBe('fintrack-unicode-plan.md')
    expect(combined.fileCount).toBe(1)
    expect(combined.files[0]?.path).toBe('fintrack-unicode-plan.md')

    const none = buildExportManifest(project, [], 'zip')
    expect(none.fileCount).toBe(0)
    expect(none.files).toEqual([])
  })

  it('keeps partial projects exportable and unavailable tasks out of the manifest', () => {
    const project = projectFixture({ taskWorkspaceState: null, taskGenerationResult: null })
    const inventory = getExportArtifactInventory(project)
    expect(inventory.find((artifact) => artifact.kind === 'tasks')?.available).toBe(false)
    expect(defaultSelectedArtifacts(project)).toEqual(['prd', 'ac'])
  })

  it('sanitizes safe ZIP paths and avoids traversal or Windows device names', () => {
    expect(sanitizeProjectSlug('../../CON')).toBe('con-project')
    expect(sanitizeProjectSlug('  ')).toBe('project')
    expect(sanitizeProjectSlug('Fintrack / Ünicode')).toBe('fintrack-unicode')
    const project = projectFixture({ name: '../../CON' })
    const manifest = buildExportManifest(project, ['prd', 'ac'], 'zip')
    expect(manifest.files.every((file) => !file.path.includes('..'))).toBe(true)
    expect(manifest.rootDirectory).toBe('con-project/')
  })

  it('serializes tasks with stable IDs, dependency order, status and references', () => {
    const project = projectFixture()
    const workspace = project.taskWorkspaceState!
    const markdown = serializeTasksToMarkdown(project.name, {
      ...workspace,
      tasks: workspace.tasks.map((task, index) => ({
        ...task,
        priority: index === 0 ? 'high' : undefined,
      })),
    })
    expect(markdown).toContain('T-001')
    expect(markdown).toContain('T-002')
    expect(markdown.indexOf('T-001')).toBeLessThan(markdown.indexOf('T-002'))
    expect(markdown).toContain('Prerequisites: T-001')
    expect(markdown).toContain('Status: To do')
    expect(markdown).toContain('Priority: High')
    expect(markdown).toContain('Priority: Medium')
    expect(markdown).toContain('Acceptance criteria: AC-001')
    expect(markdown).not.toContain('viewport')
  })

  it('warns instead of faking order for an invalid dependency graph', () => {
    const workspace = taskWorkspace()
    const cyclic = {
      ...workspace,
      tasks: workspace.tasks.map((task) =>
        task.id === 'task_001' ? { ...task, prerequisiteTaskIds: ['task_002'] } : task,
      ),
    }
    const markdown = serializeTasksToMarkdown('Fintrack', cyclic)
    expect(markdown).toContain('Dependency repair required')
    expect(markdown).not.toContain('Recommended implementation order')
    const project = projectFixture({ taskWorkspaceState: cyclic })
    expect(
      getExportArtifactInventory(project).find((artifact) => artifact.kind === 'tasks')?.available,
    ).toBe(false)
  })

  it('builds a valid ZIP whose entries and content match the manifest', async () => {
    const project = projectFixture()
    const snapshot = await buildExportSnapshot(project, ['prd', 'ac', 'tasks'], 'zip')
    expect(snapshot.format).toBe('zip')
    const bytes = createZipBytes(snapshot)
    const unpacked = unzipSync(bytes)
    expect(Object.keys(unpacked)).toEqual([
      'fintrack-unicode/spec.md',
      'fintrack-unicode/acceptance-criteria.md',
      'fintrack-unicode/tasks.md',
    ])
    expect(strFromU8(unpacked['fintrack-unicode/spec.md']!)).toContain('Fintrack Spec')
    expect(strFromU8(unpacked['fintrack-unicode/acceptance-criteria.md']!)).toContain('AC-001')
    expect(strFromU8(unpacked['fintrack-unicode/tasks.md']!)).toContain('T-001')
  })

  it('prepares a direct ZIP from the current committed exportable artifacts', async () => {
    const prepareProjectArchive = projectExportFiles.prepareProjectArchive
    expect(prepareProjectArchive).toBeTypeOf('function')
    if (!prepareProjectArchive) return

    const prepared = await prepareProjectArchive(projectFixture())
    expect(prepared.snapshot.format).toBe('zip')
    expect(prepared.snapshot.selectedArtifacts).toEqual(['prd', 'ac', 'tasks'])
    expect(Object.keys(unzipSync(prepared.zipBytes!))).toEqual([
      'fintrack-unicode/spec.md',
      'fintrack-unicode/acceptance-criteria.md',
      'fintrack-unicode/tasks.md',
    ])
  })

  it('keeps a single selected artifact in the direct ZIP archive', async () => {
    const prepareProjectArchive = projectExportFiles.prepareProjectArchive
    expect(prepareProjectArchive).toBeTypeOf('function')
    if (!prepareProjectArchive) return

    const project = projectFixture({ acWorkspaceState: null, taskWorkspaceState: null })
    const prepared = await prepareProjectArchive(project)
    expect(prepared.snapshot.format).toBe('zip')
    expect(Object.keys(unzipSync(prepared.zipBytes!))).toEqual(['fintrack-unicode/spec.md'])
    expect(strFromU8(unzipSync(prepared.zipBytes!)['fintrack-unicode/spec.md']!)).toContain(
      'Fintrack Spec',
    )
  })

  it('keeps zip entries limited to the selected artifacts', async () => {
    const project = projectFixture()
    const snapshot = await buildExportSnapshot(project, ['prd', 'ac'], 'zip')
    const unpacked = unzipSync(createZipBytes(snapshot))
    expect(Object.keys(unpacked)).toEqual([
      'fintrack-unicode/spec.md',
      'fintrack-unicode/acceptance-criteria.md',
    ])
    expect(Object.keys(unpacked)).not.toContain('fintrack-unicode/tasks.md')
  })

  it('combines only selected artifacts for Single Markdown', async () => {
    const project = projectFixture()
    const snapshot = await buildExportSnapshot(project, ['prd', 'tasks'], 'markdown')
    expect(snapshot.files).toHaveLength(1)
    const content = snapshot.files[0]!.content
    expect(content).toContain('Fintrack Spec')
    expect(content).toContain('Implementation Tasks')
    expect(content).not.toContain('Acceptance Criteria')
  })

  it('reports pending proposals but excludes proposed tasks from the snapshot', async () => {
    const workspace = taskWorkspace()
    const proposal = buildSplitProposal(workspace, 'task_001', 'Split it', 'prop_pending', NOW)!
    const project = projectFixture({
      taskWorkspaceState: { ...workspace, proposals: [proposal] },
    })
    expect(pendingProposalKinds(project)).toEqual(['tasks'])
    const snapshot = await buildExportSnapshot(project, ['tasks'], 'markdown')
    expect(snapshot.files[0]!.content).not.toContain('service & validation')
  })

  it('does not mutate canonical project data during snapshot construction', async () => {
    const project = projectFixture()
    const before = structuredClone(project)
    await buildExportSnapshot(project, ['prd', 'ac', 'tasks'], 'zip')
    expect(project).toEqual(before)
  })
})
