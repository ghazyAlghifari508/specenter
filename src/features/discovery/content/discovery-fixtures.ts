import {
  DEFAULT_DISCOVERY_QUESTIONS,
  type DiscoveryAnswer,
  type DiscoveryCategoryKey,
  type DiscoveryQuestion,
} from '@/schemas/discovery'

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

  return []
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
  if (categoryKey === 'appointments') {
    return 'Bookwise'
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

function classifyIdeaBase(ideaText: string): {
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
    /\b(learning|course|courses|lesson|lessons|quiz|quizzes|instructor|certificate|lms)\b/.test(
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
    /\b(ecommerce|e-commerce|storefront|cart|checkout|catalog|merchandise|shop)\b/.test(lower)
  if (isEcommerce) {
    const name = inferProjectNameFromText(ideaText, 'ecommerce')
    return {
      categoryKey: 'ecommerce',
      inferredName: name,
      analysisSummary: `Focused discovery around catalog browsing, cart, checkout conversion, and order lifecycle for ${name}.`,
      questions: buildGenericQuestions(name, 'ecommerce'),
    }
  }

  const isAppointment =
    /\b(appointment|appointments|booking|bookings|reservation|reservations|salon|clinic scheduling)\b/.test(
      lower,
    )
  if (isAppointment) {
    const name = inferProjectNameFromText(ideaText, 'appointments')
    return {
      categoryKey: 'appointments',
      inferredName: name,
      analysisSummary: `Focused discovery around appointment availability, booking rules, and cancellations for ${name}.`,
      questions: [],
    }
  }

  const isPm =
    /\b(project management|task|tasks|milestone|milestones|sprint|kanban|issue|issues|roadmap)\b/.test(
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

function makeAdaptiveQuestion(options: {
  id: string
  sectionTitle: string
  prompt: string
  helperText?: string
  type: DiscoveryQuestion['type']
  presentation?: DiscoveryQuestion['presentation']
  required?: boolean
  allowOther?: boolean
  placeholder?: string
  options?: Array<{ id: string; label: string }>
}): DiscoveryQuestion {
  return {
    id: options.id,
    code: options.id,
    sectionTitle: options.sectionTitle,
    prompt: options.prompt,
    helperText: options.helperText ?? '',
    type: options.type,
    presentation: options.presentation ?? 'rows',
    required: options.required ?? true,
    allowOther: options.allowOther ?? false,
    allowAddFeature: false,
    allowNotSureYet: true,
    allowNothingElse: !options.required,
    placeholder: options.placeholder,
    options: options.options ?? [],
  }
}

function getAdaptiveFixtureCandidates(
  categoryKey: DiscoveryCategoryKey,
  appName: string,
): DiscoveryQuestion[] {
  if (categoryKey === 'finance-fintrack') {
    const recordManagement = FINTRACK_QUESTIONS.find((question) => question.id === 'DQ04')
    return [
      ...(recordManagement
        ? [{ ...recordManagement, options: [...recordManagement.options] }]
        : []),
      makeAdaptiveQuestion({
        id: 'FIN-TRANSACTION-TYPES',
        sectionTitle: 'Transaction tracking',
        prompt: 'Which transaction types should be supported?',
        type: 'multiple-choice',
        options: [
          { id: 'income', label: 'Income' },
          { id: 'expenses', label: 'Expenses' },
          { id: 'transfers', label: 'Transfers between accounts' },
          { id: 'refunds', label: 'Refunds and reimbursements' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'FIN-RECURRING-TRANSACTIONS',
        sectionTitle: 'Recurring activity',
        prompt: 'Should recurring transactions be supported?',
        type: 'single-choice',
        options: [
          { id: 'yes-all', label: 'Yes, for all transaction types' },
          { id: 'yes-selected', label: 'Yes, for selected transaction types' },
          { id: 'no', label: 'No recurring transactions' },
        ],
      }),
    ]
  }

  if (categoryKey === 'ecommerce') {
    return [
      makeAdaptiveQuestion({
        id: 'SHOP-SELLERS',
        sectionTitle: 'Seller model',
        prompt: 'Who will sell products on the platform?',
        type: 'multiple-choice',
        options: [
          { id: 'single-business', label: 'One business' },
          { id: 'approved-sellers', label: 'Approved independent sellers' },
          { id: 'open-marketplace', label: 'Any seller can sign up' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'SHOP-FULFILLMENT',
        sectionTitle: 'Order fulfillment',
        prompt: 'Which fulfillment methods should be supported?',
        type: 'multiple-choice',
        options: [
          { id: 'shipping', label: 'Shipping to the customer' },
          { id: 'local-pickup', label: 'Local pickup' },
          { id: 'digital-delivery', label: 'Digital delivery' },
          { id: 'seller-managed', label: 'Fulfillment managed by each seller' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'SHOP-INVENTORY',
        sectionTitle: 'Inventory',
        prompt: 'How should product inventory be managed?',
        type: 'single-choice',
        options: [
          { id: 'manual-stock', label: 'Sellers update stock manually' },
          { id: 'automatic-stock', label: 'Orders update stock automatically' },
          { id: 'external-inventory', label: 'Sync stock from another system' },
        ],
      }),
    ]
  }

  if (categoryKey === 'appointments') {
    return [
      makeAdaptiveQuestion({
        id: 'BOOKING-STAFF',
        sectionTitle: 'Staff selection',
        prompt: 'Should customers choose a specific staff member?',
        type: 'single-choice',
        options: [
          { id: 'customer-chooses', label: 'Yes, customers choose while booking' },
          { id: 'auto-assign', label: 'No, assign an available staff member' },
          { id: 'either', label: 'Support both options' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-SCHEDULING-RULES',
        sectionTitle: 'Scheduling rules',
        prompt: 'Which scheduling rules should be supported?',
        type: 'multiple-choice',
        options: [
          { id: 'service-duration', label: 'Different service durations' },
          { id: 'buffer-time', label: 'Buffer time between appointments' },
          { id: 'staff-availability', label: 'Staff availability and working hours' },
          { id: 'time-zones', label: 'Customer time zones' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-CANCELLATIONS',
        sectionTitle: 'Cancellations',
        prompt: 'How should appointment cancellations be handled?',
        type: 'single-choice',
        options: [
          { id: 'self-service', label: 'Customers can cancel or reschedule themselves' },
          { id: 'staff-approval', label: 'Staff approve cancellation requests' },
          { id: 'policy-window', label: 'Allow changes only within a set time window' },
        ],
      }),
    ]
  }

  const legacyQuestions = buildGenericQuestions(appName, categoryKey)
  const workspaceQuestion = legacyQuestions.find((question) => question.id === 'DQ04')
  if (categoryKey === 'learning') {
    return [
      ...(workspaceQuestion ? [workspaceQuestion] : []),
      makeAdaptiveQuestion({
        id: 'LEARN-ASSESSMENTS',
        sectionTitle: 'Assessments',
        prompt: 'How should learners demonstrate what they have learned?',
        type: 'multiple-choice',
        options: [
          { id: 'quizzes', label: 'Quizzes and knowledge checks' },
          { id: 'assignments', label: 'Submitted assignments' },
          { id: 'projects', label: 'Practical projects' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'LEARN-PROGRESS',
        sectionTitle: 'Learner progress',
        prompt: 'Who should be able to review learner progress?',
        type: 'multiple-choice',
        options: [
          { id: 'learners', label: 'Learners themselves' },
          { id: 'instructors', label: 'Course instructors' },
          { id: 'organization-admins', label: 'Organization administrators' },
        ],
      }),
    ]
  }

  if (categoryKey === 'project-management') {
    return [
      ...(workspaceQuestion ? [workspaceQuestion] : []),
      makeAdaptiveQuestion({
        id: 'TEAM-TASK-ASSIGNMENT',
        sectionTitle: 'Task ownership',
        prompt: 'How should tasks be assigned to team members?',
        type: 'single-choice',
        options: [
          { id: 'one-owner', label: 'One owner per task' },
          { id: 'multiple-owners', label: 'Multiple owners per task' },
          { id: 'unassigned-pool', label: 'Tasks can stay in an unassigned team pool' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'TEAM-WORKFLOW',
        sectionTitle: 'Team workflow',
        prompt: 'Which workflow stages should teams use?',
        type: 'multiple-choice',
        options: [
          { id: 'backlog', label: 'Backlog' },
          { id: 'in-progress', label: 'In progress' },
          { id: 'review', label: 'Review' },
          { id: 'blocked', label: 'Blocked' },
        ],
      }),
    ]
  }

  return [
    makeAdaptiveQuestion({
      id: 'GENERIC-WORKFLOW',
      sectionTitle: 'Core workflow',
      prompt: `What is the main workflow users should complete in ${appName}?`,
      type: 'long-text',
      placeholder: `Describe the main workflow in ${appName}...`,
    }),
    makeAdaptiveQuestion({
      id: 'GENERIC-ACCESS',
      sectionTitle: 'Access and roles',
      prompt: `Do different users need different access in ${appName}?`,
      type: 'single-choice',
      options: [
        { id: 'same-access', label: 'All users have the same access' },
        { id: 'role-based', label: 'Access depends on user role' },
        { id: 'not-sure', label: 'We have not decided yet' },
      ],
    }),
  ]
}

const ANSWERED_TOPIC_PATTERNS: Record<string, RegExp> = {
  'FIN-TRANSACTION-TYPES': /\b(transaction types?|income and expenses|transfers|refunds)\b/i,
  'FIN-RECURRING-TRANSACTIONS': /\b(recurring|repeat(?:ing)? transactions?)\b/i,
  'SHOP-SELLERS': /\b(sellers?|vendors?|merchants?)\b/i,
  'SHOP-FULFILLMENT': /\b(shipping|fulfillment|delivery|local pickup)\b/i,
  'SHOP-INVENTORY': /\b(inventory|stock levels?)\b/i,
  'BOOKING-STAFF': /\b(staff member|specific employee|service provider)\b/i,
  'BOOKING-SCHEDULING-RULES': /\b(scheduling rules?|availability windows?|buffer time)\b/i,
  'BOOKING-CANCELLATIONS': /\b(cancellations?|reschedul(?:e|ing))\b/i,
  'LEARN-ASSESSMENTS': /\b(quizzes?|assessments?|assignments?|graded work)\b/i,
  'LEARN-PROGRESS':
    /\b(learner|course|lesson) progress\b|\bprogress tracking\b|\bcompletion tracking\b/i,
  'TEAM-TASK-ASSIGNMENT':
    /\bassign(?:ed|ing)? tasks?\b|\btask owners?\b|\btask ownership\b|\bmultiple assignees\b/i,
  'TEAM-WORKFLOW': /\b(backlog|kanban|workflow stages?|sprint stages?)\b/i,
  'GENERIC-WORKFLOW': /\b(main|core) workflow\b|\bworkflow steps?\b|\bstep-by-step workflow\b/i,
  'GENERIC-ACCESS': /\b(access roles?|role-based access|user roles?|different permissions?)\b/i,
}

function isTopicAlreadyCovered(question: DiscoveryQuestion, projectContext: string): boolean {
  const explicitPattern = ANSWERED_TOPIC_PATTERNS[question.id]
  if (explicitPattern?.test(projectContext)) {
    return true
  }

  if (question.id === 'DQ04') {
    return /\b(?:shared|private)\s+(?:financial\s+)?(?:records?|accounts?)\b|\b(?:records?|accounts?)\s+(?:are\s+)?(?:shared|private)\b|\bpersonal and shared records\b|\bshared family records\b|\brecord sharing\b|\baccess roles\b|\bcohort workspace\b|\binventory management\b|\border management\b/i.test(
      projectContext,
    )
  }

  return false
}

function getFixedAnswerContext(answers: Record<string, DiscoveryAnswer>): string {
  return DEFAULT_DISCOVERY_QUESTIONS.flatMap((question) => {
    const answer = answers[question.id]
    if (!answer) {
      return []
    }
    const selectedLabels = question.options
      .filter((option) => answer.selectedIds.includes(option.id))
      .map((option) => option.label)
    return [answer.freeText, answer.otherText, ...answer.customItems, ...selectedLabels]
  })
    .join(' ')
    .toLowerCase()
}

/**
 * Deterministic, project-specific fixtures standing in for adaptive AI during
 * this frontend-only phase. The input contract includes the idea and all fixed
 * answers so a future AI service can replace this selector without changing
 * the Discovery flow.
 */
export function buildAdaptiveQuestionFixtures(options: {
  ideaText: string
  answers: Record<string, DiscoveryAnswer>
}): DiscoveryQuestion[] {
  const analysis = classifyIdeaBase(options.ideaText)
  const candidateQuestions = getAdaptiveFixtureCandidates(
    analysis.categoryKey,
    analysis.inferredName,
  )
  const projectContext = `${options.ideaText} ${getFixedAnswerContext(options.answers)}`

  const uncoveredQuestions = candidateQuestions.filter(
    (question) => !isTopicAlreadyCovered(question, projectContext),
  )
  const fallbackQuestion = makeAdaptiveQuestion({
    id: 'ADAPTIVE-ADDITIONAL-CONTEXT',
    sectionTitle: 'Additional project details',
    prompt: `What other important detail should we consider for ${analysis.inferredName}?`,
    type: 'long-text',
    required: false,
    placeholder: 'Share a project-specific detail that was not covered above...',
  })
  const questions = uncoveredQuestions.length > 0 ? uncoveredQuestions : [fallbackQuestion]

  return questions.map((question) => ({
    ...question,
    options: question.options.map((option) => ({ ...option })),
  }))
}

export function classifyIdea(ideaText: string): {
  categoryKey: DiscoveryCategoryKey
  inferredName: string
  analysisSummary: string
  questions: DiscoveryQuestion[]
} {
  const analysis = classifyIdeaBase(ideaText)
  return {
    ...analysis,
    questions: buildAdaptiveQuestionFixtures({ ideaText, answers: {} }),
  }
}
