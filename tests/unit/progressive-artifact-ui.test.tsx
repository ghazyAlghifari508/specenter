// @vitest-environment jsdom
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { act, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  AcGenerationView,
  BuildGenerationView,
  DesignGenerationView,
  SpecGenerationView,
} from '@/features/generation/components/generation-progress'
import type { DesignProvisionalDocument } from '@/features/design/domain/generation/provisional-design'
import type { GenerationTargetOperation } from '@/features/generation/generation-manager'
import { validateAndBuildBuildPlan } from '@/features/tasks/domain/generation/build-plan'
import type { BuildProvisionalDocument } from '@/features/tasks/domain/generation/provisional-plan'
import type { SpecProvisionalDocument } from '@/features/prd/domain/generation/provisional-document'
import { createSourceProjectFixtures } from '@/services/mock/project-fixtures'
import type { AcceptanceCriteriaGenerationResult } from '@/schemas/prd'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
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
  target: GenerationTargetOperation['target'],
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
  it('renders validated provisional criteria read-only', async () => {
    await renderInRouter(
      <AcGenerationView
        project={project}
        operation={operation('ac', { ac: { result: acProvisional } })}
      />,
    )
    expect(container.querySelector('article h3')?.textContent).toContain('Record a transaction')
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

  it('renders the Build map skeleton with node silhouettes and Bézier connectors', async () => {
    await renderInRouter(
      <BuildGenerationView project={project} operation={operation('tasks')} view="canvas" />,
    )
    expect(container.querySelector('[data-testid="build-skeleton-map"]')).not.toBeNull()
    expect(
      container.querySelectorAll('[data-testid="build-skeleton-node"]').length,
    ).toBeGreaterThan(0)
    const edges = container.querySelectorAll('[data-testid="build-skeleton-edge"]')
    expect(edges.length).toBeGreaterThan(0)
    expect(edges[0]?.getAttribute('d')).toContain('C ')
  })

  it('renders validated provisional Design screens in a fully sandboxed frame', async () => {
    const designProvisional: DesignProvisionalDocument = {
      screens: [
        {
          id: 'ds_garden_dashboard',
          name: 'Garden dashboard',
          description: 'See plots at a glance.',
          featureIds: [],
          acceptanceCriterionIds: [],
          screenType: 'application',
          viewport: { width: 1280, height: 800 },
          html: '<!DOCTYPE html><html><body><h1>Garden dashboard</h1></body></html>',
          device: 'desktop',
          createdAt: '2026-12-25T00:00:00.000Z',
          updatedAt: '2026-12-25T00:00:00.000Z',
        },
      ],
      totalScreens: 2,
      completedScreens: 1,
      updatedAt: '2026-12-25T00:00:00.000Z',
    }
    await renderInRouter(
      <DesignGenerationView
        project={project}
        operation={operation('design', {
          design: {
            frames: [{ id: 'ds_garden_dashboard', name: 'Garden dashboard' }],
            provisional: designProvisional,
          },
        })}
      />,
    )
    expect(container.querySelector('[data-testid="design-provisional-workspace"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="design-skeleton-frame"]')).toBeNull()

    const iframe = container.querySelector<HTMLIFrameElement>('[data-testid="design-frame-iframe"]')
    expect(iframe).not.toBeNull()
    const sandbox = iframe?.getAttribute('sandbox') ?? ''
    expect(sandbox).toBe('')
    expect(sandbox).not.toContain('allow-same-origin')
    expect(sandbox).not.toContain('allow-scripts')
    expect(iframe?.getAttribute('srcdoc')).toContain('Garden dashboard')
    // Generated markup stays inside the iframe and never enters the app DOM.
    expect(container.querySelector('h1')?.textContent).not.toBe('Garden dashboard')
    // Provisional frames are read-only until canonical acceptance.
    expect(container.querySelector('[data-editing="true"]')).toBeNull()
    expect(container.querySelector('[contenteditable="true"]')).toBeNull()
    expect(container.querySelector('textarea')).toBeNull()
  })

  it('shows the Design skeleton canvas until a validated screen is available', async () => {
    await renderInRouter(<DesignGenerationView project={project} operation={operation('design')} />)
    expect(container.querySelector('[data-testid="design-generation-canvas"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="design-provisional-workspace"]')).toBeNull()
  })
})

type SpecSection = SpecProvisionalDocument['sections'][number]

function section(heading: string, text: string): SpecSection {
  return { heading, level: 2, featureRefs: [], blocks: [{ kind: 'paragraph', text }] }
}

function specOperation(
  sections: SpecSection[],
  overrides: Partial<GenerationTargetOperation> = {},
): GenerationTargetOperation {
  return {
    ...operation(
      'prd',
      sections.length > 0
        ? {
            prd: {
              provisional: {
                title: 'Ledger',
                sections,
                updatedAt: '2026-12-25T00:00:00.000Z',
              },
            },
          }
        : undefined,
    ),
    ...overrides,
  }
}

describe('streaming documents', () => {
  /** One router for the whole test: updates must reach the mounted view. */
  async function mountSpec(initial: GenerationTargetOperation) {
    let update: (next: GenerationTargetOperation) => void = () => undefined
    function Host() {
      const [current, setCurrent] = useState(initial)
      update = setCurrent
      return <SpecGenerationView project={project} operation={current} />
    }
    await renderInRouter(<Host />)
    return (next: GenerationTargetOperation) => act(async () => update(next))
  }

  const scroller = () =>
    container.querySelector<HTMLElement>('[data-testid="prd-editor-scroll-region"]')
  const headings = () => Array.from(container.querySelectorAll<HTMLElement>('.ProseMirror h2'))
  const outline = () =>
    Array.from(container.querySelectorAll('nav[aria-label="On this page"] button')).map(
      (button) => button.textContent,
    )

  it('keeps one scroll container and one outline from the first placeholder to a stopped draft', async () => {
    const update = await mountSpec(specOperation([], { status: 'preparing' }))
    const region = scroller()
    expect(region).not.toBeNull()
    expect(container.querySelector('[data-testid="document-generation-skeleton"]')).not.toBeNull()

    await update(specOperation([section('Overview', 'A shared ledger.')]))
    expect(scroller()).toBe(region)
    expect(container.querySelector('[data-testid="document-generation-skeleton"]')).toBeNull()
    expect(outline()).toEqual(['Overview'])

    await update(
      specOperation([section('Overview', 'A shared ledger.')], {
        status: 'cancelled',
        error: 'Generation stopped.',
      }),
    )
    expect(scroller()).toBe(region)
    expect(outline()).toEqual(['Overview'])
    expect(container.querySelector('.ProseMirror')?.textContent).toContain('A shared ledger.')
  })

  it('updates only the content that changed and never duplicates a section', async () => {
    const overview = section('Overview', 'A shared ledger.')
    const update = await mountSpec(specOperation([overview, section('Budgets', 'Teams set')]))
    const [firstHeading, secondHeading] = headings()
    const firstParagraph = container.querySelector('.ProseMirror p')

    await update(
      specOperation([
        overview,
        section('Budgets', 'Teams set a monthly limit.'),
        section('Reports', 'Export'),
      ]),
    )
    expect(headings().map((heading) => heading.textContent)).toEqual([
      'Overview',
      'Budgets',
      'Reports',
    ])
    expect(headings()[0]).toBe(firstHeading)
    expect(headings()[1]).toBe(secondHeading)
    expect(container.querySelector('.ProseMirror p')).toBe(firstParagraph)
    expect(container.querySelector('.ProseMirror')?.textContent).toContain(
      'Teams set a monthly limit.',
    )
    expect(outline()).toEqual(['Overview', 'Budgets', 'Reports'])
  })

  it('keeps the chosen section selected while later sections arrive', async () => {
    const overview = section('Overview', 'A shared ledger.')
    const budgets = section('Budgets', 'Teams set a monthly limit.')
    const update = await mountSpec(specOperation([overview, budgets]))
    const selected = () => container.querySelector('nav button[aria-current="location"]')
    await act(async () => {
      container.querySelector<HTMLButtonElement>('nav[aria-label="On this page"] button')?.click()
    })
    expect(selected()?.textContent).toBe('Overview')

    await update(specOperation([overview, budgets, section('Reports', 'Export')]))
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
    expect(selected()?.textContent).toBe('Overview')

    // The reader takes over again.
    scroller()?.dispatchEvent(new Event('wheel'))
    scroller()?.dispatchEvent(new Event('scroll'))
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
    expect(selected()?.textContent).toBe('Reports')
  })

  it('offers no second set of generation controls above the artifact', async () => {
    await mountSpec(specOperation([section('Overview', 'A shared ledger.')]))
    const names = Array.from(container.querySelectorAll('button')).map(
      (button) => button.getAttribute('aria-label') ?? button.textContent,
    )
    expect(names.filter((name) => /cancel|stop/i.test(name ?? ''))).toEqual([])
    expect(container.textContent).not.toMatch(/provisional/i)
  })

  it('explains an interrupted draft beside the document and offers the right recovery', async () => {
    const update = await mountSpec(
      specOperation([section('Overview', 'A shared ledger.')], {
        status: 'failed',
        failureKind: 'generation',
        error: 'The AI provider is unavailable.',
      }),
    )
    const notice = () => container.querySelector('[data-testid="generation-draft-notice"]')
    expect(notice()?.textContent).toContain('The AI provider is unavailable.')
    expect(notice()?.textContent).toMatch(/not saved/i)
    expect(notice()?.querySelector('button')?.textContent).toBe('Retry')
    expect(container.querySelector('[data-testid="generation-in-place-error"]')).toBeNull()

    await update(
      specOperation([section('Overview', 'A shared ledger.')], {
        status: 'failed',
        failureKind: 'save-failed',
        error: 'Storage is unavailable.',
      }),
    )
    expect(notice()?.querySelector('button')?.textContent).toBe('Retry saving')

    await update(specOperation([section('Overview', 'A shared ledger.')]))
    expect(notice()).toBeNull()
  })

  it('shows the recovery panel in the same layout when nothing was written', async () => {
    await mountSpec(specOperation([], { status: 'failed', error: 'The request timed out.' }))
    expect(scroller()).not.toBeNull()
    expect(container.querySelector('[data-testid="generation-in-place-error"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="document-generation-skeleton"]')).toBeNull()
  })

  it('lists generated AC document sections around the criteria as they arrive', async () => {
    const paragraph = (text: string) => ({ kind: 'paragraph' as const, text })
    await renderInRouter(
      <AcGenerationView
        project={project}
        operation={operation('ac', {
          ac: {
            result: {
              ...acProvisional,
              document: {
                scope: [paragraph('Covers the ledger.')],
                glossary: null,
                calculationReference: null,
                confirmedDecisions: null,
                nonFunctional: [],
                definitionOfDone: [paragraph('All criteria pass.')],
              },
            },
          },
        })}
      />,
    )
    const headings = Array.from(container.querySelectorAll('article h2')).map(
      (heading) => heading.textContent,
    )
    expect(headings).toEqual(['Scope', '1. Project-wide', 'Definition of Done'])
    expect(outline().at(0)).toBe('Scope')
    expect(outline().at(-1)).toBe('Definition of Done')
    expect(container.querySelector('article')?.textContent).toContain('All criteria pass.')
  })

  it('keeps an interrupted AC draft readable with its outline', async () => {
    await renderInRouter(
      <AcGenerationView
        project={project}
        operation={{
          ...operation('ac', { ac: { result: acProvisional } }),
          status: 'cancelled',
          error: 'Generation stopped.',
        }}
      />,
    )
    expect(container.querySelector('article')?.textContent).toContain('The transaction is saved.')
    expect(outline()).toEqual(['Project-wide'])
    expect(container.querySelector('[data-testid="generation-draft-notice"]')).not.toBeNull()
  })
})
