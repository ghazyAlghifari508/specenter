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

function getAdaptiveFixtureCandidatesForDomain(
  categoryKey: DiscoveryCategoryKey,
  appName: string,
  ideaText: string,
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
      makeAdaptiveQuestion({
        id: 'FIN-BUDGET-RULES',
        sectionTitle: 'Budget rules',
        prompt: 'How should budgets track spending and roll over between periods?',
        type: 'single-choice',
        options: [
          { id: 'fixed-monthly', label: 'Fixed monthly limits that reset each month' },
          { id: 'custom-periods', label: 'User-defined periods and rollover rules' },
          { id: 'category-budgets', label: 'Separate limits for selected categories' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'FIN-CATEGORIZATION',
        sectionTitle: 'Transaction categories',
        prompt: 'How should transactions be categorized?',
        type: 'multiple-choice',
        options: [
          { id: 'manual-categories', label: 'Users choose categories manually' },
          { id: 'suggested-categories', label: 'Suggest categories from transaction details' },
          { id: 'custom-categories', label: 'Users create their own categories' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'FIN-IMPORTS',
        sectionTitle: 'Data import',
        prompt: 'How should existing financial records enter the application?',
        type: 'multiple-choice',
        options: [
          { id: 'manual-entry', label: 'Manual entry only' },
          { id: 'file-import', label: 'Import CSV or spreadsheet files' },
          { id: 'bank-sync', label: 'Connect to financial institutions' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'FIN-REPORTS',
        sectionTitle: 'Reports',
        prompt: 'Which spending reports should users be able to review or export?',
        type: 'multiple-choice',
        options: [
          { id: 'period-summary', label: 'Summaries by day, month, or year' },
          { id: 'category-summary', label: 'Totals by category or account' },
          { id: 'exportable-reports', label: 'Downloadable reports' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'FIN-NOTIFICATIONS',
        sectionTitle: 'Alerts',
        prompt: 'Which financial activity should trigger an alert?',
        type: 'multiple-choice',
        options: [
          { id: 'budget-alerts', label: 'Approaching or exceeded budget limits' },
          { id: 'large-transaction-alerts', label: 'Unusually large transactions' },
          { id: 'recurring-reminders', label: 'Upcoming recurring transactions' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'FIN-PRIVACY',
        sectionTitle: 'Privacy and access',
        prompt: 'Who may view or change a person’s financial records?',
        type: 'single-choice',
        options: [
          { id: 'owner-only', label: 'Only the record owner' },
          { id: 'invited-viewers', label: 'The owner can invite specific people' },
          { id: 'shared-workspace', label: 'People in a shared household workspace' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'FIN-EDGE-CASES',
        sectionTitle: 'Additional finance rules',
        prompt: 'Are there other financial rules or exceptions the first version must handle?',
        type: 'long-text',
        required: false,
        placeholder: 'For example, currencies, refunds, or account corrections...',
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
      makeAdaptiveQuestion({
        id: 'SHOP-ORDER-STATUS',
        sectionTitle: 'Order lifecycle',
        prompt: 'Which order states should customers and staff be able to track?',
        type: 'multiple-choice',
        options: [
          { id: 'placed', label: 'Placed and awaiting confirmation' },
          { id: 'fulfillment', label: 'Being prepared or fulfilled' },
          { id: 'completed', label: 'Delivered or completed' },
          { id: 'cancelled-refunded', label: 'Cancelled and refunded' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'SHOP-PAYMENTS',
        sectionTitle: 'Payments',
        prompt: 'How should customers pay for orders?',
        type: 'multiple-choice',
        options: [
          { id: 'card-wallet', label: 'Cards and digital wallets' },
          { id: 'bank-transfer', label: 'Bank transfer' },
          { id: 'cash-on-delivery', label: 'Cash on delivery or pickup' },
          { id: 'seller-payment', label: 'Payment handled directly by each seller' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'SHOP-RETURNS',
        sectionTitle: 'Returns and refunds',
        prompt: 'How should customers request returns or refunds?',
        type: 'single-choice',
        options: [
          { id: 'policy-window', label: 'Self-service requests within a return window' },
          { id: 'staff-review', label: 'Staff review each request' },
          { id: 'seller-policy', label: 'Each seller sets a separate policy' },
          { id: 'no-returns', label: 'Orders are not returnable' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'SHOP-DISCOUNTS',
        sectionTitle: 'Promotions',
        prompt: 'Which promotion rules should be available at checkout?',
        type: 'multiple-choice',
        options: [
          { id: 'coupon-codes', label: 'Coupon codes' },
          { id: 'automatic-discounts', label: 'Automatic discounts' },
          { id: 'seller-promotions', label: 'Seller-specific promotions' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'SHOP-STAFF-ACCESS',
        sectionTitle: 'Staff access',
        prompt: 'Which tasks should store staff and sellers be allowed to manage?',
        type: 'multiple-choice',
        options: [
          { id: 'catalog-access', label: 'Products and inventory' },
          { id: 'order-access', label: 'Orders and fulfillment' },
          { id: 'finance-access', label: 'Payout and sales reports' },
          { id: 'admin-access', label: 'Store settings and staff access' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'SHOP-NOTIFICATIONS',
        sectionTitle: 'Order notifications',
        prompt: 'Which order events should notify customers or sellers?',
        type: 'multiple-choice',
        options: [
          { id: 'order-confirmation', label: 'Order confirmation' },
          { id: 'shipping-updates', label: 'Fulfillment and delivery updates' },
          { id: 'stock-issues', label: 'Unavailable or delayed items' },
          { id: 'refund-updates', label: 'Cancellation and refund updates' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'SHOP-EDGE-CASES',
        sectionTitle: 'Additional commerce rules',
        prompt: 'Are there other catalog, order, or fulfillment rules to account for?',
        type: 'long-text',
        required: false,
        placeholder: 'For example, delivery regions, taxes, or product restrictions...',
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
      makeAdaptiveQuestion({
        id: 'BOOKING-AVAILABILITY',
        sectionTitle: 'Staff availability',
        prompt: 'How should staff availability and time off be managed?',
        type: 'single-choice',
        options: [
          { id: 'staff-managed', label: 'Each staff member manages their own schedule' },
          { id: 'manager-managed', label: 'A manager maintains staff schedules' },
          { id: 'calendar-sync', label: 'Sync availability from an external calendar' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-OVERLAP',
        sectionTitle: 'Booking conflicts',
        prompt: 'How should the application prevent overlapping appointments?',
        type: 'single-choice',
        options: [
          { id: 'reserve-while-checkout', label: 'Temporarily reserve a slot during booking' },
          { id: 'confirm-immediately', label: 'Confirm the first completed booking' },
          { id: 'staff-confirmation', label: 'Require staff confirmation before finalizing' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-PAYMENTS',
        sectionTitle: 'Payments',
        prompt: 'How should customers pay for appointments?',
        type: 'single-choice',
        options: [
          { id: 'no-online-payment', label: 'Pay in person; no online payment' },
          { id: 'full-payment', label: 'Pay the full amount when booking' },
          { id: 'deposit', label: 'Pay a deposit when booking' },
          { id: 'full-or-deposit', label: 'Let each business choose full payment or a deposit' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-NOTIFICATIONS',
        sectionTitle: 'Appointment notifications',
        prompt: 'Which appointment notifications should be sent?',
        type: 'multiple-choice',
        options: [
          { id: 'booking-confirmation', label: 'Booking confirmation' },
          { id: 'reminders', label: 'Reminders before an appointment' },
          { id: 'changes', label: 'Cancellation or rescheduling updates' },
          { id: 'staff-alerts', label: 'New booking alerts for staff' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-NOSHOWS',
        sectionTitle: 'Missed appointments',
        prompt: 'How should missed appointments or late arrivals be handled?',
        type: 'single-choice',
        options: [
          { id: 'record-only', label: 'Record the event for staff' },
          { id: 'charge-policy', label: 'Apply a business-defined fee or deposit rule' },
          { id: 'staff-follow-up', label: 'Ask staff to decide how to follow up' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-CUSTOMER-DATA',
        sectionTitle: 'Customer records',
        prompt: 'What information should customer records contain?',
        type: 'multiple-choice',
        options: [
          { id: 'contact-details', label: 'Contact details and communication preferences' },
          { id: 'appointment-history', label: 'Appointment history' },
          { id: 'service-notes', label: 'Notes about requested services' },
          { id: 'sensitive-details', label: 'Sensitive health or accessibility details' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-LOCATIONS',
        sectionTitle: 'Business locations',
        prompt: 'Should one business manage appointments across multiple locations?',
        type: 'single-choice',
        options: [
          { id: 'single-location', label: 'One location per business' },
          { id: 'multiple-locations', label: 'Multiple locations with separate schedules' },
          { id: 'shared-staff', label: 'Staff can work across locations' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-ACCESS-ROLES',
        sectionTitle: 'Business access',
        prompt: 'Which appointment and customer details should each business role access?',
        type: 'multiple-choice',
        options: [
          { id: 'owner-settings', label: 'Owners manage settings and staff access' },
          { id: 'staff-schedule', label: 'Staff manage their own schedule and appointments' },
          { id: 'front-desk', label: 'Front desk staff manage bookings for the team' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'BOOKING-EXCEPTIONS',
        sectionTitle: 'Additional scheduling rules',
        prompt: 'Are there other scheduling exceptions or business rules to consider?',
        type: 'long-text',
        required: false,
        placeholder: 'For example, holidays, deposits, or special service requirements...',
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
      makeAdaptiveQuestion({
        id: 'LEARN-ENROLLMENT',
        sectionTitle: 'Enrollment',
        prompt: 'How should learners get access to a course?',
        type: 'multiple-choice',
        options: [
          { id: 'open-enrollment', label: 'Enroll themselves in available courses' },
          { id: 'instructor-invites', label: 'Join through an instructor invitation' },
          { id: 'organization-assignment', label: 'Receive courses assigned by an organization' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'LEARN-COURSE-ACCESS',
        sectionTitle: 'Course access',
        prompt: 'When should learners be able to access course materials?',
        type: 'single-choice',
        options: [
          { id: 'all-at-once', label: 'All lessons are available after enrollment' },
          { id: 'scheduled-release', label: 'Lessons unlock on a schedule' },
          { id: 'instructor-controlled', label: 'Instructors release lessons manually' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'LEARN-CERTIFICATES',
        sectionTitle: 'Completion',
        prompt: 'What should learners need to complete before earning a certificate?',
        type: 'multiple-choice',
        options: [
          { id: 'all-lessons', label: 'Complete all required lessons' },
          { id: 'pass-assessments', label: 'Pass required assessments' },
          { id: 'instructor-approval', label: 'Receive instructor approval' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'LEARN-SUBSCRIPTIONS',
        sectionTitle: 'Course pricing',
        prompt: 'How should learners or organizations pay for course access?',
        type: 'single-choice',
        options: [
          { id: 'free-access', label: 'Courses are free' },
          { id: 'one-time-purchase', label: 'One-time course purchases' },
          { id: 'subscription', label: 'Recurring learner or organization subscriptions' },
          { id: 'mixed-pricing', label: 'Support more than one pricing model' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'LEARN-CONTENT-OPERATIONS',
        sectionTitle: 'Course publishing',
        prompt: 'Who can create, review, and publish course content?',
        type: 'multiple-choice',
        options: [
          { id: 'instructor-publishing', label: 'Instructors publish their own courses' },
          { id: 'admin-review', label: 'An administrator reviews courses before publishing' },
          { id: 'shared-authoring', label: 'Several instructors can author a course together' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'LEARN-NOTIFICATIONS',
        sectionTitle: 'Learner notifications',
        prompt: 'Which course events should notify learners or instructors?',
        type: 'multiple-choice',
        options: [
          { id: 'lesson-reminders', label: 'Upcoming lessons or study reminders' },
          { id: 'assessment-results', label: 'Assessment results and feedback' },
          { id: 'course-updates', label: 'Course announcements and changes' },
          { id: 'completion-updates', label: 'Progress and completion milestones' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'LEARN-PRIVACY',
        sectionTitle: 'Learner privacy',
        prompt: 'Who should be able to view an individual learner’s progress?',
        type: 'single-choice',
        options: [
          { id: 'learner-only', label: 'Only the learner' },
          { id: 'learner-instructor', label: 'The learner and course instructors' },
          { id: 'organization-managers', label: 'Instructors and organization managers' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'LEARN-EDGE-CASES',
        sectionTitle: 'Additional learning rules',
        prompt: 'Are there other course, accessibility, or assessment rules to consider?',
        type: 'long-text',
        required: false,
        placeholder: 'For example, captions, retakes, or course transfer rules...',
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
      makeAdaptiveQuestion({
        id: 'TEAM-PERMISSIONS',
        sectionTitle: 'Team permissions',
        prompt: 'Which project information should team members be allowed to change?',
        type: 'multiple-choice',
        options: [
          { id: 'tasks', label: 'Tasks and task status' },
          { id: 'project-settings', label: 'Project settings and workflow' },
          { id: 'team-members', label: 'Team membership and access' },
          { id: 'reports', label: 'Project reports and exports' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'TEAM-APPROVALS',
        sectionTitle: 'Approvals',
        prompt: 'Which project changes should require approval?',
        type: 'multiple-choice',
        options: [
          { id: 'task-review', label: 'Tasks before they are marked complete' },
          { id: 'budget-change', label: 'Budget or scope changes' },
          { id: 'release-review', label: 'Work before a release' },
          { id: 'no-approval', label: 'No approval workflow is needed' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'TEAM-DEPENDENCIES',
        sectionTitle: 'Task dependencies',
        prompt: 'How should teams track work that depends on other tasks?',
        type: 'single-choice',
        options: [
          { id: 'no-dependencies', label: 'Tasks are independent' },
          { id: 'blocking-links', label: 'Show blocking and blocked tasks' },
          { id: 'milestone-dependencies', label: 'Link tasks to milestones and releases' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'TEAM-NOTIFICATIONS',
        sectionTitle: 'Team notifications',
        prompt: 'Which project events should notify team members?',
        type: 'multiple-choice',
        options: [
          { id: 'assignment-changes', label: 'Task assignments and mentions' },
          { id: 'due-date-reminders', label: 'Approaching or missed due dates' },
          { id: 'approval-requests', label: 'Review and approval requests' },
          { id: 'status-changes', label: 'Important status changes' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'TEAM-REPORTING',
        sectionTitle: 'Project reporting',
        prompt: 'What should project leads be able to review about team progress?',
        type: 'multiple-choice',
        options: [
          { id: 'workload', label: 'Team workload and ownership' },
          { id: 'milestone-progress', label: 'Milestone progress and delays' },
          { id: 'completed-work', label: 'Completed work over time' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'TEAM-AUDIT',
        sectionTitle: 'Change history',
        prompt: 'Should the application keep a history of important project changes?',
        type: 'single-choice',
        options: [
          { id: 'no-history', label: 'No change history is needed' },
          { id: 'recent-history', label: 'Show recent changes to project members' },
          { id: 'admin-audit', label: 'Keep an audit history for administrators' },
        ],
      }),
      makeAdaptiveQuestion({
        id: 'TEAM-EDGE-CASES',
        sectionTitle: 'Additional team rules',
        prompt: 'Are there other team, approval, or reporting rules to consider?',
        type: 'long-text',
        required: false,
        placeholder: 'Describe any project-specific exceptions or constraints...',
      }),
    ]
  }

  const genericQuestions = [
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
      ],
    }),
    makeAdaptiveQuestion({
      id: 'GENERIC-RECORDS',
      sectionTitle: 'Data requirements',
      prompt: `What information should ${appName} keep for its main records?`,
      type: 'multiple-choice',
      options: [
        { id: 'core-details', label: 'The details needed to complete the main workflow' },
        { id: 'history', label: 'A history of important changes' },
        { id: 'attachments', label: 'Files or supporting documents' },
        { id: 'user-preferences', label: 'User-specific preferences' },
      ],
    }),
    makeAdaptiveQuestion({
      id: 'GENERIC-STATE',
      sectionTitle: 'Workflow states',
      prompt: `How should ${appName} represent work that is waiting, active, or complete?`,
      type: 'single-choice',
      options: [
        { id: 'simple-status', label: 'A small set of fixed statuses' },
        { id: 'custom-status', label: 'Users configure their own statuses' },
        { id: 'approval-status', label: 'Statuses include review or approval steps' },
      ],
    }),
    makeAdaptiveQuestion({
      id: 'GENERIC-INTEGRATIONS',
      sectionTitle: 'Integrations',
      prompt: `Which external services should connect to ${appName}?`,
      type: 'multiple-choice',
      required: false,
      options: [
        { id: 'calendar', label: 'Calendar services' },
        { id: 'payments', label: 'Payment services' },
        { id: 'email', label: 'Email or messaging services' },
        { id: 'none', label: 'No external integrations' },
      ],
    }),
    makeAdaptiveQuestion({
      id: 'GENERIC-NOTIFICATIONS',
      sectionTitle: 'Notifications',
      prompt: `Which changes should notify users of ${appName}?`,
      type: 'multiple-choice',
      options: [
        { id: 'assignments', label: 'New assignments or requests' },
        { id: 'status-updates', label: 'Status changes' },
        { id: 'reminders', label: 'Upcoming deadlines or scheduled events' },
      ],
    }),
    makeAdaptiveQuestion({
      id: 'GENERIC-EDGE-CASES',
      sectionTitle: 'Exceptions and constraints',
      prompt: `What should ${appName} do when its main workflow cannot be completed?`,
      type: 'long-text',
      required: false,
      placeholder: 'Describe important errors, exceptions, or recovery behavior...',
    }),
  ]

  if (/\b(inventory|stock|warehouse|supplies)\b/i.test(ideaText)) {
    genericQuestions.push(
      makeAdaptiveQuestion({
        id: 'GENERIC-INVENTORY',
        sectionTitle: 'Inventory',
        prompt: 'How should available inventory and stock changes be tracked?',
        type: 'single-choice',
        options: [
          { id: 'manual-counts', label: 'Staff update quantities manually' },
          { id: 'automatic-movements', label: 'Record stock movements as work is completed' },
          { id: 'multiple-locations', label: 'Track quantities at multiple locations' },
        ],
      }),
    )
  }

  return genericQuestions
}

const EXPLICITLY_RESOLVED_PATTERNS: Record<string, RegExp> = {
  'FIN-TRANSACTION-TYPES':
    /\b(?:track|support|include|record)\b.{0,35}\b(?:income|expenses?|transfers?|refunds?)\b/i,
  'FIN-RECURRING-TRANSACTIONS':
    /\b(?:recurring|repeat(?:ing)?)\s+transactions?\b.{0,45}\b(?:daily|weekly|monthly|custom|pause|edit|interval|rule|automatically|will|must|can)\b|\b(?:will|must|supports?|support|allow)\b.{0,45}\b(?:recurring|repeat(?:ing)?)\s+transactions?\b/i,
  'FIN-BUDGET-RULES':
    /\b(?:monthly|weekly|custom)\s+(?:budget|spending limit)\b.{0,45}\b(?:reset|roll|category|period|carry)\b/i,
  'FIN-CATEGORIZATION':
    /\btransactions?\s+(?:are|will be|must be)\s+(?:categorized|classified)\s+(?:automatically|manually|by users)\b/i,
  'FIN-IMPORTS':
    /\b(?:import|sync|connect)\b.{0,45}\b(?:bank|financial institution|csv|spreadsheet|account)\b/i,
  'FIN-REPORTS':
    /\b(?:export|download|generate)\b.{0,35}\b(?:spending|financial|transaction)\s+reports?\b/i,
  'FIN-NOTIFICATIONS':
    /\b(?:send|notify|alert)\b.{0,40}\b(?:when|if|about)\b.{0,35}\b(?:budget|transaction|spending|recurring)\b/i,
  'FIN-PRIVACY':
    /\b(?:only|restricted to|visible to)\b.{0,35}\b(?:record owner|account owner|invited people|household members)\b/i,
  'SHOP-SELLERS':
    /\b(?:single[- ]vendor|one business is the only seller|approved sellers only|open seller registration|any seller may register)\b/i,
  'SHOP-FULFILLMENT':
    /\b(?:orders? are fulfilled by|fulfillment is limited to|support only)\b.{0,35}\b(?:shipping|pickup|digital delivery|seller)\b/i,
  'SHOP-INVENTORY':
    /\b(?:inventory|stock)\b.{0,45}\b(?:updated manually|adjusted automatically|synced|reserved at checkout)\b/i,
  'SHOP-ORDER-STATUS':
    /\borders?\b.{0,45}\b(?:move|transition|progress)\b.{0,30}\b(?:placed|fulfillment|delivered|cancelled|refunded)\b/i,
  'SHOP-PAYMENTS':
    /\b(?:pay|payment)\b.{0,35}\b(?:by card|with cards?|bank transfer|cash on delivery|digital wallet)\b/i,
  'SHOP-RETURNS':
    /\b(?:returns?|refunds?)\b.{0,45}\b(?:within|require|reviewed|not accepted|seller policy|approval)\b/i,
  'SHOP-DISCOUNTS':
    /\b(?:coupon codes?|automatic discounts?|seller promotions?)\b.{0,30}\b(?:only|will|must|support|available)\b/i,
  'SHOP-STAFF-ACCESS':
    /\b(?:sellers?|staff)\b.{0,35}\b(?:can|may|cannot|only)\b.{0,35}\b(?:manage|edit|view|access)\b/i,
  'SHOP-NOTIFICATIONS':
    /\b(?:order|shipping|refund)\s+(?:confirmation|updates?|notifications?)\b.{0,35}\b(?:email|sms|push|sent|notify)\b/i,
  'BOOKING-STAFF':
    /\b(?:customers? (?:can|must|may) choose (?:a )?(?:specific )?(?:staff|provider)|staff (?:is|are) assigned automatically|no staff selection)\b/i,
  'BOOKING-SCHEDULING-RULES':
    /\b(?:appointments?|bookings?)\b.{0,45}\b(?:buffer time|time zones?|service durations?|working hours)\b.{0,35}\b(?:use|include|are|must|will|of)\b/i,
  'BOOKING-CANCELLATIONS':
    /\b(?:cancel|cancellation|reschedule)\b.{0,55}\b(?:\d+\s*(?:hours?|days?)|before the appointment|non-refundable|full refund|staff approval|approval required)\b|\b(?:\d+\s*(?:hours?|days?) before|free cancellation until|non-refundable deposit)\b/i,
  'BOOKING-AVAILABILITY':
    /\b(?:staff|providers?)\b.{0,35}\b(?:manage|set|update)\b.{0,30}\b(?:their own|working hours|availability)\b/i,
  'BOOKING-OVERLAP':
    /\b(?:reserve|lock|confirm)\b.{0,35}\b(?:time slot|appointment slot|booking slot)\b.{0,30}\b(?:during|when|immediately|before)\b/i,
  'BOOKING-PAYMENTS':
    /\b(?:no online payments?|pay in person|full payment at booking|deposit at booking|deposit when booking|pay a deposit)\b/i,
  'BOOKING-NOTIFICATIONS':
    /\b(?:booking confirmation|appointment reminders?|staff booking alerts?)\b.{0,30}\b(?:email|sms|push|sent|enabled)\b/i,
  'BOOKING-NOSHOWS':
    /\b(?:no[- ]show|missed appointment|late arrival)\b.{0,40}\b(?:fee|charge|record|staff decides|follow[- ]up)\b/i,
  'BOOKING-CUSTOMER-DATA':
    /\b(?:customer records?|customer profiles?)\b.{0,50}\b(?:store|include|contain|limited to)\b.{0,35}\b(?:contact|appointment|service|health|accessibility)\b/i,
  'BOOKING-LOCATIONS':
    /\b(?:one|single) location per business\b|\bmultiple locations\b.{0,40}\b(?:separate schedules|shared staff|manage)\b/i,
  'BOOKING-ACCESS-ROLES':
    /\b(?:owners?|managers?|front desk|staff)\b.{0,35}\b(?:can|may|only)\b.{0,35}\b(?:manage|access|edit|view)\b.{0,35}\b(?:appointments?|schedules?|customers?)\b/i,
  'LEARN-ASSESSMENTS':
    /\b(?:quizzes?|assignments?|projects?)\b.{0,35}\b(?:required|graded|optional|used to assess|must be completed)\b/i,
  'LEARN-PROGRESS':
    /\b(?:only learners|instructors|organization administrators)\b.{0,35}\b(?:review|view|access)\b.{0,25}\bprogress\b/i,
  'LEARN-ENROLLMENT': /\b(?:self-enroll|instructor invitation|assigned by an organization)\b/i,
  'LEARN-COURSE-ACCESS':
    /\b(?:lessons?|course materials?)\b.{0,35}\b(?:unlock|available)\b.{0,35}\b(?:all at once|on a schedule|when instructors release)\b/i,
  'LEARN-CERTIFICATES':
    /\bcertificates?\b.{0,40}\b(?:after|when|require|only if)\b.{0,35}\b(?:lessons?|assessments?|instructor approval)\b/i,
  'LEARN-SUBSCRIPTIONS':
    /\b(?:free courses?|one-time course purchases?|course subscriptions?|recurring subscriptions?)\b/i,
  'LEARN-CONTENT-OPERATIONS':
    /\b(?:instructors?|administrators?)\b.{0,35}\b(?:publish|review|approve)\b.{0,35}\bcourses?\b/i,
  'LEARN-NOTIFICATIONS':
    /\b(?:lesson reminders?|assessment results?|course announcements?)\b.{0,30}\b(?:email|sms|push|sent|notify)\b/i,
  'LEARN-PRIVACY':
    /\b(?:only the learner|learner and course instructors|organization managers)\b.{0,30}\b(?:view|access)\b.{0,30}\bprogress\b/i,
  'TEAM-TASK-ASSIGNMENT':
    /\b(?:one owner per task|multiple owners per task|unassigned task pool)\b/i,
  'TEAM-WORKFLOW':
    /\b(?:workflow stages?|statuses?)\b.{0,45}\b(?:backlog|in progress|review|blocked)\b.{0,30}\b(?:are|include|must|will)\b/i,
  'TEAM-PERMISSIONS':
    /\bteam members?\b.{0,30}\b(?:can|may|cannot|only)\b.{0,35}\b(?:change|manage|edit)\b.{0,35}\b(?:tasks?|project settings?|team access)\b/i,
  'TEAM-APPROVALS':
    /\b(?:approval|review)\b.{0,45}\b(?:required|before|for)\b.{0,30}\b(?:complete|budget|scope|release|task)\b/i,
  'TEAM-DEPENDENCIES':
    /\b(?:tasks? (?:are|will be) independent|blocking and blocked tasks|milestone dependencies)\b/i,
  'TEAM-NOTIFICATIONS':
    /\b(?:assignment|due date|approval|status)\s+(?:notifications?|reminders?)\b.{0,30}\b(?:email|sms|push|sent|enabled)\b/i,
  'TEAM-REPORTING':
    /\b(?:report|dashboard)\b.{0,40}\b(?:workload|milestone progress|completed work)\b/i,
  'TEAM-AUDIT':
    /\b(?:audit history|change history)\b.{0,40}\b(?:kept|visible|available|retained)\b/i,
  'GENERIC-WORKFLOW':
    /\b(?:users? (?:will|must|can) complete|workflow consists of|steps are)\b.{0,70}\b(?:then|after|before|finally|next)\b/i,
  'GENERIC-ACCESS':
    /\b(?:all users have the same access|only [a-z -]+ can access|role[- ]based permissions? define)\b/i,
  'GENERIC-RECORDS':
    /\b(?:records?|profiles?)\b.{0,40}\b(?:store|include|contain)\b.{0,50}\b(?:history|attachments?|preferences|details)\b/i,
  'GENERIC-STATE': /\b(?:fixed statuses?|custom statuses?|review and approval statuses?)\b/i,
  'GENERIC-INTEGRATIONS':
    /\b(?:no external integrations|connects? to|integrates? with)\b.{0,45}\b(?:calendar|payment|email|messaging|service)\b/i,
  'GENERIC-NOTIFICATIONS':
    /\b(?:notify|send notifications?)\b.{0,40}\b(?:assignments?|status changes|deadlines?|scheduled events?)\b/i,
}

function isRequirementExplicitlyResolved(
  question: DiscoveryQuestion,
  projectContext: string,
): boolean {
  return EXPLICITLY_RESOLVED_PATTERNS[question.id]?.test(projectContext) ?? false
}

function getApplicableDomains(
  ideaText: string,
  primaryDomain: DiscoveryCategoryKey,
): DiscoveryCategoryKey[] {
  const domainSignals: Array<{ domain: DiscoveryCategoryKey; pattern: RegExp }> = [
    {
      domain: 'finance-fintrack',
      pattern: /\b(finance|financial|budget(?:ing)?|expense|ledger|cash flow|transactions?)\b/i,
    },
    {
      domain: 'learning',
      pattern: /\b(learning|education|course|lesson|quiz|instructor|student|training)\b/i,
    },
    {
      domain: 'ecommerce',
      pattern:
        /\b(e-?commerce|marketplace|storefront|shopping cart|checkout|catalog|seller|vendor|merchant|online store)\b/i,
    },
    {
      domain: 'appointments',
      pattern: /\b(appointment|booking|reservation|salon|clinic scheduling|service provider)\b/i,
    },
    {
      domain: 'project-management',
      pattern:
        /\b(project management|task manager|kanban|sprint|milestone|issue tracker|team workflow)\b/i,
    },
  ]
  const detected = domainSignals
    .filter(({ pattern }) => pattern.test(ideaText))
    .map(({ domain }) => domain)
  const domains = [primaryDomain, ...detected].filter(
    (domain, index, all) => all.indexOf(domain) === index,
  )
  return domains.length > 0 ? domains : ['generic']
}

function getAdaptiveFixtureCandidates(
  ideaText: string,
  primaryDomain: DiscoveryCategoryKey,
  appName: string,
): DiscoveryQuestion[] {
  const seenIds = new Set<string>()
  return getApplicableDomains(ideaText, primaryDomain).flatMap((domain) =>
    getAdaptiveFixtureCandidatesForDomain(domain, appName, ideaText).filter((question) => {
      if (seenIds.has(question.id)) {
        return false
      }
      seenIds.add(question.id)
      return true
    }),
  )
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
    options.ideaText,
    analysis.categoryKey,
    analysis.inferredName,
  )
  const projectContext = `${options.ideaText} ${getFixedAnswerContext(options.answers)}`

  const uncoveredQuestions = candidateQuestions.filter(
    (question) => !isRequirementExplicitlyResolved(question, projectContext),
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

/**
 * Finite deterministic follow-ups for answers that reveal another material
 * decision. Follow-up IDs are stable and every trigger is limited to one
 * parent decision, so generated questions cannot recursively create loops.
 */
export function buildAdaptiveFollowUpQuestionFixtures(options: {
  questions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
}): DiscoveryQuestion[] {
  const existingIds = new Set(options.questions.map((question) => question.id))
  const selected = (questionId: string, optionId: string) => {
    const answer = options.answers[questionId]
    return Boolean(answer && !answer.uncertain && answer.selectedIds.includes(optionId))
  }

  const candidates: DiscoveryQuestion[] = []

  if (selected('BOOKING-PAYMENTS', 'deposit') || selected('BOOKING-PAYMENTS', 'full-or-deposit')) {
    candidates.push(
      makeAdaptiveQuestion({
        id: 'BOOKING-DEPOSIT-CANCELLATION',
        sectionTitle: 'Deposit policy',
        prompt: 'What should happen to an appointment deposit when a booking is cancelled?',
        type: 'single-choice',
        options: [
          {
            id: 'refund-before-window',
            label: 'Refund it when cancelled before the policy window',
          },
          { id: 'always-retain', label: 'Keep the deposit for any cancellation' },
          { id: 'business-policy', label: 'Let each business set its own refund policy' },
        ],
      }),
    )
  }

  if (
    selected('SHOP-SELLERS', 'approved-sellers') ||
    selected('SHOP-SELLERS', 'open-marketplace')
  ) {
    candidates.push(
      makeAdaptiveQuestion({
        id: 'SHOP-SELLER-ONBOARDING',
        sectionTitle: 'Seller onboarding',
        prompt: 'When may a seller publish products in the marketplace?',
        type: 'single-choice',
        options: [
          { id: 'after-review', label: 'After the marketplace team approves the seller' },
          { id: 'after-verification', label: 'After the seller completes account verification' },
          { id: 'immediately', label: 'Immediately after registration' },
        ],
      }),
    )
  }

  if (selected('SHOP-INVENTORY', 'external-inventory')) {
    candidates.push(
      makeAdaptiveQuestion({
        id: 'SHOP-INVENTORY-CONFLICTS',
        sectionTitle: 'Inventory conflicts',
        prompt: 'What should happen when an external inventory system reports an unavailable item?',
        type: 'single-choice',
        options: [
          { id: 'block-checkout', label: 'Block checkout until stock is available' },
          { id: 'notify-seller', label: 'Ask the seller to resolve the stock conflict' },
          { id: 'backorder', label: 'Allow the customer to place a backorder' },
        ],
      }),
    )
  }

  if (
    selected('FIN-RECURRING-TRANSACTIONS', 'yes-all') ||
    selected('FIN-RECURRING-TRANSACTIONS', 'yes-selected')
  ) {
    candidates.push(
      makeAdaptiveQuestion({
        id: 'FIN-RECURRING-CONTROL',
        sectionTitle: 'Recurring transaction controls',
        prompt: 'What should users be able to do with a recurring transaction rule?',
        type: 'multiple-choice',
        options: [
          { id: 'edit-next-occurrence', label: 'Edit the next occurrence' },
          { id: 'pause-resume', label: 'Pause and resume the rule' },
          { id: 'end-date', label: 'Set an end date or number of occurrences' },
        ],
      }),
    )
  }

  return candidates
    .filter((question) => !existingIds.has(question.id))
    .map((question) => ({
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
