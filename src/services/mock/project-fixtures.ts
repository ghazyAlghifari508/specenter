import type { ProjectRecord } from '@/schemas/project'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'
import { ARTIFACT_DISPLAY_LABELS } from '@/lib/artifact-display'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

function isoAgo(baseMs: number, offsetMs: number): string {
  return new Date(baseMs - offsetMs).toISOString()
}

const FINTRACK_FEATURE_MODULES = [
  {
    id: 'module_accounts',
    title: 'Accounts',
    features: [
      {
        id: 'feat_sign_in',
        title: 'Sign in',
        description: 'Users sign in to a private workspace.',
      },
      {
        id: 'feat_profile',
        title: 'Manage profile',
        description: 'Users review and update profile details.',
      },
      {
        id: 'feat_account_settings',
        title: 'Manage account settings',
        description: 'Users maintain their account preferences.',
      },
    ],
  },
  {
    id: 'module_transactions',
    title: 'Transactions',
    features: [
      {
        id: 'feat_add_tx',
        title: 'Record transactions',
        description: 'Users record income and expenses.',
      },
      {
        id: 'feat_categories',
        title: 'Assign categories',
        description: 'Users organize transactions by category.',
      },
      {
        id: 'feat_tx_history',
        title: 'Review transaction history',
        description: 'Users review saved transactions.',
      },
    ],
  },
  {
    id: 'module_budgets',
    title: 'Budgets',
    features: [
      {
        id: 'feat_monthly_budget',
        title: 'Manage monthly budgets',
        description: 'Users review monthly budget progress.',
      },
      {
        id: 'feat_budget_limits',
        title: 'Set spending limits',
        description: 'Users configure limits by category.',
      },
      {
        id: 'feat_spending_summary',
        title: 'Review spending summaries',
        description: 'Users compare spending with targets.',
      },
    ],
  },
  {
    id: 'module_reports',
    title: 'Reports',
    features: [
      {
        id: 'feat_financial_overview',
        title: 'View financial overview',
        description: 'Users compare income and expenses.',
      },
      {
        id: 'feat_expense_reports',
        title: 'Review expense reports',
        description: 'Users inspect spending by category.',
      },
      {
        id: 'feat_export_data',
        title: 'Export financial data',
        description: 'Users export structured CSV reports.',
      },
    ],
  },
] as const

function createFintrackFeatureCanvasState(updatedAt: string): ProjectFeatureCanvasState {
  const rootId = 'project_fintrack'
  const nodes: ProjectFeatureCanvasState['nodes'] = [
    {
      id: rootId,
      kind: 'project',
      parentId: null,
      title: 'Fintrack',
      description: 'Personal finance workspace for tracking income, expenses, and budgets.',
      priority: null,
      order: 0,
    },
    ...FINTRACK_FEATURE_MODULES.flatMap((module, moduleOrder) => [
      {
        id: module.id,
        kind: 'module' as const,
        parentId: rootId,
        title: module.title,
        description: `${module.title} workflows for the Fintrack first release.`,
        priority: null,
        order: moduleOrder,
      },
      ...module.features.map((feature, featureOrder) => ({
        ...feature,
        kind: 'feature' as const,
        parentId: module.id,
        priority: 'must-have' as const,
        order: featureOrder,
      })),
    ]),
  ]

  return {
    projectId: 'proj_fintrack',
    hierarchyRevision: 'features_fintrack_seed_r1',
    discoveryRevision: 'discovery_fintrack_seed_r1',
    stackRevision: 'stack_fintrack_seed_r1',
    nodes,
    positions: {},
    hasInitialLayout: true,
    collapsedIds: [],
    scopeExclusions: [],
    updatedAt,
  }
}

/**
 * Generates the canonical 8 FigCraft Dashboard fixture projects (6 active, 2 archived)
 * for a given synthetic owner ID while keeping IDs stable across sessions.
 */
export function createSourceProjectFixtures(ownerId: string, nowMs = Date.now()): ProjectRecord[] {
  return [
    {
      id: 'proj_fintrack',
      ownerId,
      name: 'Fintrack',
      description:
        'Personal finance application for tracking daily expenses and managing monthly budgets.',
      lifecycle: 'active',
      planningStage: 'workspace',
      isDraft: false,
      createdAt: isoAgo(nowMs, 10 * DAY_MS),
      updatedAt: isoAgo(nowMs, 2 * HOUR_MS),
      archivedAt: null,
      mainPreview: {
        kind: 'prd',
        documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
        overviewHeading: '01. Product overview',
        secondaryHeading: '02. Core features',
        featureItems: [
          'Expense tracking',
          'Transaction history',
          'Monthly budgets',
          'Account settings',
        ],
      },
      featureCanvasState: createFintrackFeatureCanvasState(isoAgo(nowMs, 2 * HOUR_MS)),
      acceptancePreview: {
        code: 'AC-01',
        title: 'Record an expense',
        givenText: 'Authenticated user',
        whenText: 'Valid expense submitted',
        thenText: 'Expense is saved',
      },
      taskGraphPreview: {
        rootLabel: 'Foundation',
        leftLabel: 'Auth',
        rightLabel: 'Database',
        outcomeLabel: 'Expenses',
      },
    },
    {
      id: 'proj_campus_hub',
      ownerId,
      name: 'Campus Hub',
      description:
        'Student activity platform for campus events, organization directories, and event registration.',
      lifecycle: 'active',
      planningStage: 'workspace',
      isDraft: false,
      createdAt: isoAgo(nowMs, 9 * DAY_MS),
      updatedAt: isoAgo(nowMs, 5 * HOUR_MS),
      archivedAt: null,
      mainPreview: {
        kind: 'prd',
        documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
        overviewHeading: '01. Product overview',
        secondaryHeading: '02. Core features',
        featureItems: ['Student events', 'Org directories', 'Event registration', 'Announcements'],
      },
      acceptancePreview: {
        code: 'AC-02',
        title: 'Register for event',
        givenText: 'Active student session',
        whenText: 'Seat is available',
        thenText: 'Registration confirmed',
      },
      taskGraphPreview: {
        rootLabel: 'Core',
        leftLabel: 'Users',
        rightLabel: 'Orgs',
        outcomeLabel: 'Events',
      },
    },
    {
      id: 'proj_learnspace',
      ownerId,
      name: 'Learnspace',
      description:
        'Online learning platform for structured self-paced courses, lessons, and progress tracking.',
      lifecycle: 'active',
      planningStage: 'features',
      isDraft: false,
      createdAt: isoAgo(nowMs, 8 * DAY_MS),
      updatedAt: isoAgo(nowMs, 1 * DAY_MS),
      archivedAt: null,
      mainPreview: {
        kind: 'prd',
        documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
        overviewHeading: '01. Product overview',
        secondaryHeading: '02. Core features',
        featureItems: ['Course catalog', 'Video lessons', 'Learning progress', 'Quizzes'],
      },
      acceptancePreview: {
        code: 'AC-04',
        title: 'Complete a lesson',
        givenText: 'Enrolled learner',
        whenText: 'Lesson marked done',
        thenText: 'Progress updates',
      },
      taskGraphPreview: null,
    },
    {
      id: 'proj_shoplane',
      ownerId,
      name: 'Shoplane',
      description:
        'E-commerce web application with curated product discovery, cart persistence, and checkout.',
      lifecycle: 'active',
      planningStage: 'features',
      isDraft: true,
      createdAt: isoAgo(nowMs, 7 * DAY_MS),
      updatedAt: isoAgo(nowMs, 2 * DAY_MS),
      archivedAt: null,
      mainPreview: {
        kind: 'features',
        documentLabel: 'FEATURES',
        overviewHeading: '01. Storefront scope',
        secondaryHeading: '02. Planned modules',
        featureItems: ['Product catalog', 'Shopping cart', 'Checkout flow', 'Order summary'],
      },
      acceptancePreview: null,
      taskGraphPreview: null,
    },
    {
      id: 'proj_sprintboard',
      ownerId,
      name: 'Sprintboard',
      description:
        'Lightweight project management tool for organizing projects, tasks, and delivery milestones.',
      lifecycle: 'active',
      planningStage: 'workspace',
      isDraft: false,
      createdAt: isoAgo(nowMs, 6 * DAY_MS),
      updatedAt: isoAgo(nowMs, 3 * DAY_MS),
      archivedAt: null,
      mainPreview: {
        kind: 'prd',
        documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
        overviewHeading: '01. Product overview',
        secondaryHeading: '02. Core features',
        featureItems: ['Project workspaces', 'Task boards', 'Milestones', 'Status filters'],
      },
      acceptancePreview: null,
      taskGraphPreview: null,
    },
    {
      id: 'proj_booknest',
      ownerId,
      name: 'Booknest',
      description:
        'Personal reading tracker to organize book collections, reading lists, and chapter progress.',
      lifecycle: 'active',
      planningStage: 'discovery',
      isDraft: true,
      createdAt: isoAgo(nowMs, 5 * DAY_MS),
      updatedAt: isoAgo(nowMs, 4 * DAY_MS),
      archivedAt: null,
      mainPreview: {
        kind: 'brief',
        documentLabel: 'Initial project brief',
        guidanceText: 'Continue discovery to generate features and Spec',
      },
      acceptancePreview: null,
      taskGraphPreview: null,
    },
    {
      id: 'proj_pulseboard',
      ownerId,
      name: 'Pulseboard',
      description:
        'Internal release checklist and incident review tracker for small engineering teams.',
      lifecycle: 'archived',
      planningStage: 'workspace',
      isDraft: false,
      createdAt: isoAgo(nowMs, 14 * DAY_MS),
      updatedAt: isoAgo(nowMs, 6 * DAY_MS),
      archivedAt: isoAgo(nowMs, 6 * DAY_MS),
      mainPreview: {
        kind: 'prd',
        documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
        overviewHeading: '01. Product overview',
        secondaryHeading: '02. Core features',
        featureItems: ['Release logs', 'Checklist items', 'Incident notes', 'Export markdown'],
      },
      acceptancePreview: {
        code: 'AC-02',
        title: 'Publish release log',
        givenText: 'Completed checklist',
        whenText: 'Release is logged',
        thenText: 'Archive entry created',
      },
      taskGraphPreview: {
        rootLabel: 'Schema',
        leftLabel: 'Auth',
        rightLabel: 'Logs',
        outcomeLabel: 'Export',
      },
    },
    {
      id: 'proj_mealcraft',
      ownerId,
      name: 'Mealcraft',
      description:
        'Weekly meal planner with recipe collections, grocery list generation, and prep schedules.',
      lifecycle: 'archived',
      planningStage: 'workspace',
      isDraft: false,
      createdAt: isoAgo(nowMs, 16 * DAY_MS),
      updatedAt: isoAgo(nowMs, 8 * DAY_MS),
      archivedAt: isoAgo(nowMs, 8 * DAY_MS),
      mainPreview: {
        kind: 'prd',
        documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
        overviewHeading: '01. Product overview',
        secondaryHeading: '02. Core features',
        featureItems: ['Weekly planner', 'Recipe cards', 'Grocery lists', 'Prep steps'],
      },
      acceptancePreview: {
        code: 'AC-01',
        title: 'Generate grocery list',
        givenText: 'Selected weekly meals',
        whenText: 'List is generated',
        thenText: 'Ingredients grouped',
      },
      taskGraphPreview: null,
    },
  ]
}
