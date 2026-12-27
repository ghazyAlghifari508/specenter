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
import type { ProjectDesignArtifact } from '@/schemas/design'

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

function designArtifactFixture(
  overrides: Partial<ProjectDesignArtifact> = {},
): ProjectDesignArtifact {
  return {
    id: 'design_f17',
    projectId: PROJECT,
    versionId: 'design-1',
    sourceReferences: { specificationVersionId: 'prd-1', acceptanceCriteriaVersionId: 'ac-1' },
    designDirection: {
      id: 'direction_f17',
      source: 'selected',
      designSystemPreset: 'web-app-default',
      websiteTemplate: null,
      typography: { primary: 'Inter', fallback: 'sans-serif' },
      colorPalette: {
        primary: '#2563eb',
        background: '#ffffff',
        surface: '#f8fafc',
        onSurface: '#0f172a',
      },
      tokens: { radius: '8px' },
      guidelines: ['Keep spacing consistent'],
    },
    screens: [
      {
        id: 'screen_expenses',
        name: 'Expenses',
        featureIds: ['feat_expenses'],
        acceptanceCriterionIds: ['AC-001'],
        screenType: 'application',
        viewport: { width: 1440, height: 900 },
        device: 'desktop',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

function designTaskWorkspace(): TaskWorkspaceState {
  const generation = taskGeneration()
  generation.sourceDesignRevision = 'design-1'
  generation.tasks = generation.tasks.map((seed, index) =>
    index === 1
      ? {
          ...seed,
          designReferences: [
            {
              designVersionId: 'design-1',
              screenId: 'screen_expenses',
              relationship: 'implements' as const,
            },
          ],
        }
      : seed,
  )
  return initializeTaskWorkspace(PROJECT, generation, NOW)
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
  it('builds the project-specific handoff prompt from the verified CLI contract', () => {
    const prompt = buildImplementationPrompt({
      projectName: 'Fintrack',
      projectId: 'proj_fintrack',
      apiUrl: 'https://app.specenter.test',
      artifacts: {
        specRevision: 'prdrev_1',
        acRevision: 'ac_1',
        designRevision: 'designver_1',
        planRevision: 'plan-1',
        progressRevision: 'progress-1',
      },
    })
    expect(prompt).toContain('Fintrack')
    expect(prompt).toContain('proj_fintrack')
    expect(prompt).toContain('https://app.specenter.test')
    expect(prompt).toContain(
      'specenter init --project proj_fintrack --api https://app.specenter.test',
    )
    expect(prompt).toContain('specenter tasks next --json')
    expect(prompt).toContain('specenter login')
    expect(prompt).toContain('prdrev_1')
    // Distribution truth: the registry package is not published, so the prompt
    // documents the verified local tarball install instead of a dead command.
    expect(prompt).toContain('not published on npm')
    expect(prompt).toContain('specenter-cli-0.1.0.tgz')
    expect(prompt).not.toContain('npm install -g @specenter/cli')
    // No credentials or tokens are ever embedded.
    expect(prompt).not.toMatch(/access_token|Bearer\s+[A-Za-z0-9]|token=|secret/i)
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
    expect(
      inventory
        .filter((artifact) => artifact.kind !== 'design')
        .every((artifact) => artifact.available),
    ).toBe(true)
    expect(inventory.find((artifact) => artifact.kind === 'design')?.available).toBe(false)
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
      'fintrack-unicode/implementation.md',
    ])
    expect(manifest.fileCount).toBe(4)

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
      'fintrack-unicode/implementation.md',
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
      'fintrack-unicode/implementation.md',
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
      'fintrack-unicode/implementation.md',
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
  it('R38.36 exports committed design files with manifest-matched paths', async () => {
    const project = projectFixture({
      designGenerationResult: designArtifactFixture(),
      taskWorkspaceState: designTaskWorkspace(),
    })
    expect(
      getExportArtifactInventory(project).find((artifact) => artifact.kind === 'design')?.available,
    ).toBe(true)
    const snapshot = await buildExportSnapshot(project, ['prd', 'ac', 'design', 'tasks'], 'zip')
    const unpacked = unzipSync(createZipBytes(snapshot))
    const keys = Object.keys(unpacked)
    expect(keys).toContain('fintrack-unicode/design.md')
    expect(keys).toContain('fintrack-unicode/design/design-tokens.json')
    expect(keys).toContain('fintrack-unicode/design/screen-manifest.json')
    expect(keys).toContain('fintrack-unicode/design/screens/expenses.html')
    expect(keys).toContain('fintrack-unicode/implementation.md')
    expect(snapshot.files.map((file) => file.path).sort()).toEqual([...keys].sort())
    const designMd = strFromU8(unpacked['fintrack-unicode/design.md']!)
    expect(designMd).toContain('design-1')
    expect(designMd).toContain('radius: 8px')
    const screenManifest = JSON.parse(
      strFromU8(unpacked['fintrack-unicode/design/screen-manifest.json']!),
    ) as { screens: Array<{ id: string; file: string }> }
    expect(screenManifest.screens.map((screen) => screen.id)).toEqual(['screen_expenses'])
    expect(screenManifest.screens[0]?.file).toBe('screens/expenses.html')
    const tokens = JSON.parse(
      strFromU8(unpacked['fintrack-unicode/design/design-tokens.json']!),
    ) as { tokens: Record<string, string> }
    expect(tokens.tokens).toEqual({ radius: '8px' })
    const tasksMd = strFromU8(unpacked['fintrack-unicode/tasks.md']!)
    expect(tasksMd).toContain('Design: design/screens/expenses.html')
    const guide = strFromU8(unpacked['fintrack-unicode/implementation.md']!)
    expect(guide).toContain('Artifact authority')
    expect(guide).toContain('design/screens/expenses.html')
  })

  it('R38.36 omits design files without a committed design and notes version mismatch', async () => {
    const plain = projectFixture()
    const plainSnapshot = await buildExportSnapshot(plain, ['prd', 'ac', 'tasks'], 'zip')
    expect(plainSnapshot.files.some((file) => file.path.includes('design'))).toBe(false)

    const generation = taskGeneration()
    generation.sourceDesignRevision = 'design-0'
    const mismatched = projectFixture({
      designGenerationResult: designArtifactFixture(),
      taskWorkspaceState: initializeTaskWorkspace(PROJECT, generation, NOW),
    })
    const snapshot = await buildExportSnapshot(mismatched, ['design', 'tasks'], 'zip')
    const tasksFile = snapshot.files.find((file) => file.path.endsWith('tasks.md'))!
    expect(tasksFile.content).toContain('generated against an earlier Design version')
    const guide = snapshot.files.find((file) => file.path.endsWith('implementation.md'))!
    expect(guide.content).toContain('earlier Design version')
  })

  it('R38.36 prompt carries design context only when provided', () => {
    const legacy = buildImplementationPrompt({ projectName: 'Fintrack' })
    expect(legacy).not.toContain('design-tokens')
    const withDesign = buildImplementationPrompt({
      projectName: 'Fintrack',
      hasDesign: true,
      designChanged: true,
      stackLabels: ['React'],
      files: ['design.md', 'design/design-tokens.json'],
    })
    expect(withDesign).toContain('React')
    expect(withDesign).toContain('design/design-tokens.json')
    expect(withDesign).toContain('earlier Design version')
    expect(withDesign).toContain('specenter tasks next --json')
  })

  it('exports manually edited canonical Design HTML without editor bridge code', async () => {
    const editedScreen = {
      ...designArtifactFixture().screens[0]!,
      html: '<!DOCTYPE html><html><body><main><h1>Edited canonical heading</h1><p>Saved copy.</p></main></body></html>',
      updatedAt: NOW,
    }
    const project = projectFixture({
      designGenerationResult: designArtifactFixture({ screens: [editedScreen] }),
    })
    const snapshot = await buildExportSnapshot(project, ['design', 'tasks'], 'zip')
    const unpacked = unzipSync(createZipBytes(snapshot))
    const screenFile = unpacked['fintrack-unicode/design/screens/expenses.html']
    expect(screenFile).toBeDefined()
    const screenHtml = strFromU8(screenFile!)
    expect(screenHtml).toContain('Edited canonical heading')
    expect(screenHtml).toContain('Saved copy.')
    expect(screenHtml).not.toContain('specenter:design-edit')
    expect(screenHtml).not.toContain('data-specenter-bridge')
    expect(screenHtml).not.toContain('contenteditable')
    expect(snapshot.files.map((file) => file.path).sort()).toEqual(Object.keys(unpacked).sort())
  })
})
