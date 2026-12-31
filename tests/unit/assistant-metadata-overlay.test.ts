// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import type { AcConversation, AcProposalStatus } from '@/schemas/ac'
import type { DesignProposal } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import type { ProjectAssistantState } from '@/schemas/project-assistant'
import type { TaskPlanProposal, TaskProposalStatus, TaskWorkspaceState } from '@/schemas/task'
import {
  applyProjectArtifactOverlay,
  composeAcWorkspaceConversations,
  writeProjectArtifactOverlay,
} from '@/services/project-artifacts'

// The server stores assistant conversations and proposals. A copy in this
// browser may only add to them, never hide them.

const OWNER_ID = 'owner_assistant_overlay'
const PROJECT_ID = 'proj_assistant_overlay'
const NOW = '2026-12-31T00:00:00.000Z'
const LATER = '2027-01-01T00:00:00.000Z'

function buildProposal(id: string, status: TaskProposalStatus): TaskPlanProposal {
  return {
    id,
    projectId: PROJECT_ID,
    target: 'tasks',
    artifactId: `tasks:${PROJECT_ID}`,
    basePlanRevision: 'plan-1',
    sourceRevisionFingerprint: 'spec|ac|features|stack',
    instruction: 'Add a task',
    changes: [],
    summary: { added: 0, modified: 0, removed: 0, replaced: 0, dependencyChanges: 0 },
    status,
    createdAt: NOW,
  }
}

function buildWorkspace(proposals: TaskPlanProposal[]): TaskWorkspaceState {
  const workspace = initializeTaskWorkspace(
    PROJECT_ID,
    {
      operationId: 'op_overlay',
      projectId: PROJECT_ID,
      sourcePrdRevision: 'spec',
      sourceAcRevision: 'ac',
      sourceFeatureRevision: 'features',
      sourceStackRevision: 'stack',
      tasks: [],
      generatedAt: NOW,
    },
    NOW,
  )
  return { ...workspace, proposals }
}

function project(extra: Partial<ProjectRecord>): ProjectRecord {
  return {
    id: PROJECT_ID,
    ownerId: OWNER_ID,
    name: 'Assistant overlay project',
    description: 'Assistant metadata',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt: null,
    revision: 3,
    mainPreview: { kind: 'prd', documentLabel: 'Spec' },
    acceptancePreview: null,
    taskGraphPreview: null,
    ...extra,
  }
}

function buildStatuses(merged: ProjectRecord): Array<[string, TaskProposalStatus]> {
  return (merged.taskWorkspaceState?.proposals ?? []).map((item) => [item.id, item.status])
}

describe('assistant metadata saved on the server', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('keeps Build proposals when the browser holds an older, empty copy', () => {
    writeProjectArtifactOverlay(OWNER_ID, PROJECT_ID, {
      buildDeferredState: { conversations: [], proposals: [], processedEventIds: [] },
    })

    const merged = applyProjectArtifactOverlay(
      project({ taskWorkspaceState: buildWorkspace([buildProposal('prop_saved', 'ready')]) }),
    )

    expect(buildStatuses(merged)).toEqual([['prop_saved', 'ready']])
  })

  it('keeps the further status of a proposal, whichever side recorded it', () => {
    writeProjectArtifactOverlay(OWNER_ID, PROJECT_ID, {
      buildDeferredState: {
        conversations: [],
        proposals: [
          buildProposal('prop_discarded_here', 'discarded'),
          buildProposal('prop_applied_on_server', 'ready'),
        ],
        processedEventIds: [],
      },
    })

    const merged = applyProjectArtifactOverlay(
      project({
        taskWorkspaceState: buildWorkspace([
          buildProposal('prop_discarded_here', 'ready'),
          buildProposal('prop_applied_on_server', 'applied'),
        ]),
      }),
    )

    expect(buildStatuses(merged)).toEqual([
      ['prop_discarded_here', 'discarded'],
      ['prop_applied_on_server', 'applied'],
    ])
  })

  it('keeps Design proposals when the browser holds an older, empty copy', () => {
    const saved: DesignProposal = {
      id: 'prop_design_saved',
      projectId: PROJECT_ID,
      target: 'design',
      baseVersionId: 'designver_1',
      screenId: 'screen_home',
      scope: 'frame',
      instruction: 'Tighten the heading',
      assistantSummary: 'Tightened the heading',
      proposedScreens: [{ id: 'screen_home', html: '<html><body></body></html>' }],
      status: 'ready',
      createdAt: NOW,
    }
    writeProjectArtifactOverlay(OWNER_ID, PROJECT_ID, { designProposals: [] })

    const merged = applyProjectArtifactOverlay(
      project({
        designGenerationResult: {
          id: 'artifact_1',
          projectId: PROJECT_ID,
          versionId: 'designver_1',
          sourceReferences: {
            specificationVersionId: 'spec',
            acceptanceCriteriaVersionId: 'ac',
          },
          designDirection: {
            id: 'direction_1',
            source: 'deterministic-default',
            designSystemPreset: 'web-app-default',
            websiteTemplate: null,
            typography: { primary: 'Inter', fallback: 'sans-serif' },
            colorPalette: {
              primary: '#4f46e5',
              background: '#ffffff',
              surface: '#f8fafc',
              onSurface: '#0f172a',
            },
            tokens: {},
            guidelines: [],
          },
          screens: [],
          history: [],
          proposals: [saved],
          createdAt: NOW,
          updatedAt: NOW,
        },
      }),
    )

    expect(merged.designGenerationResult?.proposals?.map((item) => item.id)).toEqual([
      'prop_design_saved',
    ])
  })

  it('keeps the saved assistant chat over an older copy in the browser', () => {
    const chat = (title: string, updatedAt: string): ProjectAssistantState => ({
      projectId: PROJECT_ID,
      activeConversationId: 'chat_1',
      conversations: [
        {
          id: 'chat_1',
          projectId: PROJECT_ID,
          title,
          messages: [],
          createdAt: NOW,
          updatedAt,
        },
      ],
    })
    writeProjectArtifactOverlay(OWNER_ID, PROJECT_ID, {
      projectAssistantState: chat('Older copy', NOW),
    })

    const merged = applyProjectArtifactOverlay(
      project({ projectAssistantState: chat('Saved on the server', LATER) }),
    )

    expect(merged.projectAssistantState?.conversations.map((item) => item.title)).toEqual([
      'Saved on the server',
    ])
  })

  it('keeps saved criteria proposals and does not add an empty local conversation', () => {
    const conversation = (
      id: string,
      status: AcProposalStatus | null,
      updatedAt: string,
    ): AcConversation => ({
      id,
      projectId: PROJECT_ID,
      title: id,
      messages: [],
      proposals: status
        ? [
            {
              id: 'prop_ac',
              projectId: PROJECT_ID,
              target: 'ac',
              artifactId: 'ac_1',
              baseRevision: 'ac_rev_1',
              sourcePrdRevision: null,
              sourceFeatureRevision: null,
              instruction: 'Add a criterion',
              assistantSummary: 'Added a criterion',
              changes: [],
              status,
              createdAt: NOW,
            },
          ]
        : [],
      createdAt: NOW,
      updatedAt,
    })
    const workspace = {
      projectId: PROJECT_ID,
      conversations: [conversation('conv_saved', 'ready', LATER)],
      activeConversationId: 'conv_saved',
    }

    const merged = composeAcWorkspaceConversations(workspace, {
      conversations: [conversation('conv_empty_local', null, NOW)],
      activeConversationId: 'conv_empty_local',
    })

    expect(merged.conversations.map((item) => item.id)).toEqual(['conv_saved'])
    expect(merged.conversations[0]?.proposals.map((item) => item.status)).toEqual(['ready'])
    expect(merged.activeConversationId).toBe('conv_saved')
  })

  it('still restores conversations only this browser has', () => {
    const local: AcConversation = {
      id: 'conv_local',
      projectId: PROJECT_ID,
      title: 'Local',
      messages: [],
      proposals: [],
      createdAt: NOW,
      updatedAt: NOW,
    }
    const saved: {
      projectId: string
      conversations: AcConversation[]
      activeConversationId: string
    } = { projectId: PROJECT_ID, conversations: [], activeConversationId: 'conv_ac_deferred' }
    const merged = composeAcWorkspaceConversations(saved, {
      conversations: [local],
      activeConversationId: 'conv_local',
    })

    expect(merged.conversations.map((item) => item.id)).toEqual(['conv_local'])
    expect(merged.activeConversationId).toBe('conv_local')
  })
})
