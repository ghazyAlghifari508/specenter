import { describe, expect, it } from 'vitest'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectRecord } from '@/schemas/project'
import { createMockPrdGenerationService } from '@/services/mock/prd-generation'

function createCanvasState(): ProjectFeatureCanvasState {
  return {
    projectId: 'proj_data_architecture',
    hierarchyRevision: 'hierarchy_r1',
    discoveryRevision: 'discovery_r1',
    stackRevision: 'stack_r1',
    nodes: [
      {
        id: 'root',
        kind: 'project',
        parentId: null,
        title: 'LedgerLeaf',
        description: 'Personal finance tools for recording income and expenses.',
        priority: null,
        order: 0,
      },
      {
        id: 'transactions',
        kind: 'module',
        parentId: 'root',
        title: 'Transactions',
        description: 'Record and review money movements.',
        priority: null,
        order: 0,
      },
      {
        id: 'add_transaction',
        kind: 'feature',
        parentId: 'transactions',
        title: 'Add transaction',
        description: '',
        priority: 'must-have',
        order: 0,
      },
      {
        id: 'amount',
        kind: 'subfeature',
        parentId: 'add_transaction',
        title: 'Enter amount',
        description: '',
        priority: null,
        order: 0,
      },
      {
        id: 'category',
        kind: 'subfeature',
        parentId: 'add_transaction',
        title: 'Select category',
        description: '',
        priority: null,
        order: 1,
      },
      {
        id: 'categories',
        kind: 'feature',
        parentId: 'transactions',
        title: 'Categories',
        description: '',
        priority: 'should-have',
        order: 1,
      },
    ],
    positions: {},
    hasInitialLayout: true,
    collapsedIds: [],
    updatedAt: '2026-12-05T00:00:00.000Z',
  }
}

function createProject(
  categories: Array<{ id: string; name: string }>,
  selections: Array<{ categoryId: string; technologyId: string; rationale: string }>,
  overrides: Partial<ProjectRecord> = {},
): ProjectRecord {
  return {
    id: 'proj_data_architecture',
    name: 'LedgerLeaf',
    description: 'Personal finance tools for recording income and expenses.',
    techStackDraft: {
      categories,
      selections: selections.map((selection) => ({
        ...selection,
        recommendationStatus: 'recommended',
      })),
      customTechnologies: {},
    },
    ...overrides,
  } as unknown as ProjectRecord
}

async function generate(project: ProjectRecord, canvasState = createCanvasState()) {
  const result = await createMockPrdGenerationService().generateInitialPrd({
    project,
    canvasState,
    delayMs: 0,
  })
  return result
}

function financeCanvasWithRecurringFeature(): ProjectFeatureCanvasState {
  const canvas = createCanvasState()
  return {
    ...canvas,
    nodes: [
      ...canvas.nodes,
      {
        id: 'recurring_transactions',
        kind: 'feature',
        parentId: 'transactions',
        title: 'Recurring transactions',
        description: 'Create transactions on a schedule.',
        priority: 'optional',
        order: 2,
      },
    ],
  }
}

function padelCanvas(): ProjectFeatureCanvasState {
  return {
    projectId: 'proj_data_architecture',
    hierarchyRevision: 'hierarchy_padel_r1',
    discoveryRevision: 'discovery_padel_r1',
    stackRevision: 'stack_padel_r1',
    nodes: [
      {
        id: 'root',
        kind: 'project',
        parentId: null,
        title: 'CourtBook',
        description: 'Padel court booking for independent venue operators.',
        priority: null,
        order: 0,
      },
      {
        id: 'venue_ops',
        kind: 'module',
        parentId: 'root',
        title: 'Venue operations',
        description: 'Venue operators manage their courts and reservations.',
        priority: null,
        order: 0,
      },
      {
        id: 'venues',
        kind: 'feature',
        parentId: 'venue_ops',
        title: 'Manage venues and courts',
        description: 'Each venue belongs to one operator and contains its own courts.',
        priority: 'must-have',
        order: 0,
      },
      {
        id: 'bookings',
        kind: 'feature',
        parentId: 'venue_ops',
        title: 'Book a court',
        description:
          'Customers can reserve a court without creating an account. Reject overlapping reservations for the same court.',
        priority: 'must-have',
        order: 1,
      },
      {
        id: 'court',
        kind: 'subfeature',
        parentId: 'bookings',
        title: 'Select an available court',
        description: '',
        priority: null,
        order: 0,
      },
      {
        id: 'time',
        kind: 'subfeature',
        parentId: 'bookings',
        title: 'Choose a date, start time, and playing duration',
        description: '',
        priority: null,
        order: 1,
      },
      {
        id: 'guest',
        kind: 'subfeature',
        parentId: 'bookings',
        title: 'Enter customer name and WhatsApp number',
        description: '',
        priority: null,
        order: 2,
      },
      {
        id: 'payment',
        kind: 'feature',
        parentId: 'venue_ops',
        title: 'Verify payment manually',
        description: 'Venue operators verify payment before confirming a booking.',
        priority: 'should-have',
        order: 2,
      },
    ],
    positions: {},
    hasInitialLayout: true,
    collapsedIds: [],
    updatedAt: '2026-12-05T00:00:00.000Z',
  }
}

function discoveryItem(options: {
  questionId: string
  sectionTitle: string
  prompt: string
  displayValue: string
}): NonNullable<ProjectRecord['confirmedDiscovery']>['items'][number] {
  return {
    ...options,
    code: options.questionId,
    rawAnswer: {
      questionId: options.questionId,
      selectedIds: [],
      otherSelected: true,
      otherText: options.displayValue,
      customItems: [],
      freeText: options.displayValue,
      uncertain: false,
      optionalDeclined: false,
    },
  }
}

function financeDiscovery(overrides?: {
  recurringDecision?: string
}): NonNullable<ProjectRecord['confirmedDiscovery']> {
  return {
    projectId: 'proj_data_architecture',
    projectName: 'LedgerLeaf',
    ideaText: 'A personal finance app for university students to record income and expenses.',
    categoryKey: 'finance-fintrack',
    analysisSummary: 'Focused discovery around student budgeting and expense records.',
    items: [
      discoveryItem({
        questionId: 'BL01',
        sectionTitle: 'Project basics',
        prompt: 'Who is the product for and what problem do they face?',
        displayValue:
          'University students who have irregular income and fragmented spending records.',
      }),
      discoveryItem({
        questionId: 'BL03',
        sectionTitle: 'Project basics',
        prompt: 'What outcome should the app deliver?',
        displayValue: 'Make daily transaction recording easier.',
      }),
      discoveryItem({
        questionId: 'FIN-RECURRING-TRANSACTIONS',
        sectionTitle: 'Recurring activity',
        prompt: 'Should recurring transactions be supported?',
        displayValue:
          overrides?.recurringDecision ?? 'No recurring transactions in the first release.',
      }),
    ],
    resolvedConflictIds: ['feature_recurring_transactions'],
    confirmedAt: '2026-12-05T00:00:00.000Z',
  }
}

describe('PRD architecture and data contract generation', () => {
  it('uses selected relational technology and feature-derived data candidates', async () => {
    const result = await generate(
      createProject(
        [
          { id: 'frontend', name: 'Frontend' },
          { id: 'database', name: 'Database' },
        ],
        [
          { categoryId: 'frontend', technologyId: 'react', rationale: 'Confirmed web client.' },
          { categoryId: 'database', technologyId: 'postgresql', rationale: 'Relational records.' },
        ],
      ),
    )

    const sections = new Map(result.sections.map((section) => [section.id, section.content]))

    expect(sections.get('sec_architecture')).toContain(
      '| Database | PostgreSQL | Relational records. |',
    )
    expect(sections.get('sec_architecture')).toContain(
      'PostgreSQL database is selected, but no application API or backend is confirmed',
    )
    expect(sections.get('sec_database')).toContain('erDiagram')
    expect(sections.get('sec_database')).toContain('TRANSACTIONS')
    expect(sections.get('sec_database')).toContain('| id | UUID | Primary key |')
    expect(sections.get('sec_database')).toContain(
      '| amount | DECIMAL(12,2) | Required; greater than zero |',
    )
    expect(sections.get('sec_database')).toContain('amount')
    expect(sections.get('sec_database')).toContain('CATEGORIES ||--o{ TRANSACTIONS')
    expect(sections.get('sec_database')).not.toContain('unknown')
    expect(sections.get('sec_database')).not.toContain('(candidate)')
  })

  it('uses collections and a data flow diagram for a document database', async () => {
    const result = await generate(
      createProject(
        [{ id: 'database', name: 'Database' }],
        [
          {
            categoryId: 'database',
            technologyId: 'mongodb',
            rationale: 'Confirmed document storage.',
          },
        ],
      ),
    )

    const sections = new Map(result.sections.map((section) => [section.id, section.content]))

    expect(sections.get('sec_database')).toContain('transactions')
    expect(sections.get('sec_database')).toContain('MongoDB')
    expect(sections.get('sec_database')).toContain('flowchart LR')
    expect(sections.get('sec_database')).toContain('amount: decimal')
    expect(sections.get('sec_database')).not.toContain('unknown')
    expect(sections.get('sec_database')).not.toContain('CREATE TABLE')
  })

  it('does not add a database layer to a confirmed frontend-only stack', async () => {
    const result = await generate(
      createProject(
        [
          { id: 'frontend', name: 'Frontend' },
          { id: 'framework', name: 'Framework' },
        ],
        [
          { categoryId: 'frontend', technologyId: 'react', rationale: 'Confirmed client.' },
          {
            categoryId: 'framework',
            technologyId: 'nextjs',
            rationale: 'Confirmed application framework.',
          },
        ],
      ),
    )

    const sections = new Map(result.sections.map((section) => [section.id, section.content]))

    expect(sections.get('sec_architecture')).toContain('| Frontend | React |')
    expect(sections.get('sec_architecture')).toContain('| Framework | Next.js |')
    expect(sections.get('sec_architecture')).not.toContain('Database:')
    expect(sections.get('sec_database')).toContain('No separate database category is confirmed')
    expect(sections.get('sec_database')).toContain('Browser storage')
  })

  it('builds contextual finance requirements and applies a resolved Discovery exclusion', async () => {
    const project = createProject(
      [
        { id: 'frontend', name: 'Frontend' },
        { id: 'database', name: 'Database' },
      ],
      [
        { categoryId: 'frontend', technologyId: 'react', rationale: 'Student web app.' },
        { categoryId: 'database', technologyId: 'postgresql', rationale: 'Relational records.' },
      ],
      { confirmedDiscovery: financeDiscovery() },
    )
    const result = await generate(project, financeCanvasWithRecurringFeature())
    const sections = new Map(result.sections.map((section) => [section.id, section.content]))
    const coreFeatures = sections.get('sec_core_features') ?? ''
    const flow = sections.get('sec_user_flow') ?? ''

    expect(result.sections).toHaveLength(8)
    expect(coreFeatures).toContain('### 4.1 Add transaction')
    expect(coreFeatures).not.toContain('(Must have)')
    expect(coreFeatures).not.toContain('### 4.3 Recurring transactions')
    expect(coreFeatures).toContain(
      'Recurring transaction support is excluded from the first release.',
    )
    expect(sections.get('sec_overview')).not.toContain('Project basics:')
    expect(sections.get('sec_overview')).toContain(
      'University students have irregular income and fragmented spending records.',
    )
    expect(sections.get('sec_overview')).toContain(
      'The first release aims to make daily transaction recording easier.',
    )
    expect(sections.get('sec_overview')).not.toContain('focuses on making')
    expect(sections.get('sec_overview')).not.toContain(
      'record income and expenses to record income and expenses',
    )
    expect(sections.get('sec_goals')).not.toContain('Focused discovery around')
    expect(flow).toContain('Valid transaction details?')
    expect(flow).toContain('Retain the form values and show validation errors')
    expect(flow).not.toContain('Open feature area')
    expect(result.featureTraceability).toContainEqual(
      expect.objectContaining({ featureId: 'recurring_transactions', priority: 'optional' }),
    )
  })

  it('generates a padel booking model and guest flow without unrelated finance fixtures', async () => {
    const project = createProject(
      [
        { id: 'frontend', name: 'Frontend' },
        { id: 'backend-framework', name: 'Backend framework' },
        { id: 'database', name: 'Database' },
      ],
      [
        { categoryId: 'frontend', technologyId: 'react', rationale: 'Customer booking UI.' },
        {
          categoryId: 'backend-framework',
          technologyId: 'fastify',
          rationale: 'Booking request validation and updates.',
        },
        { categoryId: 'database', technologyId: 'postgresql', rationale: 'Venue records.' },
      ],
      {
        id: 'proj_data_architecture',
        name: 'CourtBook',
        description: 'Padel court booking for independent venue operators.',
        confirmedDiscovery: {
          projectId: 'proj_data_architecture',
          projectName: 'CourtBook',
          ideaText: 'A padel court booking platform for venue operators and customers.',
          categoryKey: 'appointments',
          analysisSummary: 'Court availability and guest reservations.',
          items: [
            discoveryItem({
              questionId: 'BOOKING-PAYMENTS',
              sectionTitle: 'Payments',
              prompt: 'How are booking payments verified?',
              displayValue: 'Venue owners manually verify payment before confirming a reservation.',
            }),
          ],
          resolvedConflictIds: [],
          confirmedAt: '2026-12-05T00:00:00.000Z',
        },
      },
    )
    const result = await generate(project, padelCanvas())
    const sections = new Map(result.sections.map((section) => [section.id, section.content]))
    const database = sections.get('sec_database') ?? ''
    const flow = sections.get('sec_user_flow') ?? ''
    const architecture = sections.get('sec_architecture') ?? ''

    expect(database).toContain('TENANTS ||--o{ VENUES')
    expect(database).toContain('VENUES ||--o{ COURTS')
    expect(database).toContain('COURTS ||--o{ BOOKINGS')
    expect(database).toContain('customer_whatsapp')
    expect(database).toContain('start_time')
    expect(database).not.toContain('budgets')
    expect(database).not.toContain('transactions')
    expect(flow).toContain('Customers can book without creating an account')
    expect(flow).toContain('Reject overlapping reservations')
    expect(flow).toContain('Venue owner verifies payment')
    expect(architecture).toContain('Client interface')
    expect(architecture).toContain('API')
    expect(architecture).toContain('Domain services')
    expect(architecture).not.toContain('React --> Tailwind')
  })

  it('proposes real feature directories and preserves their tree formatting', async () => {
    const result = await generate(
      createProject(
        [{ id: 'frontend', name: 'Frontend' }],
        [{ categoryId: 'frontend', technologyId: 'react', rationale: 'Confirmed web client.' }],
      ),
    )
    const architecture = result.sections.find(
      (section) => section.id === 'sec_architecture',
    )?.content

    expect(architecture).toContain('src/\n├── app/')
    expect(architecture).toContain('│   ├── add-transaction/')
    expect(architecture).toContain('│   └── categories/')
    expect(architecture).not.toContain('<feature-area>')
  })
})
