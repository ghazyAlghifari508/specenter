import type {
  FeatureHierarchyNode,
  FeaturePriority,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectRecord } from '@/schemas/project'
import type {
  ProjectTechStackDraft,
  StackCategoryDefinition,
  TechnologyDefinition,
} from '@/schemas/tech-stack'

/**
 * Focused PRD generation fixtures: one project per confirmed capability set
 * (fullstack booking, frontend-only game with local storage, static portfolio,
 * external-API client, finance workspace) plus a project that already owns a
 * stored PRD. They exist to validate adaptive structure and contextual content,
 * not to be production seed data.
 */

const CATEGORY_NAMES: Record<string, string> = {
  frontend: 'Frontend',
  framework: 'Framework',
  'backend-framework': 'Backend framework',
  'backend-runtime': 'Backend runtime',
  database: 'Database',
  orm: 'ORM',
  styling: 'Styling',
  'local-storage': 'Local storage',
  'backend-service': 'Backend service',
  authentication: 'Authentication',
  deployment: 'Deployment',
}

interface SelectionSpec {
  categoryId: string
  technologyId: string
  rationale?: string
}

export interface CanvasModuleSpec {
  title: string
  description?: string
  features: Array<{
    id?: string
    title: string
    description?: string
    priority?: FeaturePriority
    subfeatures?: Array<{ title: string; description?: string }>
  }>
}

export interface PrdFixture {
  project: ProjectRecord
  canvas: ProjectFeatureCanvasState
}

let idCounter = 0

function nextId(prefix: string): string {
  idCounter += 1
  return `${prefix}_${idCounter}`
}

export function buildCanvas(
  projectId: string,
  projectTitle: string,
  projectDescription: string,
  modules: readonly CanvasModuleSpec[],
): ProjectFeatureCanvasState {
  const rootId = `${projectId}_root`
  const nodes: FeatureHierarchyNode[] = [
    {
      id: rootId,
      kind: 'project',
      parentId: null,
      title: projectTitle,
      description: projectDescription,
      priority: null,
      order: 0,
    },
  ]
  modules.forEach((module, moduleOrder) => {
    const moduleId = nextId('module')
    nodes.push({
      id: moduleId,
      kind: 'module',
      parentId: rootId,
      title: module.title,
      description: module.description ?? '',
      priority: null,
      order: moduleOrder,
    })
    module.features.forEach((feature, featureOrder) => {
      const featureId = feature.id ?? nextId('feature')
      nodes.push({
        id: featureId,
        kind: 'feature',
        parentId: moduleId,
        title: feature.title,
        description: feature.description ?? '',
        priority: feature.priority ?? null,
        order: featureOrder,
      })
      ;(feature.subfeatures ?? []).forEach((subfeature, subfeatureOrder) => {
        nodes.push({
          id: nextId('subfeature'),
          kind: 'subfeature',
          parentId: featureId,
          title: subfeature.title,
          description: subfeature.description ?? '',
          priority: null,
          order: subfeatureOrder,
        })
      })
    })
  })
  return {
    projectId,
    hierarchyRevision: `${projectId}_hierarchy_r1`,
    discoveryRevision: `${projectId}_discovery_r1`,
    stackRevision: `${projectId}_stack_r1`,
    nodes,
    positions: {},
    hasInitialLayout: true,
    collapsedIds: [],
    scopeExclusions: [],
    updatedAt: '2026-12-07T00:00:00.000Z',
  }
}

export function buildStackDraft(
  projectId: string,
  selections: readonly SelectionSpec[],
  customTechnologies: Record<string, TechnologyDefinition> = {},
): ProjectTechStackDraft {
  const categoryIds = Array.from(new Set(selections.map((selection) => selection.categoryId)))
  const categories: StackCategoryDefinition[] = categoryIds.map((categoryId) => ({
    id: categoryId,
    name: CATEGORY_NAMES[categoryId] ?? categoryId,
    description: `${CATEGORY_NAMES[categoryId] ?? categoryId} selection`,
    required: true,
    isCustom: false,
  }))
  return {
    projectId,
    discoveryRevision: `${projectId}_discovery_r1`,
    stackRevision: `${projectId}_stack_r1`,
    categories,
    baseline: null,
    selections: selections.map((selection) => ({
      categoryId: selection.categoryId,
      technologyId: selection.technologyId,
      recommendationStatus: 'recommended' as const,
      rationale: selection.rationale ?? '',
    })),
    customTechnologies,
    compatibility: {
      stackRevision: `${projectId}_stack_r1`,
      status: 'compatible',
      issues: [],
    },
    updatedAt: '2026-12-07T00:00:00.000Z',
  }
}

export function customTechnology(
  id: string,
  name: string,
  categoryId: string,
  shortDescription: string,
): TechnologyDefinition {
  return {
    id,
    name,
    categoryId,
    shortDescription,
    ecosystem: 'custom',
    isCustom: true,
    aliases: [],
  }
}

export function discoveryItem(
  questionId: string,
  sectionTitle: string,
  prompt: string,
  displayValue: string,
): ConfirmedDiscoveryContext['items'][number] {
  return {
    questionId,
    code: questionId,
    sectionTitle,
    prompt,
    displayValue,
    rawAnswer: {
      questionId,
      selectedIds: [],
      otherSelected: true,
      otherText: displayValue,
      customItems: [],
      freeText: displayValue,
      uncertain: false,
      optionalDeclined: false,
    },
  }
}

export function buildProject(
  overrides: Partial<ProjectRecord> & { id: string; name: string; description: string },
): ProjectRecord {
  return {
    ownerId: 'user_fixture',
    lifecycle: 'active',
    planningStage: 'workspace',
    isDraft: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-07T00:00:00.000Z',
    archivedAt: null,
    mainPreview: { kind: 'prd', documentLabel: 'PRD' },
    acceptancePreview: null,
    taskGraphPreview: null,
    ...overrides,
  }
}

/** Fixture A — multitenant padel booking platform (fullstack, relational). */
export function padelBookingFixture(): PrdFixture {
  const project = buildProject({
    id: 'proj_courtbook',
    name: 'CourtBook',
    description: 'Padel court booking for independent venue operators.',
    confirmedDiscovery: {
      projectId: 'proj_courtbook',
      projectName: 'CourtBook',
      ideaText:
        'A padel court booking platform that lets customers reserve courts online and venue operators manage their own venues.',
      categoryKey: 'appointments',
      analysisSummary: 'Court availability, guest reservations, and manual payment verification.',
      items: [
        discoveryItem(
          'BL01',
          'Project basics',
          'Who are you building this for, and what problem do they face?',
          'Independent padel venue operators and the players booking their courts.',
        ),
        discoveryItem(
          'BL03',
          'Project basics',
          'What is the main outcome your app should deliver?',
          'Replace manual court scheduling with a dependable online reservation flow.',
        ),
        discoveryItem(
          'BOOKING-AVAILABILITY',
          'Booking rules',
          'How should the platform handle conflicting reservations?',
          'The system must prevent overlapping active bookings for the same court and time interval.',
        ),
        discoveryItem(
          'BOOKING-GUEST',
          'Booking rules',
          'Do customers need an account to book?',
          'Customers must be able to reserve an available court without creating an account.',
        ),
        discoveryItem(
          'BOOKING-PAYMENT',
          'Payments',
          'How are booking payments verified?',
          'Venue owners manually verify payment before confirming a reservation.',
        ),
        discoveryItem(
          'TENANCY',
          'Access control',
          'How should venue data be isolated?',
          'Venue administrators must only access records belonging to their authorized business.',
        ),
        discoveryItem(
          'OPS-OUT-OF-SCOPE',
          'Scope',
          'Which capabilities are excluded from the first release?',
          'Automated payment gateway settlement is excluded from the first release.',
        ),
      ],
      resolvedConflictIds: [],
      confirmedAt: '2026-12-05T00:00:00.000Z',
    },
    techStackDraft: buildStackDraft(
      'proj_courtbook',
      [
        { categoryId: 'frontend', technologyId: 'react', rationale: 'Customer booking interface.' },
        {
          categoryId: 'backend-framework',
          technologyId: 'fastapi',
          rationale: 'Validates booking requests and applies the availability rules.',
        },
        {
          categoryId: 'database',
          technologyId: 'postgresql',
          rationale: 'Relational venue, court, and booking records.',
        },
        {
          categoryId: 'authentication',
          technologyId: 'auth0',
          rationale: 'Sign-in for venue administrators.',
        },
      ],
      {
        auth0: customTechnology('auth0', 'Auth0', 'authentication', 'Hosted identity provider'),
      },
    ),
  })

  const canvas = buildCanvas(
    'proj_courtbook',
    'CourtBook',
    'Booking platform for independent padel venues.',
    [
      {
        title: 'Venue management',
        description: 'Venue operators manage their own venues and courts.',
        features: [
          {
            id: 'feat_manage_venues',
            title: 'Manage venues',
            description:
              'Each venue belongs to one operator and contains its own courts. Venue administrators only access their own venue records.',
            priority: 'must-have',
            subfeatures: [
              { title: 'Enter venue name and address' },
              { title: 'Set venue opening hours' },
            ],
          },
          {
            id: 'feat_manage_courts',
            title: 'Manage courts',
            description: 'Each court belongs to one venue and has a confirmed surface type.',
            priority: 'must-have',
            subfeatures: [{ title: 'Enter court name and surface type' }],
          },
        ],
      },
      {
        title: 'Bookings',
        description: 'Customers reserve courts and venue owners confirm payment.',
        features: [
          {
            id: 'feat_book_court',
            title: 'Book a court',
            description:
              'Customers can reserve a court without creating an account. The system must prevent overlapping active bookings for the same court and time interval.',
            priority: 'must-have',
            subfeatures: [
              { title: 'Select an available court' },
              { title: 'Choose a date, start time, and playing duration' },
              { title: 'Enter customer name and WhatsApp number' },
            ],
          },
          {
            id: 'feat_verify_payment',
            title: 'Verify payment manually',
            description:
              'Venue owners review the pending booking and confirm the reservation once the transfer is verified.',
            priority: 'must-have',
          },
        ],
      },
    ],
  )

  return { project, canvas }
}

/** Fixture B — frontend-only space exploration game persisting to localStorage. */
export function spaceGameFixture(): PrdFixture {
  const project = buildProject({
    id: 'proj_stellar_drift',
    name: 'Stellar Drift',
    description: 'A browser-based 3D space exploration game.',
    confirmedDiscovery: {
      projectId: 'proj_stellar_drift',
      projectName: 'Stellar Drift',
      ideaText:
        'A browser-based 3D space exploration game where players fly a spacecraft through open space and explore planets.',
      categoryKey: 'generic',
      analysisSummary: 'Free-flight exploration in the browser with local progress.',
      items: [
        discoveryItem(
          'BL01',
          'Project basics',
          'Who are you building this for, and what problem do they face?',
          'Players who want a quick browser exploration game they can start without installing anything.',
        ),
        discoveryItem(
          'BL03',
          'Project basics',
          'What is the main outcome your app should deliver?',
          'Let players explore an open space environment and keep their progress between sessions.',
        ),
        discoveryItem(
          'GAME-INPUT',
          'Controls',
          'Which input methods should the game support?',
          'The game must support keyboard and mouse input on desktop and touch controls on mobile browsers.',
        ),
        discoveryItem(
          'GAME-PERSISTENCE',
          'Progress',
          'What should happen to progress after a refresh?',
          'Confirmed player state must remain available after refreshing the browser.',
        ),
      ],
      resolvedConflictIds: [],
      confirmedAt: '2026-12-05T00:00:00.000Z',
    },
    techStackDraft: buildStackDraft(
      'proj_stellar_drift',
      [
        { categoryId: 'frontend', technologyId: 'react', rationale: 'HUD and interface layers.' },
        {
          categoryId: 'framework',
          technologyId: 'tanstack-start',
          rationale: 'Application shell and routing for the game.',
        },
        {
          categoryId: 'local-storage',
          technologyId: 'browser-localstorage',
          rationale: 'Keeps progress on the player device without a server.',
        },
      ],
      {
        'browser-localstorage': customTechnology(
          'browser-localstorage',
          'Browser localStorage',
          'local-storage',
          'Browser key-value storage that keeps serialized state on the device',
        ),
      },
    ),
  })

  const canvas = buildCanvas(
    'proj_stellar_drift',
    'Stellar Drift',
    'Browser-based 3D space exploration game.',
    [
      {
        title: 'Exploration',
        description: 'Open space traversal and planet discovery.',
        features: [
          {
            id: 'feat_explore_space',
            title: 'Explore open space',
            description:
              'Players fly freely through the generated space environment and approach planets to discover them.',
            priority: 'must-have',
            subfeatures: [{ title: 'Approach a planet' }, { title: 'Collect a discovered planet' }],
          },
        ],
      },
      {
        title: 'Spacecraft controls',
        description: 'Direct flight controls for the spacecraft.',
        features: [
          {
            id: 'feat_control_ship',
            title: 'Control spacecraft',
            description:
              'Players steer the spacecraft with the confirmed keyboard, mouse, and touch inputs.',
            priority: 'must-have',
            subfeatures: [{ title: 'Set movement direction' }, { title: 'Adjust flight speed' }],
          },
        ],
      },
      {
        title: 'Interface and navigation',
        description: 'Heads-up display for flight information.',
        features: [
          {
            id: 'feat_hud',
            title: 'View navigation HUD',
            description:
              'Players read speed, position, and nearby planet information from the heads-up display.',
            priority: 'should-have',
            subfeatures: [
              { title: 'Display speed indicator' },
              { title: 'Display position coordinates' },
            ],
          },
        ],
      },
      {
        title: 'Progress',
        description: 'Local persistence of the player session.',
        features: [
          {
            id: 'feat_save_progress',
            title: 'Save and restore progress',
            description:
              'Confirmed player state is stored locally and restored the next time the game opens.',
            priority: 'must-have',
            subfeatures: [
              { title: 'Restore last ship position and rotation' },
              { title: 'Restore seen planets' },
            ],
          },
        ],
      },
    ],
  )

  return { project, canvas }
}

/** Fixture C — static personal portfolio without persistence. */
export function staticPortfolioFixture(): PrdFixture {
  const project = buildProject({
    id: 'proj_portfolio',
    name: 'Ada Portfolio',
    description: 'A static personal portfolio site.',
    confirmedDiscovery: {
      projectId: 'proj_portfolio',
      projectName: 'Ada Portfolio',
      ideaText: 'A single-page portfolio that presents my work to recruiters and clients.',
      categoryKey: 'generic',
      analysisSummary: 'Static presentation of personal work and contact details.',
      items: [
        discoveryItem(
          'BL01',
          'Project basics',
          'Who are you building this for, and what problem do they face?',
          'Recruiters and prospective clients who need to evaluate my work quickly.',
        ),
        discoveryItem(
          'BL03',
          'Project basics',
          'What is the main outcome your app should deliver?',
          'Present my projects clearly and make it easy to start a conversation.',
        ),
        discoveryItem(
          'PORTFOLIO-CONTACT',
          'Contact',
          'How should visitors get in touch?',
          'The confirmed contact method is a mailto link; no contact form backend is required.',
        ),
      ],
      resolvedConflictIds: [],
      confirmedAt: '2026-12-05T00:00:00.000Z',
    },
    techStackDraft: buildStackDraft('proj_portfolio', [
      { categoryId: 'frontend', technologyId: 'react', rationale: 'Component-based presentation.' },
      {
        categoryId: 'framework',
        technologyId: 'nextjs',
        rationale: 'Chosen for routing and rendering; the site stays static.',
      },
      {
        categoryId: 'styling',
        technologyId: 'tailwindcss',
        rationale: 'Responsive layout utilities.',
      },
    ]),
  })

  const canvas = buildCanvas('proj_portfolio', 'Ada Portfolio', 'Static personal portfolio.', [
    {
      title: 'Introduction',
      features: [
        {
          id: 'feat_intro',
          title: 'Present personal introduction',
          description:
            'Visitors read a short professional introduction and can reach the contact details.',
          priority: 'must-have',
        },
      ],
    },
    {
      title: 'Project showcase',
      features: [
        {
          id: 'feat_showcase',
          title: 'Showcase projects',
          description: 'Visitors browse project summaries and open a project detail view.',
          priority: 'must-have',
          subfeatures: [{ title: 'List project summaries' }, { title: 'Present project details' }],
        },
      ],
    },
    {
      title: 'Contact',
      features: [
        {
          id: 'feat_contact',
          title: 'Provide contact details',
          description: 'Visitors start an email using the confirmed contact link.',
          priority: 'should-have',
        },
      ],
    },
  ])

  return { project, canvas }
}

/** Fixture D — frontend application consuming an existing external API. */
export function externalApiFixture(): PrdFixture {
  const project = buildProject({
    id: 'proj_weatherboard',
    name: 'WeatherBoard',
    description: 'A frontend weather dashboard that consumes an existing public API.',
    confirmedDiscovery: {
      projectId: 'proj_weatherboard',
      projectName: 'WeatherBoard',
      ideaText:
        'A browser dashboard that shows current conditions and a short forecast from an existing weather API.',
      categoryKey: 'generic',
      analysisSummary: 'Client-side dashboard fed by one confirmed external API.',
      items: [
        discoveryItem(
          'BL01',
          'Project basics',
          'Who are you building this for, and what problem do they face?',
          'Commuters who want to check the weather before leaving.',
        ),
        discoveryItem(
          'BL03',
          'Project basics',
          'What is the main outcome your app should deliver?',
          'Show the current conditions and forecast for a searched location.',
        ),
        discoveryItem(
          'API-CONTRACT',
          'Integrations',
          'Which external service provides the data?',
          'The dashboard must call the confirmed weather API and handle loading and error responses.',
        ),
      ],
      resolvedConflictIds: [],
      confirmedAt: '2026-12-05T00:00:00.000Z',
    },
    techStackDraft: buildStackDraft(
      'proj_weatherboard',
      [
        { categoryId: 'frontend', technologyId: 'react', rationale: 'Dashboard interface.' },
        {
          categoryId: 'backend-service',
          technologyId: 'weather-api',
          rationale: 'Confirmed external data source.',
        },
      ],
      {
        'weather-api': customTechnology(
          'weather-api',
          'Weather API',
          'backend-service',
          'External REST weather service',
        ),
      },
    ),
  })

  const canvas = buildCanvas('proj_weatherboard', 'WeatherBoard', 'Weather dashboard client.', [
    {
      title: 'Location',
      features: [
        {
          id: 'feat_search_location',
          title: 'Search a location',
          description: 'Visitors search for a city and select the confirmed result.',
          priority: 'must-have',
          subfeatures: [{ title: 'Enter a city name' }],
        },
      ],
    },
    {
      title: 'Weather',
      features: [
        {
          id: 'feat_current_conditions',
          title: 'View current conditions',
          description:
            'Visitors read the current temperature, wind, and condition for the selected location.',
          priority: 'must-have',
        },
        {
          id: 'feat_forecast',
          title: 'Show the forecast',
          description:
            'Visitors review the confirmed forecast range returned by the external service.',
          priority: 'should-have',
        },
      ],
    },
  ])

  return { project, canvas }
}

/** Fixture E — Fintrack finance workspace with the reported feature set. */
export function fintrackFixture(): PrdFixture {
  const project = buildProject({
    id: 'proj_fintrack_fixture',
    name: 'Fintrack',
    description: 'Personal finance workspace for tracking income, expenses, and budgets.',
    confirmedDiscovery: {
      projectId: 'proj_fintrack_fixture',
      projectName: 'Fintrack',
      ideaText: 'A personal finance app for recording income and expenses and reviewing spending.',
      categoryKey: 'finance-fintrack',
      analysisSummary: 'Private personal finance records without bank connections.',
      items: [
        discoveryItem(
          'BL01',
          'Project basics',
          'Who are you building this for, and what problem do they face?',
          'People who want a private record of their income and spending.',
        ),
        discoveryItem(
          'BL03',
          'Project basics',
          'What is the main outcome your app should deliver?',
          'Make daily transaction recording and monthly review straightforward.',
        ),
        discoveryItem(
          'FIN-RECURRING-TRANSACTIONS',
          'Recurring activity',
          'Should recurring transactions be supported?',
          'No recurring transactions in the first release.',
        ),
        discoveryItem(
          'FIN-VALIDATION',
          'Transaction rules',
          'What rules apply to a transaction?',
          'A transaction must include an amount greater than zero, a category, and a transaction date.',
        ),
      ],
      resolvedConflictIds: [],
      confirmedAt: '2026-12-05T00:00:00.000Z',
    },
    techStackDraft: buildStackDraft('proj_fintrack_fixture', [
      {
        categoryId: 'frontend',
        technologyId: 'react',
        rationale: 'Financial workspace interface.',
      },
      {
        categoryId: 'framework',
        technologyId: 'tanstack-start',
        rationale: 'Routing and application shell.',
      },
      {
        categoryId: 'database',
        technologyId: 'postgresql',
        rationale: 'Relational financial records.',
      },
      { categoryId: 'orm', technologyId: 'drizzle', rationale: 'Typed SQL access.' },
    ]),
  })

  const canvas = buildCanvas('proj_fintrack_fixture', 'Fintrack', 'Personal finance workspace.', [
    {
      title: 'Accounts',
      features: [
        {
          id: 'feat_sign_in',
          title: 'Sign in',
          description: 'Users sign in to their private financial workspace.',
          priority: 'must-have',
        },
        {
          id: 'feat_profile',
          title: 'Manage profile',
          description: 'Users update their display name and workspace preferences.',
          priority: 'should-have',
        },
      ],
    },
    {
      title: 'Transactions',
      features: [
        {
          id: 'feat_record_transactions',
          title: 'Record transactions',
          description:
            'Users record an income or expense entry with its amount, category, and date.',
          priority: 'must-have',
          subfeatures: [
            { title: 'Enter amount' },
            { title: 'Select category' },
            { title: 'Choose transaction date' },
          ],
        },
        {
          id: 'feat_transaction_history',
          title: 'Review transaction history',
          description:
            'Users browse the transactions they already recorded and open a single entry to check its details.',
          priority: 'must-have',
        },
        {
          id: 'feat_recurring_transactions',
          title: 'Recurring transactions',
          description: 'Users schedule transactions that repeat automatically.',
          priority: 'optional',
        },
      ],
    },
    {
      title: 'Budgets',
      features: [
        {
          id: 'feat_budget_limits',
          title: 'Set spending limits',
          description: 'Users configure a monthly spending limit for the categories they choose.',
          priority: 'should-have',
        },
        {
          id: 'feat_spending_summary',
          title: 'Review spending summaries',
          description:
            'Users compare their recorded spending with the configured limits for the month.',
          priority: 'should-have',
        },
      ],
    },
    {
      title: 'Reports',
      features: [
        {
          id: 'feat_financial_overview',
          title: 'View financial overview',
          description: 'Users compare total income against total expenses for a chosen period.',
          priority: 'should-have',
        },
        {
          id: 'feat_expense_reports',
          title: 'Review expense reports',
          description:
            'Users inspect recorded expenses grouped by category for the selected period.',
          priority: 'should-have',
        },
      ],
    },
  ])

  return { project, canvas }
}
