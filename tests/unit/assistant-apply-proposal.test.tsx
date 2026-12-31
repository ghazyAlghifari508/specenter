// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { migrateProjectAssistantConversations } from '@/features/project-assistant/domain/project-assistant'
import {
  ProjectAssistantProvider,
  useProjectAssistant,
} from '@/features/project-assistant/project-assistant-provider'
import { initializeTaskWorkspace } from '@/features/tasks/domain/task-commands'
import type { AcProposal } from '@/schemas/ac'
import type { ProjectRecord } from '@/schemas/project'
import type { TaskPlanProposal } from '@/schemas/task'
import {
  clearMockProjectLibrary,
  createMockProjectService,
  seedMockProjectLibrary,
} from '@/services/mock/projects'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import type { ProjectService } from '@/services/projects'
import { useSessionStore } from '@/stores/session'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Apply in the assistant panel. The server's assistant-state save keeps only
// conversations and proposals, so the artifact has to be written on its own.

const OWNER_ID = 'owner_apply_proposal'
const NOW = '2026-12-31T00:00:00.000Z'

function seededProject(): ProjectRecord {
  const base = createSourceProjectFixtures(OWNER_ID)[0]!
  const projectId = base.id

  const build = initializeTaskWorkspace(
    projectId,
    {
      operationId: 'op_apply_build',
      projectId,
      sourcePrdRevision: 'spec_rev',
      sourceAcRevision: 'ac_rev',
      sourceFeatureRevision: 'features_rev',
      sourceStackRevision: 'stack_rev',
      tasks: [
        {
          id: 'task_first',
          displayId: 'T-001',
          title: 'Existing task',
          description: 'Already in the plan.',
          groupId: 'foundation',
          featureIds: [],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          prerequisiteTaskIds: [],
          status: 'To do',
        },
      ],
      generatedAt: NOW,
    },
    NOW,
  )
  const buildProposal: TaskPlanProposal = {
    id: 'prop_build',
    projectId,
    target: 'tasks',
    artifactId: build.artifactId,
    basePlanRevision: build.planRevision,
    sourceRevisionFingerprint: `${build.source.prdRevision}|${build.source.acRevision}|${build.source.featureRevision}|${build.source.stackRevision}`,
    instruction: 'Add a task',
    changes: [
      {
        id: 'change_add',
        kind: 'add',
        targetTaskId: 'task_added',
        task: {
          ...build.tasks[0]!,
          id: 'task_added',
          displayId: 'T-002',
          title: 'Added by the assistant',
        },
        description: 'Add T-002.',
      },
    ],
    summary: { added: 1, modified: 0, removed: 0, replaced: 0, dependencyChanges: 0 },
    status: 'ready',
    createdAt: NOW,
  }

  const criteria = createAcWorkspaceFromGeneration(
    projectId,
    {
      operationId: 'op_apply_ac',
      projectId,
      projectName: base.name,
      sourcePrdRevision: 'spec_rev',
      sourceMeaningfulPrdRevision: 'spec_meaningful',
      sourceFeatureRevision: 'features_rev',
      criteria: [
        {
          id: 'AC-001',
          featureId: null,
          moduleTitle: 'Transactions',
          sourceRequirementIds: [],
          title: 'Record a valid expense',
          givenText: 'The user is signed in.',
          whenText: 'A valid expense is submitted.',
          thenText: 'The transaction is saved.',
          additionalConditions: [],
          scenarioType: null,
        },
      ],
      generatedAt: NOW,
    },
    NOW,
  )
  const criterion = criteria.criteria[0]!
  const criteriaProposal: AcProposal = {
    id: 'prop_ac',
    projectId,
    target: 'ac',
    artifactId: '',
    baseRevision: criteria.revision,
    sourcePrdRevision: null,
    sourceFeatureRevision: null,
    instruction: 'Rename the criterion',
    assistantSummary: 'Renamed the criterion.',
    changes: [
      {
        kind: 'modify',
        criterionId: criterion.id,
        before: criterion,
        after: { ...criterion, title: 'Renamed by the assistant' },
        fieldChanges: [],
      },
    ],
    status: 'ready',
    createdAt: NOW,
  }

  return {
    ...base,
    projectAssistantState: migrateProjectAssistantConversations(
      projectId,
      { prd: [], ac: [], tasks: [], activeConversationIds: {} },
      'tasks',
    ),
    taskWorkspaceState: { ...build, proposals: [buildProposal] },
    acWorkspaceState: {
      ...criteria,
      conversations: criteria.conversations.map((conversation, index) =>
        index === 0 ? { ...conversation, proposals: [criteriaProposal] } : conversation,
      ),
    },
  }
}

/** Saves assistant state the way the server does: never any artifact content. */
function serverLikeProjectService(): ProjectService {
  const service = createMockProjectService()
  const save = service.saveProjectAssistantState.bind(service)
  vi.spyOn(service, 'saveProjectAssistantState').mockImplementation(async (request) => {
    const update = request.workspaceUpdate
    const current = await service.getProject({
      ownerId: request.ownerId,
      projectId: request.projectId,
    })
    if (update?.target === 'tasks' && current?.taskWorkspaceState) {
      return save({
        ...request,
        workspaceUpdate: {
          target: 'tasks',
          state: { ...current.taskWorkspaceState, proposals: update.state.proposals },
        },
      })
    }
    if (update?.target === 'ac' && current?.acWorkspaceState) {
      return save({
        ...request,
        workspaceUpdate: {
          target: 'ac',
          state: { ...current.acWorkspaceState, conversations: update.state.conversations },
        },
      })
    }
    return save(request)
  })
  return service
}

describe('applying a proposal from the assistant panel', () => {
  let root: Root
  let queryClient: QueryClient
  let assistant: ReturnType<typeof useProjectAssistant> | undefined
  const projectId = createSourceProjectFixtures(OWNER_ID)[0]!.id

  beforeEach(() => {
    window.localStorage.clear()
    clearMockProjectLibrary()
    assistant = undefined
    useSessionStore.getState().signInForTests(
      {
        id: OWNER_ID,
        displayName: 'Apply Owner',
        email: 'apply-owner@example.com',
        provider: 'google',
      },
      { onboardingStatus: 'completed' },
    )
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    root = createRoot(document.createElement('div'))
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    queryClient.clear()
    clearMockProjectLibrary()
    vi.restoreAllMocks()
  })

  async function mount(projectService: ProjectService) {
    seedMockProjectLibrary({ ownerId: OWNER_ID, projects: [seededProject()] })
    function Probe() {
      assistant = useProjectAssistant()
      return null
    }
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ProjectAssistantProvider projectId={projectId} projectService={projectService}>
            <Probe />
          </ProjectAssistantProvider>
        </QueryClientProvider>,
      )
    })
    await vi.waitFor(
      async () => {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 20))
        })
        expect(assistant?.project?.id).toBe(projectId)
      },
      { timeout: 4_000 },
    )
  }

  async function apply(proposalId: string) {
    await act(async () => {
      await assistant?.applyProposal(proposalId)
    })
  }

  const stored = (projectService: ProjectService) =>
    projectService.getProject({ ownerId: OWNER_ID, projectId })

  it('writes the Build plan before reporting the proposal as applied', async () => {
    const projectService = serverLikeProjectService()
    await mount(projectService)

    await apply('prop_build')

    const project = await stored(projectService)
    expect(project?.taskWorkspaceState?.tasks.map((task) => task.title)).toEqual([
      'Existing task',
      'Added by the assistant',
    ])
    expect(project?.taskWorkspaceState?.proposals.map((item) => item.status)).toEqual(['applied'])
  })

  it('writes the criteria before reporting the proposal as applied', async () => {
    const projectService = serverLikeProjectService()
    await mount(projectService)

    await apply('prop_ac')

    const project = await stored(projectService)
    expect(project?.acWorkspaceState?.criteria.map((item) => item.title)).toEqual([
      'Renamed by the assistant',
    ])
    expect(
      project?.acWorkspaceState?.conversations.flatMap((item) =>
        item.proposals.map((proposal) => proposal.status),
      ),
    ).toEqual(['applied'])
  })

  it('keeps the proposal open and says so when the artifact cannot be saved', async () => {
    const projectService = serverLikeProjectService()
    vi.spyOn(projectService, 'applyBuildProposal').mockRejectedValue(new Error('stale'))
    await mount(projectService)

    await apply('prop_build')

    const project = await stored(projectService)
    expect(project?.taskWorkspaceState?.tasks.map((task) => task.title)).toEqual(['Existing task'])
    expect(project?.taskWorkspaceState?.proposals.map((item) => item.status)).toEqual(['ready'])
    expect(assistant?.error?.message).toBe("Couldn't apply changes. The artifact was not modified.")
  })
})
