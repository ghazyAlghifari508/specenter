import type { DiscoveryCategoryKey, DiscoveryQuestion } from '@/schemas/discovery'

export interface IdeaSuggestionPill {
  id: DiscoveryCategoryKey
  label: string
  description: string
}

export const IDEA_SUGGESTIONS: readonly IdeaSuggestionPill[] = [
  {
    id: 'finance-fintrack',
    label: 'Personal finance tracker',
    description:
      'I want to build a personal finance web application where users can track daily expenses, categorize transactions, set monthly budgets, and view spending reports.',
  },
  {
    id: 'learning',
    label: 'Online learning platform',
    description:
      'I want to build an online learning platform where instructors can publish structured courses, learners can track lesson progress, take quizzes, and earn certificates.',
  },
  {
    id: 'ecommerce',
    label: 'E-commerce application',
    description:
      'I want to build an e-commerce web application where customers can browse collections, manage a shopping cart, apply promotional codes, and track order deliveries.',
  },
  {
    id: 'project-management',
    label: 'Project management tool',
    description:
      'I want to build a collaborative project management workspace where teams can organize tasks, assign milestones, track sprint status, and share weekly updates.',
  },
]

export const FINTRACK_QUESTIONS: DiscoveryQuestion[] = [
  {
    id: 'DQ01',
    code: 'DQ01',
    sectionTitle: 'Primary focus',
    prompt: 'What would you like Fintrack to focus on?',
    helperText: 'Select one primary focus.',
    type: 'single-choice',
    presentation: 'illustrated',
    required: true,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    options: [
      {
        id: 'personal-expense-tracking',
        label: 'Personal expense tracking',
        illustration: 'expense-tracking',
      },
      {
        id: 'budget-management',
        label: 'Budget management',
        illustration: 'budget-management',
      },
      {
        id: 'expense-tracking-and-budgeting',
        label: 'Expense tracking and budgeting',
        illustration: 'expense-and-budget',
      },
      {
        id: 'complete-finance-dashboard',
        label: 'A complete finance dashboard',
        illustration: 'finance-dashboard',
      },
    ],
  },
  {
    id: 'DQ02',
    code: 'DQ02',
    sectionTitle: 'Target users',
    prompt: 'Who will use Fintrack?',
    helperText: 'Select all that apply.',
    type: 'multiple-choice',
    presentation: 'rows',
    required: true,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: true,
    allowNothingElse: false,
    options: [
      { id: 'individuals', label: 'Individuals' },
      { id: 'families', label: 'Families' },
      { id: 'freelancers', label: 'Freelancers' },
      { id: 'small-businesses', label: 'Small businesses' },
    ],
  },
  {
    id: 'DQ03',
    code: 'DQ03',
    sectionTitle: 'Core features',
    prompt: 'Which features should be included in the first version?',
    helperText: 'Select all that apply.',
    type: 'multiple-choice',
    presentation: 'checklist',
    required: true,
    allowOther: false,
    allowAddFeature: true,
    allowNotSureYet: false,
    allowNothingElse: false,
    options: [
      { id: 'record-income-and-expenses', label: 'Record income and expenses' },
      { id: 'categorize-transactions', label: 'Categorize transactions' },
      { id: 'set-monthly-budgets', label: 'Set monthly budgets' },
      { id: 'view-spending-reports', label: 'View spending reports' },
      { id: 'track-recurring-expenses', label: 'Track recurring expenses' },
      { id: 'export-transaction-records', label: 'Export transaction records' },
    ],
  },
  {
    id: 'DQ04',
    code: 'DQ04',
    sectionTitle: 'Record management',
    prompt: 'How should users manage their financial records?',
    helperText: 'Select one option.',
    type: 'single-choice',
    presentation: 'rows',
    required: true,
    allowOther: true,
    allowNotSureYet: true,
    allowAddFeature: false,
    allowNothingElse: false,
    options: [
      {
        id: 'private-records',
        label: 'Each user manages their own private records',
        illustration: 'private-records',
      },
      {
        id: 'shared-family-records',
        label: 'Users can share records with family members',
        illustration: 'shared-family',
      },
      {
        id: 'personal-and-shared-records',
        label: 'Users can manage both personal and shared records',
        illustration: 'both-records',
      },
    ],
  },
  {
    id: 'DQ05',
    code: 'DQ05',
    sectionTitle: 'First version priorities',
    prompt: 'What matters most for the first version of Fintrack?',
    helperText: 'Select all that apply.',
    type: 'multiple-choice',
    presentation: 'chips',
    required: true,
    allowOther: true,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: false,
    options: [
      { id: 'simple-and-easy-interface', label: 'Simple and easy-to-use interface' },
      { id: 'fast-expense-recording', label: 'Fast expense recording' },
      { id: 'detailed-financial-reports', label: 'Detailed financial reports' },
      { id: 'mobile-friendly-experience', label: 'Mobile-friendly experience' },
      { id: 'data-privacy', label: 'Data privacy' },
    ],
  },
  {
    id: 'DQ06',
    code: 'DQ06',
    sectionTitle: 'Additional notes',
    prompt: 'Is there anything else Fintrack should support?',
    helperText: 'Optional.',
    type: 'free-text',
    presentation: 'rows',
    required: false,
    allowOther: false,
    allowAddFeature: false,
    allowNotSureYet: false,
    allowNothingElse: true,
    placeholder:
      'Add currencies, recurring rules, export formats, or constraints you want in v1...',
    options: [],
  },
]

function buildGenericQuestions(appName: string, domain: DiscoveryCategoryKey): DiscoveryQuestion[] {
  if (domain === 'learning') {
    return [
      {
        id: 'DQ01',
        code: 'DQ01',
        sectionTitle: 'Primary focus',
        prompt: `What would you like ${appName} to focus on first?`,
        helperText: 'Select one primary focus.',
        type: 'single-choice',
        presentation: 'rows',
        required: true,
        allowOther: true,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [
          { id: 'self-paced-courses', label: 'Self-paced structured courses' },
          { id: 'cohort-workshops', label: 'Cohort-based live workshops' },
          { id: 'interactive-assessments', label: 'Interactive skill assessments' },
          { id: 'full-learning-portal', label: 'Complete learning and creator portal' },
        ],
      },
      {
        id: 'DQ02',
        code: 'DQ02',
        sectionTitle: 'Target users',
        prompt: `Who will use ${appName}?`,
        helperText: 'Select all that apply.',
        type: 'multiple-choice',
        presentation: 'rows',
        required: true,
        allowOther: true,
        allowAddFeature: false,
        allowNotSureYet: true,
        allowNothingElse: false,
        options: [
          { id: 'independent-learners', label: 'Independent learners' },
          { id: 'course-instructors', label: 'Instructors and course creators' },
          { id: 'company-teams', label: 'Company training teams' },
          { id: 'students', label: 'Students and bootcamps' },
        ],
      },
      {
        id: 'DQ03',
        code: 'DQ03',
        sectionTitle: 'Core features',
        prompt: 'Which features should be included in the first version?',
        helperText: 'Select all that apply.',
        type: 'multiple-choice',
        presentation: 'checklist',
        required: true,
        allowOther: false,
        allowAddFeature: true,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [
          { id: 'course-curriculum', label: 'Course curriculum builder' },
          { id: 'lesson-progress', label: 'Lesson completion progress tracking' },
          { id: 'quizzes-checks', label: 'Quizzes and knowledge checks' },
          { id: 'completion-certificates', label: 'Completion certificates' },
        ],
      },
      {
        id: 'DQ04',
        code: 'DQ04',
        sectionTitle: 'Workspace model',
        prompt: 'How should course access and roles be organized?',
        helperText: 'Select one option.',
        type: 'single-choice',
        presentation: 'rows',
        required: true,
        allowOther: true,
        allowAddFeature: false,
        allowNotSureYet: true,
        allowNothingElse: false,
        options: [
          { id: 'individual-accounts', label: 'Individual learner accounts with self-enrollment' },
          { id: 'instructor-cohorts', label: 'Instructor-managed cohorts and invitations' },
          { id: 'organization-seats', label: 'Team workspaces with shared seat licensing' },
        ],
      },
      {
        id: 'DQ05',
        code: 'DQ05',
        sectionTitle: 'First version priorities',
        prompt: `What matters most for the first version of ${appName}?`,
        helperText: 'Select all that apply.',
        type: 'multiple-choice',
        presentation: 'chips',
        required: true,
        allowOther: true,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [
          { id: 'clear-navigation', label: 'Simple course navigation' },
          { id: 'fast-authoring', label: 'Fast lesson authoring' },
          { id: 'progress-visibility', label: 'Clear learner progress insights' },
          { id: 'mobile-friendly', label: 'Mobile-friendly experience' },
        ],
      },
      {
        id: 'DQ06',
        code: 'DQ06',
        sectionTitle: 'Additional notes',
        prompt: `Is there anything else ${appName} should support?`,
        helperText: 'Optional.',
        type: 'free-text',
        presentation: 'rows',
        required: false,
        allowOther: false,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: true,
        placeholder: 'Mention video hosting, pricing tiers, discussions, or constraints...',
        options: [],
      },
    ]
  }

  if (domain === 'ecommerce') {
    return [
      {
        id: 'DQ01',
        code: 'DQ01',
        sectionTitle: 'Primary focus',
        prompt: `What would you like ${appName} to focus on first?`,
        helperText: 'Select one primary focus.',
        type: 'single-choice',
        presentation: 'rows',
        required: true,
        allowOther: true,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [
          { id: 'direct-storefront', label: 'Direct-to-consumer storefront and checkout' },
          { id: 'catalog-discovery', label: 'Searchable catalog and product collections' },
          { id: 'subscription-commerce', label: 'Recurring orders and subscriptions' },
          { id: 'marketplace-portal', label: 'Storefront plus seller management portal' },
        ],
      },
      {
        id: 'DQ02',
        code: 'DQ02',
        sectionTitle: 'Target users',
        prompt: `Who will use ${appName}?`,
        helperText: 'Select all that apply.',
        type: 'multiple-choice',
        presentation: 'rows',
        required: true,
        allowOther: true,
        allowAddFeature: false,
        allowNotSureYet: true,
        allowNothingElse: false,
        options: [
          { id: 'retail-shoppers', label: 'Retail shoppers' },
          { id: 'repeat-subscribers', label: 'Repeat members and subscribers' },
          { id: 'store-operators', label: 'Store owners and merchandisers' },
          { id: 'wholesale-buyers', label: 'Wholesale buyers' },
        ],
      },
      {
        id: 'DQ03',
        code: 'DQ03',
        sectionTitle: 'Core features',
        prompt: 'Which features should be included in the first version?',
        helperText: 'Select all that apply.',
        type: 'multiple-choice',
        presentation: 'checklist',
        required: true,
        allowOther: false,
        allowAddFeature: true,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [
          { id: 'product-collections', label: 'Product catalog and collection filters' },
          { id: 'cart-checkout', label: 'Shopping cart and checkout flow' },
          { id: 'promo-codes', label: 'Promotional codes and discounts' },
          { id: 'order-tracking', label: 'Order history and delivery tracking' },
        ],
      },
      {
        id: 'DQ04',
        code: 'DQ04',
        sectionTitle: 'Store operations',
        prompt: 'How should catalog and order management work?',
        helperText: 'Select one option.',
        type: 'single-choice',
        presentation: 'rows',
        required: true,
        allowOther: true,
        allowAddFeature: false,
        allowNotSureYet: true,
        allowNothingElse: false,
        options: [
          { id: 'single-store-admin', label: 'Single brand team manages inventory and orders' },
          {
            id: 'multi-staff-ops',
            label: 'Store staff with separate catalog and fulfillment roles',
          },
          { id: 'headless-sync', label: 'Synced with external inventory or payment providers' },
        ],
      },
      {
        id: 'DQ05',
        code: 'DQ05',
        sectionTitle: 'First version priorities',
        prompt: `What matters most for the first version of ${appName}?`,
        helperText: 'Select all that apply.',
        type: 'multiple-choice',
        presentation: 'chips',
        required: true,
        allowOther: true,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: false,
        options: [
          { id: 'fast-checkout', label: 'Fast checkout conversion' },
          { id: 'responsive-catalog', label: 'Mobile-friendly storefront' },
          { id: 'reliable-order-state', label: 'Accurate inventory and order states' },
          { id: 'easy-merchandising', label: 'Easy catalog management' },
        ],
      },
      {
        id: 'DQ06',
        code: 'DQ06',
        sectionTitle: 'Additional notes',
        prompt: `Is there anything else ${appName} should support?`,
        helperText: 'Optional.',
        type: 'free-text',
        presentation: 'rows',
        required: false,
        allowOther: false,
        allowAddFeature: false,
        allowNotSureYet: false,
        allowNothingElse: true,
        placeholder: 'Mention shipping zones, digital goods, currencies, or integrations...',
        options: [],
      },
    ]
  }

  return [
    {
      id: 'DQ01',
      code: 'DQ01',
      sectionTitle: 'Primary focus',
      prompt: `What is the main focus for ${appName}?`,
      helperText: 'Select one primary focus.',
      type: 'single-choice',
      presentation: 'rows',
      required: true,
      allowOther: true,
      allowAddFeature: false,
      allowNotSureYet: false,
      allowNothingElse: false,
      options: [
        { id: 'core-workflow', label: 'Streamlining one core user workflow end-to-end' },
        { id: 'team-collaboration', label: 'Collaborative workspaces and shared tracking' },
        { id: 'insights-reporting', label: 'Dashboards, visibility, and reporting' },
        { id: 'complete-mvp', label: 'A focused end-to-end first release' },
      ],
    },
    {
      id: 'DQ02',
      code: 'DQ02',
      sectionTitle: 'Target users',
      prompt: `Who will use ${appName}?`,
      helperText: 'Select all that apply.',
      type: 'multiple-choice',
      presentation: 'rows',
      required: true,
      allowOther: true,
      allowAddFeature: false,
      allowNotSureYet: true,
      allowNothingElse: false,
      options: [
        { id: 'individuals', label: 'Individual users' },
        { id: 'small-teams', label: 'Small collaborative teams' },
        { id: 'operators-admins', label: 'Workspace administrators' },
        { id: 'external-clients', label: 'External clients or guests' },
      ],
    },
    {
      id: 'DQ03',
      code: 'DQ03',
      sectionTitle: 'Core features',
      prompt: 'Which capabilities belong in the first version?',
      helperText: 'Select all that apply.',
      type: 'multiple-choice',
      presentation: 'checklist',
      required: true,
      allowOther: false,
      allowAddFeature: true,
      allowNotSureYet: false,
      allowNothingElse: false,
      options: [
        { id: 'accounts-and-workspace', label: 'User accounts and workspace setup' },
        { id: 'create-and-organize', label: 'Create, edit, and organize core items' },
        { id: 'status-and-tracking', label: 'Progress tracking and status updates' },
        { id: 'search-and-filters', label: 'Search, filtering, and saved views' },
      ],
    },
    {
      id: 'DQ04',
      code: 'DQ04',
      sectionTitle: 'Collaboration model',
      prompt: 'How should users manage access and data?',
      helperText: 'Select one option.',
      type: 'single-choice',
      presentation: 'rows',
      required: true,
      allowOther: true,
      allowAddFeature: false,
      allowNotSureYet: true,
      allowNothingElse: false,
      options: [
        { id: 'personal-workspace', label: 'Each user manages their own private workspace' },
        { id: 'shared-team-workspace', label: 'Members collaborate inside shared workspaces' },
        { id: 'role-based-access', label: 'Both personal and shared role-based views' },
      ],
    },
    {
      id: 'DQ05',
      code: 'DQ05',
      sectionTitle: 'First version priorities',
      prompt: `What matters most for the first version of ${appName}?`,
      helperText: 'Select all that apply.',
      type: 'multiple-choice',
      presentation: 'chips',
      required: true,
      allowOther: true,
      allowAddFeature: false,
      allowNotSureYet: false,
      allowNothingElse: false,
      options: [
        { id: 'simple-usable-ui', label: 'Simple and easy-to-use interface' },
        { id: 'fast-workflows', label: 'Fast day-to-day actions' },
        { id: 'responsive-layout', label: 'Mobile-friendly experience' },
        { id: 'data-security', label: 'Access control and data privacy' },
      ],
    },
    {
      id: 'DQ06',
      code: 'DQ06',
      sectionTitle: 'Additional notes',
      prompt: `Is there anything else ${appName} should support?`,
      helperText: 'Optional.',
      type: 'free-text',
      presentation: 'rows',
      required: false,
      allowOther: false,
      allowAddFeature: false,
      allowNotSureYet: false,
      allowNothingElse: true,
      placeholder: 'Add integrations, constraints, or workflows to consider in v1...',
      options: [],
    },
  ]
}

function inferProjectNameFromText(ideaText: string, categoryKey: DiscoveryCategoryKey): string {
  if (categoryKey === 'finance-fintrack') {
    return 'Fintrack'
  }
  if (categoryKey === 'learning') {
    return 'Learntrack'
  }
  if (categoryKey === 'ecommerce') {
    return 'Cartflow'
  }
  if (categoryKey === 'project-management') {
    return 'Taskboard'
  }

  const normalized = ideaText.trim().replace(/\s+/g, ' ')
  const namedMatch = normalized.match(/\bcalled\s+([A-Z][A-Za-z0-9-]{2,20})/i)
  if (namedMatch?.[1]) {
    const candidate = namedMatch[1].trim()
    return candidate.charAt(0).toUpperCase() + candidate.slice(1)
  }

  const stopWords = new Set([
    'i',
    'want',
    'to',
    'build',
    'a',
    'an',
    'the',
    'web',
    'app',
    'application',
    'platform',
    'tool',
    'system',
    'where',
    'users',
    'can',
    'for',
    'with',
  ])
  const words = normalized
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !stopWords.has(word.toLowerCase()))
    .slice(0, 2)

  if (words.length === 0) {
    return 'New app'
  }

  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
}

export function classifyIdea(ideaText: string): {
  categoryKey: DiscoveryCategoryKey
  inferredName: string
  analysisSummary: string
  questions: DiscoveryQuestion[]
} {
  const lower = ideaText.toLowerCase()

  const isFinance =
    /\b(fintrack|finance|expense|expenses|budget|budgeting|spending|transaction|transactions|ledger|cashflow)\b/.test(
      lower,
    )
  if (isFinance) {
    return {
      categoryKey: 'finance-fintrack',
      inferredName: 'Fintrack',
      analysisSummary:
        'Focused discovery around personal finance tracking, categorization, budgeting, and reporting.',
      questions: FINTRACK_QUESTIONS.map((q) => ({ ...q, options: [...q.options] })),
    }
  }

  const isLearning =
    /\b(learning|course|courses|lesson|lessons|quiz|quizzes|student|students|instructor|certificate|lms)\b/.test(
      lower,
    )
  if (isLearning) {
    const name = inferProjectNameFromText(ideaText, 'learning')
    return {
      categoryKey: 'learning',
      inferredName: name,
      analysisSummary: `Structured discovery around course authoring, learner progress tracking, and assessments for ${name}.`,
      questions: buildGenericQuestions(name, 'learning'),
    }
  }

  const isEcommerce =
    /\b(ecommerce|e-commerce|shop|store|storefront|cart|checkout|catalog|merchandise|order|promo)\b/.test(
      lower,
    )
  if (isEcommerce) {
    const name = inferProjectNameFromText(ideaText, 'ecommerce')
    return {
      categoryKey: 'ecommerce',
      inferredName: name,
      analysisSummary: `Focused discovery around catalog browsing, cart, checkout conversion, and order lifecycle for ${name}.`,
      questions: buildGenericQuestions(name, 'ecommerce'),
    }
  }

  const isPm =
    /\b(project management|task|tasks|milestone|milestones|sprint|kanban|issue|issues|roadmap|workspace)\b/.test(
      lower,
    )
  if (isPm) {
    const name = inferProjectNameFromText(ideaText, 'project-management')
    return {
      categoryKey: 'project-management',
      inferredName: name,
      analysisSummary: `Structured discovery around team workflows, task tracking, and milestone visibility for ${name}.`,
      questions: buildGenericQuestions(name, 'project-management'),
    }
  }

  const name = inferProjectNameFromText(ideaText, 'generic')
  return {
    categoryKey: 'generic',
    inferredName: name,
    analysisSummary: `Focused discovery tailored to scope core users, workflows, and priorities for ${name}.`,
    questions: buildGenericQuestions(name, 'generic'),
  }
}
