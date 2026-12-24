// @vitest-environment jsdom
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  AcGenerationView,
  BuildGenerationView,
} from '@/features/generation/components/generation-progress'
import type { GenerationTargetOperation } from '@/features/generation/generation-manager'
import { validateAndBuildBuildPlan } from '@/features/tasks/domain/generation/build-plan'
import type { BuildProvisionalDocument } from '@/features/tasks/domain/generation/provisional-plan'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
})

async function renderInRouter(element: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <>{element}</> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await act(async () => {
    root.render(<RouterProvider router={router} />)
  })
}

const projectFixture = createSourceProjectFixtures('owner_test')[0]
if (!projectFixture) throw new Error('Expected a project fixture.')
const project = projectFixture

function operation(
  target: 'ac' | 'tasks',
  progress?: GenerationTargetOperation['progress'],
): GenerationTargetOperation {
  return {
    projectId: project.id,
    target,
    operationId: 'op_progressive_1',
    status: 'generating',
    startedAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
    ...(progress ? { progress } : {}),
  }
}

const acProvisional: AcceptanceCriteriaGenerationResult = {
  operationId: 'op_progressive_1',
  projectId: project.id,
  projectName: project.name,
  sourcePrdRevision: 'prd_rev_1',
  sourceMeaningfulPrdRevision: 'prd_meaningful_1',
  sourceFeatureRevision: 'hier_1',
  criteria: [
    {
      id: 'AC-001',
      displayId: 'AC-001',
      featureId: null,
      moduleTitle: 'Project-wide',
      sourceRequirementIds: [],
      title: 'Record a transaction',
      criterionKind: 'scenario',
      statement: null,
      givenText: 'The ledger is open.',
      whenText: 'The user records a transaction.',
      thenText: 'The transaction is saved.',
      additionalConditions: [],
      scenarioType: 'happy-path',
      order: 0,
    },
  ],
  document: null,
  generatedAt: '2026-12-25T00:00:00.000Z',
}

describe('progressive artifact previews', () => {
  it('renders validated provisional criteria read-only with an explicit caption', async () => {
    await renderInRouter(
      <AcGenerationView
        project={project}
        operation={operation('ac', { ac: { result: acProvisional } })}
      />,
    )
    expect(container.textContent).toContain('Provisional preview')
    expect(container.textContent).toContain('1 validated criterion')
    expect(container.textContent).toContain('saved only after validation')
    expect(container.textContent).toContain('AC-001 Record a transaction')
    expect(container.textContent).toContain('The transaction is saved.')
    expect(container.querySelector('[data-testid="document-generation-skeleton"]')).toBeNull()
    // Provisional criteria are not editable until canonical acceptance.
    expect(container.querySelector('textarea')).toBeNull()
    expect(container.querySelector('[contenteditable="true"]')).toBeNull()
    expect(container.querySelector('input[type="checkbox"]')).toBeNull()
  })

  it('shows the AC skeleton until a validated criterion is available', async () => {
    await renderInRouter(<AcGenerationView project={project} operation={operation('ac')} />)
    expect(container.querySelector('[data-testid="document-generation-skeleton"]')).not.toBeNull()
    expect(container.textContent).not.toContain('Provisional preview')
  })

  it('renders validated provisional Build phases and tasks read-only', async () => {
    const built = validateAndBuildBuildPlan(
      {
        summary: 'Build the ledger in one phase.',
        phases: [{ key: 'foundation', title: 'Foundation' }],
        tasks: [
          {
            key: 'setup',
            phaseKey: 'foundation',
            title: 'Initialize the application',
            objective: 'Create the application shell and baseline configuration.',
            implementationScope: ['Configure the application shell.'],
            verificationRequirements: ['Verify the application starts.'],
            featureIds: [],
            subfeatureIds: [],
            requirementIds: [],
            criterionIds: [],
            designScreenIds: [],
            dependsOn: [],
          },
        ],
      },
      {
        projectId: project.id,
        featureNodes: [],
        requirements: [],
        criteria: [],
        designScreens: [],
      },
      '2026-12-25T00:00:00.000Z',
    )
    if (!built.ok) throw new Error(built.errors.join(' '))
    const provisional: BuildProvisionalDocument = {
      summary: built.plan.summary,
      phases: built.plan.phases,
      tasks: built.plan.tasks,
      updatedAt: '2026-12-25T00:00:00.000Z',
    }
    await renderInRouter(
      <BuildGenerationView
        project={project}
        operation={operation('tasks', { tasks: { provisional } })}
        view="phases"
      />,
    )
    const region = container.querySelector('[data-testid="build-provisional-phases"]')
    expect(region).not.toBeNull()
    expect(container.textContent).toContain('Provisional preview')
    expect(container.textContent).toContain('1 validated task')
    expect(container.textContent).toContain('saved only after validation')
    expect(region?.textContent).toContain('Foundation')
    expect(region?.textContent).toContain('T-001')
    expect(region?.textContent).toContain('Initialize the application')
    expect(container.querySelector('[data-testid="build-skeleton-phases"]')).toBeNull()
    // No checkboxes or editable controls exist on the provisional plan.
    expect(container.querySelector('input[type="checkbox"]')).toBeNull()
    expect(container.querySelector('[contenteditable="true"]')).toBeNull()
  })

  it('shows the Build phases skeleton until a validated task is available', async () => {
    await renderInRouter(
      <BuildGenerationView project={project} operation={operation('tasks')} view="phases" />,
    )
    expect(container.querySelector('[data-testid="build-skeleton-phases"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="build-provisional-phases"]')).toBeNull()
  })
})
