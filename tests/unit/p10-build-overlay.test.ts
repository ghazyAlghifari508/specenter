// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import type { ProjectRecord } from '@/schemas/project'
import type { TaskGenerationResult, TaskWorkspaceState } from '@/schemas/task'
import {
  applyProjectArtifactOverlay,
  isRetiredPlanningOverlayField,
  readProjectArtifactOverlay,
  TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
  writeDeferredBuildState,
  writeProjectArtifactOverlay,
} from '@/services/project-artifacts'

const OWNER_ID = 'owner_p10_overlay'
const PROJECT_ID = 'proj_p10_overlay'
const NOW = '2026-12-21T00:00:00.000Z'

function generation(): TaskGenerationResult {
  return {
    operationId: 'op_tasks_overlay',
    projectId: PROJECT_ID,
    sourcePrdRevision: 'spec_rev_1',
    sourceAcRevision: 'ac_rev_1',
    sourceFeatureRevision: 'features_1',
    sourceStackRevision: 'stack_1',
    tasks: [
      {
        id: 'task_001',
        displayId: 'T-001',
        title: 'Canonical setup task',
        description: 'Canonical objective.',
        groupId: 'foundation',
        featureIds: [],
        sourceRequirementIds: [],
        sourceCriterionIds: [],
        prerequisiteTaskIds: [],
        status: 'To do',
      },
    ],
    generatedAt: NOW,
  }
}

function canonicalWorkspace(): TaskWorkspaceState {
  const workspace = initializeTaskWorkspace(PROJECT_ID, generation(), NOW)
  return {
    ...workspace,
    planWriteRevision: 3,
    progressWriteRevision: 2,
    layoutRevision: 4,
  }
}

function legacyWorkspace(): TaskWorkspaceState {
  const workspace = initializeTaskWorkspace(PROJECT_ID, generation(), NOW)
  return {
    ...workspace,
    tasks: workspace.tasks.map((task) => ({ ...task, title: 'Legacy local title' })),
    conversations: [
      {
        id: 'taskconv_legacy',
        projectId: PROJECT_ID,
        createdAt: NOW,
        updatedAt: NOW,
        messages: [],
      },
    ],
    activeConversationId: 'taskconv_legacy',
    proposals: [
      {
        id: 'proposal_legacy',
        projectId: PROJECT_ID,
        target: 'tasks',
        artifactId: `tasks:${PROJECT_ID}`,
        basePlanRevision: 'plan-1',
        sourceRevisionFingerprint: 'spec_rev_1|ac_rev_1|features_1|stack_1',
        instruction: 'Split the setup task',
        changes: [],
        summary: { added: 0, modified: 0, removed: 0, replaced: 0, dependencyChanges: 0 },
        status: 'ready',
        createdAt: NOW,
      },
    ],
    cli: {
      status: 'connected',
      lastEventId: 'evt_legacy',
      lastSequence: 4,
      failureMessage: null,
      incomingNotice: null,
    },
    processedEventIds: ['evt_legacy'],
  }
}

function canonicalProject(): ProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_ID,
    name: 'Build overlay project',
    description: 'Build overlay compatibility',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    revision: 5,
    mainPreview: { kind: 'prd', documentLabel: 'Spec' },
    acceptancePreview: null,
    taskGraphPreview: {
      rootLabel: 'Canonical phase',
      leftLabel: 'Second phase',
      rightLabel: 'Third phase',
      outcomeLabel: 'Verification',
    },
    taskWorkspaceState: canonicalWorkspace(),
    downstreamArtifactStatus: {
      acNeedsReview: false,
      tasksNeedsReview: true,
      affectedRequirementIds: [],
      lastTasksSyncedAcRevision: 'ac_rev_1',
    },
  }
}

function seedRawOverlay(entry: Record<string, unknown>): void {
  window.localStorage.setItem(
    TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
    JSON.stringify({ version: 1, owners: { [OWNER_ID]: { [PROJECT_ID]: entry } } }),
  )
}

function rawEntry(): Record<string, unknown> {
  const raw = window.localStorage.getItem(TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY)
  if (!raw) return {}
  const envelope = JSON.parse(raw) as {
    owners: Record<string, Record<string, Record<string, unknown>>>
  }
  return envelope.owners[OWNER_ID]?.[PROJECT_ID] ?? {}
}

describe('P10 Build overlay compatibility', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('canonical Build content wins while deferred legacy metadata is salvaged', () => {
    seedRawOverlay({
      taskWorkspaceState: legacyWorkspace(),
      taskGenerationResult: generation(),
      taskGraphPreview: {
        rootLabel: 'Legacy root',
        leftLabel: 'Legacy left',
        rightLabel: 'Legacy right',
        outcomeLabel: 'Legacy outcome',
      },
      buildDownstreamStatus: { tasksNeedsReview: false },
    })
    const merged = applyProjectArtifactOverlay(canonicalProject())
    expect(merged.taskWorkspaceState?.tasks[0]?.title).toBe('Canonical setup task')
    expect(merged.taskWorkspaceState?.planWriteRevision).toBe(3)
    expect(merged.taskWorkspaceState?.layoutRevision).toBe(4)
    expect(merged.taskWorkspaceState?.conversations[0]?.id).toBe('taskconv_legacy')
    expect(merged.taskWorkspaceState?.proposals[0]?.id).toBe('proposal_legacy')
    expect(merged.taskWorkspaceState?.cli.status).toBe('connected')
    expect(merged.taskWorkspaceState?.processedEventIds).toEqual(['evt_legacy'])
    // Canonical freshness and previews always win.
    expect(merged.downstreamArtifactStatus?.tasksNeedsReview).toBe(true)
    expect(merged.taskGraphPreview?.rootLabel).toBe('Canonical phase')
    // Raw legacy data remains on disk for UD06.
    expect(rawEntry().taskWorkspaceState).toBeDefined()
    expect(isRetiredPlanningOverlayField('taskWorkspaceState')).toBe(true)
  })

  it('never falls back to legacy Build content when canonical Build is absent', () => {
    seedRawOverlay({ taskWorkspaceState: legacyWorkspace() })
    const merged = applyProjectArtifactOverlay({
      ...canonicalProject(),
      taskWorkspaceState: undefined,
    })
    expect(merged.taskWorkspaceState).toBeUndefined()
  })

  it('writes deferred-only metadata without touching canonical or legacy fields', () => {
    seedRawOverlay({
      taskWorkspaceState: legacyWorkspace(),
      projectAssistantState: {
        projectId: PROJECT_ID,
        conversations: [],
        activeConversationId: 'conv_assistant',
      },
    })
    writeDeferredBuildState(OWNER_ID, PROJECT_ID, {
      conversations: [],
      activeConversationId: null,
      proposals: [],
      processedEventIds: [],
    })
    const raw = rawEntry()
    expect(raw.buildDeferredState).toBeDefined()
    expect(raw.taskWorkspaceState).toBeDefined()
    expect(raw.projectAssistantState).toBeDefined()
    const overlay = readProjectArtifactOverlay(OWNER_ID, PROJECT_ID)
    expect(overlay?.buildDeferredState?.proposals).toEqual([])
  })

  it('isolates malformed legacy Build data per field', () => {
    window.localStorage.setItem(
      TRANSITIONAL_PROJECT_ARTIFACTS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        owners: {
          [OWNER_ID]: {
            [PROJECT_ID]: {
              taskWorkspaceState: { conversations: 'broken', proposals: 'broken' },
              designProposals: [],
              projectAssistantState: {
                projectId: PROJECT_ID,
                conversations: [],
                activeConversationId: 'conv_ok',
              },
            },
          },
        },
      }),
    )
    const overlay = readProjectArtifactOverlay(OWNER_ID, PROJECT_ID)
    expect(overlay?.projectAssistantState?.activeConversationId).toBe('conv_ok')
    expect(overlay?.buildDeferredState).toBeUndefined()
    const merged = applyProjectArtifactOverlay(canonicalProject())
    expect(merged.taskWorkspaceState?.tasks[0]?.title).toBe('Canonical setup task')
  })

  it('deferred metadata can never override canonical plan, progress or layout', () => {
    writeProjectArtifactOverlay(OWNER_ID, PROJECT_ID, {
      buildDeferredState: {
        conversations: [],
        proposals: [],
        cli: {
          status: 'connected',
          lastEventId: 'evt_x',
          lastSequence: 9,
          failureMessage: null,
          incomingNotice: null,
        },
        processedEventIds: ['evt_x'],
      },
    })
    const merged = applyProjectArtifactOverlay(canonicalProject())
    expect(merged.taskWorkspaceState?.tasks[0]?.title).toBe('Canonical setup task')
    expect(merged.taskWorkspaceState?.tasks[0]?.status).toBe('To do')
    expect(merged.taskWorkspaceState?.planWriteRevision).toBe(3)
    expect(merged.taskWorkspaceState?.progressWriteRevision).toBe(2)
    expect(merged.taskWorkspaceState?.layoutRevision).toBe(4)
    expect(merged.taskWorkspaceState?.cli.lastEventId).toBe('evt_x')
  })
})
