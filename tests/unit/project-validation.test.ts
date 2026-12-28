import { describe, expect, it } from 'vitest'
import {
  CanonicalProjectRecordSchema,
  CreateDraftProjectInputSchema,
  GetProjectInputSchema,
  ProjectIdSchema,
  ProjectLifecycleInputSchema,
  ProjectWorkspaceTransitionSchema,
  RenameProjectInputSchema,
  TransitionProjectWorkspaceInputSchema,
  createProjectIdentifier,
  validateProjectName,
} from '@/schemas/project'
function discoveryDraft(overrides: Record<string, unknown> = {}) {
  return {
    ideaText: 'A project idea for validation',
    categoryKey: 'generic',
    inferredName: 'Validation Project',
    analysisSummary: 'Validation summary.',
    currentQuestionIndex: 0,
    viewMode: 'questions',
    questions: [],
    answers: {},
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('P04 project schema and validation', () => {
  it('accepts valid route-safe project identifiers and rejects invalid ones', () => {
    const generated = createProjectIdentifier()
    expect(generated).toMatch(/^proj_/)
    expect(ProjectIdSchema.safeParse(generated).success).toBe(true)
    expect(createProjectIdentifier()).not.toBe(generated)
    expect(ProjectIdSchema.safeParse('proj_fintrack').success).toBe(true)

    for (const invalid of [
      '',
      ' ',
      'proj with space',
      '../proj',
      'proj/slash',
      '_leading',
      'a'.repeat(101),
    ]) {
      expect(ProjectIdSchema.safeParse(invalid).success).toBe(false)
    }
    expect(GetProjectInputSchema.safeParse({ projectId: 'proj_ok' }).success).toBe(true)
    expect(GetProjectInputSchema.safeParse({ projectId: 'bad id' }).success).toBe(false)
    expect(GetProjectInputSchema.safeParse({ projectId: 'proj_ok', ownerId: 'x' }).success).toBe(
      false,
    )
  })

  it('validates project names with trimming and required non-empty content', () => {
    expect(validateProjectName('   ').valid).toBe(false)
    expect(validateProjectName('  Keuangan 日本語  ')).toEqual({
      valid: true,
      trimmed: 'Keuangan 日本語',
      error: null,
    })
  })

  it('validates draft creation input and rejects invalid names or initial Discovery drafts', () => {
    const valid = CreateDraftProjectInputSchema.safeParse({
      projectId: 'proj_valid',
      name: '  Atlas Planner  ',
      description: 'A planning tool',
      discoveryDraft: discoveryDraft(),
    })
    expect(valid.success).toBe(true)
    if (valid.success) {
      expect(valid.data.name).toBe('Atlas Planner')
    }

    expect(
      CreateDraftProjectInputSchema.safeParse({
        name: '   ',
        description: 'Blank name',
        discoveryDraft: discoveryDraft(),
      }).success,
    ).toBe(false)
    expect(
      CreateDraftProjectInputSchema.safeParse({
        name: 'Missing draft fields',
        description: 'Invalid draft',
        discoveryDraft: { ideaText: 'Only text' },
      }).success,
    ).toBe(false)
    expect(
      CreateDraftProjectInputSchema.safeParse({
        name: 'Invalid category',
        description: 'Invalid draft',
        discoveryDraft: discoveryDraft({ categoryKey: 'unknown-category' }),
      }).success,
    ).toBe(false)
    expect(
      CreateDraftProjectInputSchema.safeParse({
        name: 'Invalid project id',
        description: 'Bad id',
        discoveryDraft: discoveryDraft(),
        projectId: 'bad/id',
      }).success,
    ).toBe(false)
  })

  it('rejects unexpected ownership, lifecycle, timestamp, and revision fields', () => {
    const base = {
      name: 'Strict Input',
      description: 'No mass assignment',
      discoveryDraft: discoveryDraft(),
    }
    for (const extra of [
      { ownerId: 'another-account' },
      { lifecycle: 'archived' },
      { planningStage: 'workspace' },
      { revision: 99 },
      { createdAt: '2020-01-01T00:00:00.000Z' },
      { updatedAt: '2020-01-01T00:00:00.000Z' },
      { deletedAt: '2020-01-01T00:00:00.000Z' },
      { isAdmin: true },
    ]) {
      expect(CreateDraftProjectInputSchema.safeParse({ ...base, ...extra }).success).toBe(false)
    }
  })

  it('validates rename and lifecycle revision preconditions strictly', () => {
    expect(
      RenameProjectInputSchema.safeParse({
        projectId: 'proj_valid',
        name: 'New Name',
        expectedRevision: 0,
      }).success,
    ).toBe(true)

    for (const invalid of [
      { projectId: 'proj_valid', name: 'Name' },
      { projectId: 'proj_valid', name: 'Name', expectedRevision: -1 },
      { projectId: 'proj_valid', name: 'Name', expectedRevision: 1.5 },
      { projectId: 'proj_valid', name: 'Name', expectedRevision: '0' },
      { projectId: 'proj_valid', name: 'Name', expectedRevision: 0, ownerId: 'x' },
      { projectId: 'proj_valid', name: 'Name', expectedRevision: 0, lifecycle: 'archived' },
    ]) {
      expect(RenameProjectInputSchema.safeParse(invalid).success).toBe(false)
    }

    expect(
      ProjectLifecycleInputSchema.safeParse({ projectId: 'proj_ok', expectedRevision: 2 }).success,
    ).toBe(true)
    expect(ProjectLifecycleInputSchema.safeParse({ projectId: 'proj_ok' }).success).toBe(false)
    expect(
      ProjectLifecycleInputSchema.safeParse({
        projectId: 'proj_ok',
        expectedRevision: 2,
        ownerId: 'x',
      }).success,
    ).toBe(false)
  })

  it('validates the narrow workspace transition union and rejects arbitrary patches', () => {
    const validTransitions = [
      { type: 'feature-canvas-saved', name: 'Feature Project' },
      { type: 'planning-step-saved' },
      { type: 'spec-handoff-committed', name: 'Spec Project' },
      { type: 'prd-workspace-saved' },
      { type: 'workspace-saved' },
      { type: 'workspace-saved', expectedUpdatedAt: '2026-12-01T00:00:00.000Z' },
    ]
    for (const transition of validTransitions) {
      expect(ProjectWorkspaceTransitionSchema.safeParse(transition).success).toBe(true)
      expect(
        TransitionProjectWorkspaceInputSchema.safeParse({
          projectId: 'proj_valid',
          transition,
        }).success,
      ).toBe(true)
    }

    const invalidTransitions = [
      { type: 'unknown-transition' },
      { type: 'discovery-draft', name: 'Name', description: 'Desc' },
      { type: 'discovery-completed' },
      { type: 'tech-stack-draft' },
      { type: 'tech-stack-completed' },
      { type: 'feature-canvas-saved', name: '' },
      { type: 'spec-handoff-committed', name: '  ' },
      { type: 'workspace-saved', expectedUpdatedAt: '' },
      { type: 'workspace-saved', planningStage: 'workspace' },
      { type: 'spec-handoff-committed', name: 'Name', lifecycle: 'archived' },
    ]
    for (const transition of invalidTransitions) {
      expect(ProjectWorkspaceTransitionSchema.safeParse(transition).success).toBe(false)
    }

    expect(
      TransitionProjectWorkspaceInputSchema.safeParse({
        projectId: 'bad id',
        transition: { type: 'workspace-saved' },
      }).success,
    ).toBe(false)
  })

  it('requires a non-negative canonical revision on server payloads', () => {
    const canonical = {
      id: 'proj_valid',
      ownerId: '11111111-1111-4111-8111-111111111111',
      name: 'Canonical',
      description: '',
      platform: 'web',
      lifecycle: 'active',
      planningStage: 'discovery',
      isDraft: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      archivedAt: null,
      mainPreview: {
        kind: 'brief',
        documentLabel: 'Idea Brief',
        overviewHeading: 'Idea summary',
        guidanceText: '',
      },
      acceptancePreview: null,
      taskGraphPreview: null,
      discoveryDraft: discoveryDraft(),
      confirmedDiscovery: null,
      techStackDraft: null,
      featureGenerationHandoff: null,
      discoveryWriteRevision: 0,
      techStackWriteRevision: 0,
      assistantWriteRevision: 0,
    }
    expect(CanonicalProjectRecordSchema.safeParse({ ...canonical, revision: 0 }).success).toBe(true)
    expect(CanonicalProjectRecordSchema.safeParse(canonical).success).toBe(false)
    expect(CanonicalProjectRecordSchema.safeParse({ ...canonical, revision: -1 }).success).toBe(
      false,
    )
  })
})
