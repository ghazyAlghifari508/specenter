import {
  createEmptyAnswer,
  DEFAULT_DISCOVERY_QUESTIONS,
  type DiscoveryAnswer,
  type DiscoveryCategoryKey,
  type DiscoveryQuestion,
  resolveAnswerLabels,
} from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'
import { isNounPhrase, listedActions, outlineIdea } from './idea-outline'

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

/** Deterministic classification used only to seed legacy projects without a draft. */
export function classifyIdeaMetadata(ideaText: string): {
  categoryKey: DiscoveryCategoryKey
  inferredName: string
  analysisSummary: string
} {
  const analysis = classifyIdeaBase(ideaText)
  return {
    categoryKey: analysis.categoryKey,
    inferredName: analysis.inferredName,
    analysisSummary: analysis.analysisSummary,
  }
}

function classifyIdeaBase(ideaText: string): {
  categoryKey: DiscoveryCategoryKey
  inferredName: string
  analysisSummary: string
  questions: DiscoveryQuestion[]
} {
  const lower = ideaText.toLowerCase()
  // Constraints such as "without marketplace discovery" or "no online store"
  // describe explicit exclusions, not the project's domain. Classify only the
  // affirmative scope so excluded capabilities do not pick the wrong question
  // bank (for example, an appointment booking product was classified as
  // ecommerce because its constraints mentioned a marketplace).
  const classificationText = lower.replace(/\b(?:without|no|not|excluding)\b[^.!?;]*/g, ' ')

  const isFinance =
    /\b(fintrack|finance|expense|expenses|budget|budgeting|spending|transaction|transactions|ledger|cashflow)\b/.test(
      classificationText,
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
      classificationText,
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
    /\b(ecommerce|e-commerce|marketplace|seller|vendor|storefront|cart|checkout|catalog|merchandise|shop|online store)\b/.test(
      classificationText,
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

  const isAppointment =
    /\b(appointment|appointments|booking|bookings|reservation|reservations|salon|clinic scheduling)\b/.test(
      classificationText,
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
      classificationText,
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
    // A required question cannot offer an optional decline. Deriving this from
    // `options.required` directly turned the default (`undefined`) into `true`,
    // producing required questions that also allowed "nothing else".
    allowNothingElse: options.required === false,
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
      pattern: /\b(learning|education|course|lesson|quiz|instructor|training)\b/i,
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

function getFixedAnswerContext(
  ideaText: string,
  answers: Record<string, DiscoveryAnswer>,
  platform?: ProjectPlatform,
): string {
  const questions = buildContextualDefaultQuestions({
    ideaText,
    answers,
    ...(platform ? { platform } : {}),
  })
  return questions
    .flatMap((question) => {
      const answer = answers[question.id]
      if (!answer) {
        return []
      }
      const selectedLabels = resolveAnswerLabels(question, answer)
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
  platform?: ProjectPlatform
}): DiscoveryQuestion[] {
  const analysis = classifyIdeaBase(options.ideaText)
  const candidateQuestions = getAdaptiveFixtureCandidates(
    options.ideaText,
    analysis.categoryKey,
    analysis.inferredName,
  )
  const projectContext = `${options.ideaText} ${getFixedAnswerContext(
    options.ideaText,
    options.answers,
    options.platform,
  )}`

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

function getIdeaAndAnswerContext(
  ideaText: string,
  answers: Record<string, DiscoveryAnswer>,
  questions: DiscoveryQuestion[] = [],
): string {
  const questionById = new Map(questions.map((question) => [question.id, question]))
  return [
    ideaText,
    ...Object.values(answers).flatMap((answer) => {
      const question =
        questionById.get(answer.questionId) ??
        DEFAULT_DISCOVERY_QUESTIONS.find((candidate) => candidate.id === answer.questionId)
      return [
        answer.freeText,
        answer.otherText,
        ...answer.customItems,
        // Internal option ids are not user content. Including them made
        // identifiers such as `marketplace-product-catalog` look like a
        // marketplace requirement and changed later question options after
        // the user answered an earlier question.
        ...(question ? resolveAnswerLabels(question, answer) : []),
      ]
    }),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

function buildTargetUserOptions(ideaText: string, category: DiscoveryCategoryKey) {
  const idea = ideaText.toLowerCase()

  if (category === 'finance-fintrack') {
    const first = /\b(?:university|college) students?\b/.test(idea)
      ? {
          id: 'finance-student-expenses',
          label: 'University students struggling to track daily expenses',
        }
      : /\bfreelancers?\b/.test(idea)
        ? {
            id: 'finance-freelancer-income',
            label: 'Freelancers managing irregular income and expenses',
          }
        : {
            id: 'finance-individual-expenses',
            label: 'Individuals who need a clearer view of daily spending',
          }

    return [
      first,
      {
        id: 'finance-budget-planning',
        label: 'People learning to plan and manage a monthly budget',
      },
      {
        id: 'finance-spreadsheet-replacement',
        label: 'People replacing manual spreadsheet tracking',
      },
      {
        id: 'finance-irregular-income',
        label: 'People managing income that changes from month to month',
      },
    ]
  }

  if (category === 'appointments') {
    return [
      {
        id: 'booking-salon-workflow',
        label: 'Salon owners managing appointments through messaging apps',
      },
      {
        id: 'booking-customer-availability',
        label: 'Customers struggling to find available appointment times',
      },
      {
        id: 'booking-small-businesses',
        label: 'Small service businesses replacing manual booking systems',
      },
      {
        id: 'booking-independent-professionals',
        label: 'Independent professionals managing their own schedules',
      },
    ]
  }

  if (category === 'ecommerce') {
    const multiVendor =
      /\b(?:multi[- ]vendor|marketplace|multiple sellers|independent makers)\b/.test(idea)
    return multiVendor
      ? [
          {
            id: 'marketplace-independent-sellers',
            label: 'Independent sellers reaching more customers',
          },
          {
            id: 'marketplace-shoppers',
            label: 'Shoppers comparing products from different sellers',
          },
          {
            id: 'marketplace-small-brands',
            label: 'Small brands managing online product listings',
          },
          {
            id: 'marketplace-local-makers',
            label: 'Local makers looking for a shared sales channel',
          },
        ]
      : [
          { id: 'store-small-business', label: 'Small businesses managing an online catalog' },
          { id: 'store-shoppers', label: 'Customers looking for a simpler way to shop online' },
          { id: 'store-operations', label: 'Store teams replacing manual order tracking' },
          { id: 'store-repeat-customers', label: 'Returning customers finding products they need' },
        ]
  }

  if (category === 'learning') {
    return [
      {
        id: 'learning-independent-learners',
        label: 'Learners keeping track of lessons and progress',
      },
      {
        id: 'learning-instructors',
        label: 'Instructors organizing and publishing course materials',
      },
      {
        id: 'learning-training-teams',
        label: 'Training teams supporting consistent learning paths',
      },
      { id: 'learning-course-creators', label: 'Course creators reaching learners online' },
    ]
  }

  if (category === 'project-management') {
    return [
      { id: 'team-task-owners', label: 'Teams that need clear task ownership and status' },
      { id: 'team-project-leads', label: 'Project leads keeping milestones visible' },
      { id: 'team-cross-functional', label: 'Collaborators coordinating work across a team' },
      { id: 'team-independent', label: 'People organizing their own project work' },
    ]
  }

  const workflow = buildWorkflowUserOptions(ideaText)
  const named = outlineIdea(ideaText).flatMap(({ actor, capabilities: [first] }) =>
    first
      ? [
          {
            id: `idea-actor-${optionSlug(actor)}`,
            label: `${actor} who need to ${first.charAt(0).toLowerCase()}${first.slice(1)}`,
          },
        ]
      : [],
  )
  if (named.length === 0) return workflow
  const namesAudience = /\b(?:for|helping|used by)\s+[^,.]+/i.test(ideaText)
  return [
    ...uniqueById(named).slice(0, 4),
    ...workflow.filter(
      (option) =>
        option.id === 'generic-replace-manual' ||
        (namesAudience && option.id === 'generic-primary-users'),
    ),
  ]
}

function optionSlug(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function uniqueById<T extends { id: string }>(options: T[]): T[] {
  return [...new Map(options.map((option) => [option.id, option])).values()]
}

function buildWorkflowUserOptions(ideaText: string) {
  // "for one person to keep …" names the audience first and then its goal.
  const target = ideaText
    .match(/\b(?:for|helping|used by)\s+([^,.]+)/i)?.[1]
    ?.split(/\s+(?:to|who|that)\s+/i)[0]
    ?.trim()
  const subject = target && isNounPhrase(target) ? target : 'people organizing their work'
  return [
    { id: 'generic-primary-users', label: `${capitalize(subject)} looking for a clearer workflow` },
    { id: 'generic-replace-manual', label: 'People replacing a time-consuming manual process' },
    {
      id: 'generic-find-information',
      label: 'People who need to find important information quickly',
    },
    { id: 'generic-coordinate-work', label: 'People coordinating related work in one place' },
  ]
}

function capitalize(value: string): string {
  return value.length > 0 ? `${value[0]!.toUpperCase()}${value.slice(1)}` : value
}

function buildCategoryCapabilityOptions(
  ideaText: string,
  context: string,
  category: DiscoveryCategoryKey,
) {
  if (category === 'finance-fintrack') {
    const options = [
      { id: 'finance-income-expenses', label: 'Income and expense tracking' },
      { id: 'finance-transaction-categories', label: 'Transaction categories' },
      { id: 'finance-monthly-budgets', label: 'Monthly budgets' },
      { id: 'finance-recurring-transactions', label: 'Recurring transaction rules' },
      { id: 'finance-spending-reports', label: 'Spending reports' },
      { id: 'finance-transaction-history', label: 'Transaction history' },
      { id: 'finance-export-records', label: 'Export financial records' },
    ]
    const excludesRecurring =
      /\b(?:no|without|exclude(?:d)?|not required)\b.{0,35}\brecurring transactions?\b/i.test(
        context,
      )
    return options.filter(
      (option) => !(excludesRecurring && option.id === 'finance-recurring-transactions'),
    )
  }

  if (category === 'appointments') {
    const options = [
      { id: 'booking-service-list', label: 'Service listings with durations' },
      { id: 'booking-availability', label: 'Available appointment times' },
      { id: 'booking-customer-booking', label: 'Online appointment booking' },
      { id: 'booking-customer-records', label: 'Customer and appointment history' },
      { id: 'booking-reminders', label: 'Appointment confirmations and reminders' },
      { id: 'booking-reschedule', label: 'Appointment cancellation and rescheduling' },
    ]
    if (/\b(?:deposit|online payment|pay online|card payment)\b/i.test(context)) {
      options.push({ id: 'booking-online-payments', label: 'Online deposits or payments' })
    }
    return options
  }

  if (category === 'ecommerce') {
    const multiVendor =
      /\b(?:multi[- ]vendor|marketplace|multiple sellers|independent makers)\b/i.test(context)
    const singleVendor =
      /\b(?:single[- ]vendor|one seller|one business is the only seller)\b/i.test(context)
    return [
      { id: 'marketplace-product-catalog', label: 'Product catalog' },
      { id: 'marketplace-product-search', label: 'Product search and filters' },
      { id: 'marketplace-shopping-cart', label: 'Shopping cart' },
      { id: 'marketplace-checkout', label: 'Checkout' },
      ...(multiVendor && !singleVendor
        ? [{ id: 'marketplace-seller-management', label: 'Seller management' }]
        : []),
      { id: 'marketplace-order-tracking', label: 'Order tracking' },
      { id: 'marketplace-reviews', label: 'Customer reviews' },
      { id: 'marketplace-inventory', label: 'Inventory management' },
    ]
  }

  if (category === 'learning') {
    return [
      { id: 'learning-course-catalog', label: 'Course catalog and search' },
      { id: 'learning-lesson-progress', label: 'Lesson progress tracking' },
      { id: 'learning-quizzes', label: 'Quizzes and knowledge checks' },
      { id: 'learning-course-materials', label: 'Course materials and lesson content' },
      { id: 'learning-certificates', label: 'Course completion certificates' },
      { id: 'learning-instructor-updates', label: 'Instructor updates for learners' },
    ]
  }

  if (category === 'project-management') {
    return [
      { id: 'team-task-list', label: 'Task creation and status tracking' },
      { id: 'team-assignments', label: 'Task ownership and assignments' },
      { id: 'team-milestones', label: 'Project milestones and due dates' },
      { id: 'team-comments', label: 'Comments on shared work' },
      { id: 'team-notifications', label: 'Updates for assigned work' },
      { id: 'team-progress-reports', label: 'Project progress summaries' },
    ]
  }

  const listed = uniqueById(
    [
      ...outlineIdea(ideaText).flatMap((entry) => entry.capabilities),
      ...listedActions(ideaText),
    ].map((label) => ({ id: `idea-capability-${optionSlug(label)}`, label })),
  )
  return listed.length >= 2 ? listed.slice(0, 10) : buildWorkflowCapabilityOptions(ideaText)
}

function buildWorkflowCapabilityOptions(ideaText: string) {
  const subject = ideaText.match(
    /\b(?:app|application|tool|platform)\s+(?:for|to)\s+([^,.]+)/i,
  )?.[1]
  const named = subject?.trim()
  const target = named && isNounPhrase(named) ? named : 'the main workflow'
  return [
    { id: 'generic-create-records', label: `Create and update ${target}` },
    { id: 'generic-organize-records', label: `Organize ${target} with clear categories` },
    { id: 'generic-search-records', label: `Search and filter ${target}` },
    { id: 'generic-view-history', label: `Review a history of ${target}` },
  ]
}

function buildPlatformCapabilityOption(
  platform?: ProjectPlatform,
): { id: string; label: string } | null {
  if (platform === 'web') {
    return {
      id: 'platform-web-responsive-accessibility',
      label: 'Responsive and accessible browser experience',
    }
  }
  if (platform === 'mobile') {
    return {
      id: 'platform-mobile-offline-device',
      label: 'Offline access and device-ready behavior',
    }
  }
  return null
}

function buildCapabilityOptions(
  ideaText: string,
  context: string,
  category: DiscoveryCategoryKey,
  platform?: ProjectPlatform,
) {
  const options = buildCategoryCapabilityOptions(ideaText, context, category)
  const platformOption = buildPlatformCapabilityOption(platform)
  return platformOption ? [...options, platformOption] : options
}

function buildPriorityOptions(platform?: ProjectPlatform) {
  const source =
    DEFAULT_DISCOVERY_QUESTIONS.find((question) => question.id === 'BL05')?.options ?? []
  return source.map((option) =>
    option.id === 'mobile-experience' && platform === 'web'
      ? { ...option, label: 'Responsive web experience' }
      : { ...option },
  )
}

function buildConstraintPlaceholder(platform?: ProjectPlatform): string | null {
  if (platform === 'web') {
    return 'Describe browser support, accessibility, integration, or other constraints...'
  }
  if (platform === 'mobile') {
    return 'Describe offline needs, device permissions, store requirements, or other constraints...'
  }
  return null
}

function buildConstraintOptions(ideaText: string, context: string, category: DiscoveryCategoryKey) {
  const idea = ideaText.toLowerCase()
  let options: Array<{ id: string; label: string }> = []

  if (category === 'finance-fintrack') {
    options = [
      { id: 'finance-private-records', label: 'Keep each person’s financial records private' },
      ...(/\b(?:mobile|phone|android|ios)\b/i.test(idea)
        ? [{ id: 'finance-mobile-first', label: 'Keep the experience mobile-first' }]
        : []),
      { id: 'finance-low-cost', label: 'Keep operating costs low' },
      { id: 'finance-offline-access', label: 'Allow users to review records offline' },
      { id: 'finance-no-bank-sync', label: 'No bank synchronization' },
      { id: 'finance-no-investments', label: 'No investment features' },
      ...(/\b(?:supports?|includes?|tracks?|records?|allows?|with)\b.{0,35}\brecurring transactions?\b/i.test(
        idea,
      )
        ? [{ id: 'finance-no-recurring-transactions', label: 'No recurring transactions' }]
        : []),
    ]
    if (/\b(?:shared|household|family)\b/i.test(context)) {
      options = options.filter((option) => option.id !== 'finance-private-records')
      options.unshift({
        id: 'finance-shared-household-records',
        label: 'Support shared household financial records',
      })
    }
  } else if (category === 'appointments') {
    options = [
      { id: 'booking-business-hours', label: 'Businesses control their available hours' },
      { id: 'booking-clear-cancellations', label: 'Set clear cancellation and rescheduling rules' },
      { id: 'booking-no-online-payments', label: 'No online payments' },
      { id: 'booking-single-location', label: 'Start with one service location' },
    ]
  } else if (category === 'ecommerce') {
    const multiVendor =
      /\b(?:multi[- ]vendor|marketplace|multiple sellers|independent makers)\b/i.test(context)
    options = [
      ...(multiVendor
        ? [
            {
              id: 'marketplace-seller-approval',
              label: 'Review sellers before they publish products',
            },
          ]
        : [{ id: 'store-single-vendor', label: 'One business manages the product catalog' }]),
      { id: 'store-clear-returns', label: 'Show clear order and return information' },
      { id: 'store-no-guest-checkout', label: 'Require an account before checkout' },
    ]
  } else if (category === 'learning') {
    options = [
      { id: 'learning-self-paced', label: 'Let learners study at their own pace' },
      { id: 'learning-mobile-access', label: 'Make course materials easy to use on mobile' },
      { id: 'learning-no-certificates', label: 'No completion certificates in the first release' },
    ]
  } else if (category === 'project-management') {
    options = [
      { id: 'team-small-release', label: 'Keep the first release focused on core team workflows' },
      { id: 'team-no-integrations', label: 'No external integrations in the first release' },
      { id: 'team-mobile-access', label: 'Make project updates easy to review on mobile' },
    ]
  } else {
    options = [
      { id: 'generic-core-workflow', label: 'Keep the first release focused on the main workflow' },
      { id: 'generic-no-integrations', label: 'No external integrations in the first release' },
      ...(/\b(?:mobile|phone|android|ios)\b/i.test(idea)
        ? [{ id: 'generic-mobile-first', label: 'Keep the experience mobile-first' }]
        : []),
    ]
  }

  if (/\bno\s+(?:online )?payments?\b/i.test(context)) {
    options = options.filter((option) => !/payment/i.test(option.label))
  }

  return [...options, { id: 'no-additional-requirements', label: 'No additional requirements' }]
}

const SERVICE_APPOINTMENT =
  /\b(?:appointments?|salons?|barber(?:shop)?s?|clinics?|therapists?|stylists?|consultations?|scheduling)\b/i

// A booking word alone does not make an idea a service-appointment product: a
// hotel or table reservation states its own people and capabilities.
function resolveOptionBank(ideaText: string, category: DiscoveryCategoryKey): DiscoveryCategoryKey {
  if (category !== 'appointments' || SERVICE_APPOINTMENT.test(ideaText)) return category
  return outlineIdea(ideaText).length > 0 ? 'generic' : category
}

// Drafts saved before the options followed the idea hold the earlier ids; keep
// offering the ones a draft already selected so it stays valid.
function keepSelected(
  offered: Array<{ id: string; label: string }>,
  earlier: Array<{ id: string; label: string }>,
  answer: DiscoveryAnswer | undefined,
) {
  return uniqueById([
    ...offered,
    ...earlier.filter((option) => answer?.selectedIds.includes(option.id)),
  ])
}

/**
 * Deterministic project-specific choices for the three baseline questions that
 * use selectable bubbles. Their IDs and ordering remain stable while navigating.
 */
export function buildContextualDefaultQuestions(options: {
  ideaText: string
  answers: Record<string, DiscoveryAnswer>
  /** Canonical project platform; omitted only by legacy callers without a project. */
  platform?: ProjectPlatform
}): DiscoveryQuestion[] {
  const analysis = classifyIdeaBase(options.ideaText)
  const capabilityContext = getIdeaAndAnswerContext(
    options.ideaText,
    Object.fromEntries(
      Object.entries(options.answers).filter(([questionId]) =>
        ['BL01', 'BL02', 'BL03'].includes(questionId),
      ),
    ),
  )
  const constraintContext = getIdeaAndAnswerContext(
    options.ideaText,
    Object.fromEntries(
      Object.entries(options.answers).filter(([questionId]) => questionId !== 'BL06'),
    ),
  )

  const bank = resolveOptionBank(options.ideaText, analysis.categoryKey)
  const reclassified = bank !== analysis.categoryKey

  return DEFAULT_DISCOVERY_QUESTIONS.map((question) => {
    if (question.id === 'BL01') {
      const earlier =
        bank === 'generic'
          ? [
              ...buildWorkflowUserOptions(options.ideaText),
              ...(reclassified
                ? buildTargetUserOptions(options.ideaText, analysis.categoryKey)
                : []),
            ]
          : []
      return {
        ...question,
        options: keepSelected(
          buildTargetUserOptions(options.ideaText, bank),
          earlier,
          options.answers.BL01,
        ),
      }
    }
    if (question.id === 'BL04') {
      const earlier =
        bank === 'generic'
          ? [
              ...buildWorkflowCapabilityOptions(options.ideaText),
              ...(reclassified
                ? buildCategoryCapabilityOptions(
                    options.ideaText,
                    capabilityContext,
                    analysis.categoryKey,
                  )
                : []),
            ]
          : []
      return {
        ...question,
        options: keepSelected(
          buildCapabilityOptions(options.ideaText, capabilityContext, bank, options.platform),
          earlier,
          options.answers.BL04,
        ),
      }
    }
    if (question.id === 'BL05') {
      return { ...question, options: buildPriorityOptions(options.platform) }
    }
    if (question.id === 'BL06') {
      const placeholder = buildConstraintPlaceholder(options.platform)
      const earlier = reclassified
        ? buildConstraintOptions(options.ideaText, constraintContext, analysis.categoryKey)
        : []
      return {
        ...question,
        ...(placeholder ? { placeholder } : {}),
        options: keepSelected(
          buildConstraintOptions(options.ideaText, constraintContext, bank),
          earlier,
          options.answers.BL06,
        ),
      }
    }
    return { ...question, options: question.options.map((option) => ({ ...option })) }
  })
}

function scoreOption(label: string, context: string): number {
  const stopWords = new Set([
    'and',
    'the',
    'with',
    'from',
    'that',
    'this',
    'into',
    'their',
    'users',
    'user',
    'should',
    'which',
    'what',
    'how',
    'will',
    'can',
    'for',
    'your',
    'when',
    'where',
    'each',
    'other',
  ])
  const words = label.toLowerCase().match(/[a-z0-9]+/g) ?? []
  return words.reduce((score, word) => {
    if (word.length < 4 || stopWords.has(word)) {
      return score
    }
    return score + (new RegExp(`\\b${word}\\b`, 'i').test(context) ? 1 : 0)
  }, 0)
}

function getTextRecommendation(ideaText: string, question: DiscoveryQuestion): string {
  const prompt = question.prompt.toLowerCase()
  if (/cannot be completed|error|exception|recovery/.test(prompt)) {
    return 'Explain what needs attention, preserve information already entered, and let the user correct the issue before continuing.'
  }
  if (/finance|transaction|budget|spending/.test(`${ideaText} ${prompt}`.toLowerCase())) {
    return 'Let users record a transaction, review a clear monthly spending summary, and correct an entry without losing its history.'
  }
  if (/booking|appointment|schedule|availability/.test(`${ideaText} ${prompt}`.toLowerCase())) {
    return 'Let customers choose an available service time, receive a clear confirmation, and manage a reschedule from one booking flow.'
  }
  if (/marketplace|seller|product|order/.test(`${ideaText} ${prompt}`.toLowerCase())) {
    return 'Let shoppers find a product, review its details, and follow the order after checkout.'
  }
  if (/course|learner|lesson|learning/.test(`${ideaText} ${prompt}`.toLowerCase())) {
    return 'Let learners resume a lesson, see their progress, and know what to complete next.'
  }
  if (/task|project|team|milestone/.test(`${ideaText} ${prompt}`.toLowerCase())) {
    return 'Keep task ownership and status clear so the team can see what needs attention next.'
  }
  return 'Keep the main workflow focused, show users what changed, and let them review or correct their work.'
}

function getConstraintCompatibleOptions(question: DiscoveryQuestion, context: string) {
  const normalizedContext = context.replace(/[-_]+/g, ' ')
  const excludesRecurring =
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,35}\brecurring transactions?\b/i.test(
      normalizedContext,
    )
  const excludesBankSync =
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,45}\bbank\s+(?:account\s+)?(?:sync|synchronization|connection|integration)\b/i.test(
      normalizedContext,
    )
  const excludesOnlinePayments =
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,35}\bonline payments?\b/i.test(
      normalizedContext,
    )
  const excludesIntegrations =
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,30}\b(?:external )?integrations?\b/i.test(
      normalizedContext,
    )

  return question.options.filter((option) => {
    const label = option.label.toLowerCase()
    if (excludesRecurring && /\brecurring transactions?\b/.test(label) && !/\bno\b/.test(label)) {
      return false
    }
    if (
      excludesBankSync &&
      /\b(?:bank account|bank synchronization|connect(?:ing)? banks?|financial institution)\b/.test(
        label,
      ) &&
      !/\bno\b/.test(label)
    ) {
      return false
    }
    if (excludesOnlinePayments && /\bonline payments?\b/.test(label) && !/\bno\b/.test(label)) {
      return false
    }
    if (excludesIntegrations && /\b(?:integration|integrate|connect to)\b/.test(label)) {
      return false
    }
    return true
  })
}

/** Context-aware mock response used behind the Discovery service boundary. */
export function buildDiscoveryRecommendation(options: {
  ideaText: string
  question: DiscoveryQuestion
  answers: Record<string, DiscoveryAnswer>
  questions?: DiscoveryQuestion[]
}): DiscoveryAnswer {
  const { ideaText, question, answers } = options
  const context = getIdeaAndAnswerContext(ideaText, answers, options.questions)
  const compatibleOptions = getConstraintCompatibleOptions(question, context)
  const recommendation = createEmptyAnswer(question.id)
  recommendation.provenance = 'recommended'
  recommendation.recommendationConfirmed = false

  if (question.type === 'single-choice') {
    let preferredId: string | undefined
    if (question.id === 'BL02') {
      preferredId = /\bspreadsheet|document\b/i.test(context)
        ? 'spreadsheets-documents'
        : /\bexisting application|software|app\b/i.test(context)
          ? 'existing-application'
          : 'manual-process'
    } else if (question.id === 'BL03') {
      preferredId = 'save-time'
    } else if (question.id === 'FIN-RECURRING-TRANSACTIONS') {
      preferredId = /\bno\s+recurring transactions?\b/i.test(context)
        ? 'no'
        : /\brecurring|repeat(?:ing)? transactions?\b/i.test(ideaText)
          ? 'yes-all'
          : 'no'
    } else if (question.id === 'FIN-PRIVACY') {
      preferredId = /\bshared|household|family\b/i.test(context) ? 'shared-workspace' : 'owner-only'
    } else if (question.id === 'DQ04') {
      const suggestsPersonalAndShared =
        /\bpersonal\b.{0,28}\bshared\b|\bshared\b.{0,28}\bpersonal\b/i.test(context)
      const suggestsSharedRecords =
        /\b(?:shared (?:financial )?records|shared accounts|household|family members)\b/i.test(
          context,
        )
      preferredId = suggestsPersonalAndShared
        ? 'personal-and-shared-records'
        : suggestsSharedRecords
          ? 'shared-family-records'
          : 'private-records'
    }

    const preferred = compatibleOptions.find((option) => option.id === preferredId)
    const scored = compatibleOptions
      .map((option) => ({ option, score: scoreOption(option.label, context) }))
      .sort((left, right) => right.score - left.score)
    const fallback =
      compatibleOptions.find((option) =>
        /\bmanual|owner only|no (?:online )?payment/i.test(option.label),
      ) ?? compatibleOptions[Math.floor(compatibleOptions.length / 2)]
    const chosen = preferred ?? (scored[0]?.score ? scored[0].option : fallback)

    if (chosen) {
      recommendation.selectedIds = [chosen.id]
    } else if (question.allowOther) {
      recommendation.otherSelected = true
      recommendation.otherText = getTextRecommendation(ideaText, question)
    }
  } else if (question.type === 'multiple-choice') {
    if (question.id === 'BL06') {
      const existingConstraints = answers.BL06
      const validExistingIds = (existingConstraints?.selectedIds ?? []).filter(
        (id) =>
          id !== 'no-additional-requirements' &&
          compatibleOptions.some((option) => option.id === id),
      )
      const preserveExistingAnswer =
        validExistingIds.length > 0 || existingConstraints?.otherSelected
      recommendation.selectedIds = preserveExistingAnswer
        ? validExistingIds
        : ['no-additional-requirements']
      recommendation.otherSelected = Boolean(existingConstraints?.otherSelected)
      recommendation.otherText = existingConstraints?.otherSelected
        ? existingConstraints.otherText
        : ''
    } else {
      const ranked = compatibleOptions
        .filter((option) => !(question.exclusiveOptionIds ?? []).includes(option.id))
        .map((option) => ({ option, score: scoreOption(option.label, context) }))
        .sort((left, right) => right.score - left.score)
      const limit = question.id === 'BL04' ? 3 : 2
      const matches = ranked.filter((candidate) => candidate.score > 0).slice(0, limit)
      const defaults =
        question.id === 'BL04' ? compatibleOptions.slice(0, 3) : compatibleOptions.slice(0, 2)
      recommendation.selectedIds = (
        matches.length > 0 ? matches.map(({ option }) => option) : defaults
      ).map((option) => option.id)
    }
  } else if (question.type === 'editable-list') {
    const defaults = question.options.slice(0, 2).map((option) => option.label)
    recommendation.customItems =
      defaults.length > 0
        ? defaults
        : [
            'Keep the main workflow easy to complete',
            'Let users review and correct saved information',
          ]
  } else {
    recommendation.freeText = getTextRecommendation(ideaText, question)
  }

  return recommendation
}

export interface DiscoveryRequirementConflict {
  id: string
  questionId: string
  originalRequirement: string
  currentRequirement: string
}

/** Detects only clear scope changes with explicit opposing language. */
export function detectDiscoveryConflicts(options: {
  ideaText: string
  questions: DiscoveryQuestion[]
  answers: Record<string, DiscoveryAnswer>
}): DiscoveryRequirementConflict[] {
  const { ideaText, questions, answers } = options
  const answerText = questions
    .flatMap((question) => {
      const answer = answers[question.id]
      if (!answer || answer.uncertain) {
        return []
      }
      const selected = question.options
        .filter((option) => answer.selectedIds.includes(option.id))
        .map((option) => option.label)
      return [
        ...selected,
        answer.otherSelected ? answer.otherText : '',
        ...answer.customItems,
        answer.freeText,
      ]
    })
    .join(' ')
  const conflicts: DiscoveryRequirementConflict[] = []

  const ideaIncludesRecurring =
    /\b(?:supports?|includes?|tracks?|records?|allows?|with)\b.{0,40}\brecurring transactions?\b/i.test(
      ideaText,
    ) &&
    !/\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,35}\brecurring transactions?\b/i.test(
      ideaText,
    )

  if (
    ideaIncludesRecurring &&
    /\b(?:no|without|exclude(?:d)?|not required|not needed)\b.{0,35}\brecurring transactions?\b/i.test(
      answerText,
    )
  ) {
    const question = questions.find((candidate) =>
      /\brecurring transactions?\b/i.test(
        [candidate.prompt, ...candidate.options.map((option) => option.label)].join(' '),
      ),
    )
    if (question) {
      conflicts.push({
        id: 'recurring-transactions-updated',
        questionId: question.id,
        originalRequirement: 'Your original idea included recurring transactions.',
        currentRequirement: 'Your current answer excludes recurring transactions.',
      })
    }
  }

  if (
    /\bindividual\s+(?:financial\s+)?(?:accounts|records)\s+only\b/i.test(ideaText) &&
    /\b(?:shared|household|family)\b.{0,40}\b(?:records|accounts|workspace|spending)\b/i.test(
      answerText,
    )
  ) {
    const question = questions.find((candidate) => {
      const answer = answers[candidate.id]
      return Boolean(
        answer &&
        (candidate.options.some(
          (option) =>
            answer.selectedIds.includes(option.id) &&
            /\b(?:shared|household|family)\b.{0,40}\b(?:records|accounts|workspace|spending)\b/i.test(
              option.label,
            ),
        ) ||
          (answer.otherSelected &&
            /\b(?:shared|household|family)\b.{0,40}\b(?:records|accounts|workspace|spending)\b/i.test(
              answer.otherText,
            ))),
      )
    })
    if (question) {
      conflicts.push({
        id: 'individual-records-updated-to-shared',
        questionId: question.id,
        originalRequirement: 'Your original idea limited financial records to individual accounts.',
        currentRequirement: 'Your current answer includes shared household records.',
      })
    }
  }

  return conflicts
}
