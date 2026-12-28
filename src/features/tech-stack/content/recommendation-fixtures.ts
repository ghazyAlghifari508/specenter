import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  type FeatureSeedNode,
  type ProjectTechStackDraft,
  type RecommendationTemplateKey,
  type StackCategoryDefinition,
  type StackSelectionItem,
  type TechStackBaseline,
  type TechnologyDefinition,
} from '@/schemas/tech-stack'
import { CORE_CATEGORY_DEFINITIONS } from './technology-catalog'
import { decomposeFeatureSeedNodes } from './feature-decomposition'
import { extractConfirmedCapabilities, slugifyCapability } from './confirmed-scope-capabilities'

export type RecommendationMode = 'complete' | 'partial' | 'manual-only'

export type ProductDomain =
  | 'finance'
  | 'booking'
  | 'marketplace'
  | 'education'
  | 'content'
  | 'internal-tool'
  | 'support'
  | 'generic'

export type ApplicationPlatform =
  | 'web'
  | 'mobile'
  | 'desktop'
  | 'backend-api'
  | 'multi-platform'
  | 'unspecified'

export interface ProjectContextClassification {
  productDomains: ProductDomain[]
  platform: ApplicationPlatform
}

function getConfirmedDiscoveryText(confirmed: ConfirmedDiscoveryContext): string {
  return `${confirmed.projectName} ${confirmed.ideaText} ${confirmed.items
    .map((item) => `${item.prompt} ${item.displayValue}`)
    .join(' ')}`.toLowerCase()
}

export function classifyProjectContext(
  confirmed: ConfirmedDiscoveryContext,
): ProjectContextClassification {
  const combined = getConfirmedDiscoveryText(confirmed)
  const domainContext = `${confirmed.ideaText} ${confirmed.items
    .map((item) => item.displayValue)
    .join(' ')}`.toLowerCase()
  const productDomains: ProductDomain[] = []

  if (
    confirmed.categoryKey === 'finance-fintrack' ||
    /\b(fintrack|personal finance|finance|financial|expense tracking|monthly budget|ledger)\b/.test(
      domainContext,
    )
  ) {
    productDomains.push('finance')
  }
  if (
    confirmed.categoryKey === 'appointments' ||
    /\b(appointment|booking|reservation|salon|clinic scheduling|service provider)\b/.test(
      domainContext,
    )
  ) {
    productDomains.push('booking')
  }
  if (
    confirmed.categoryKey === 'ecommerce' ||
    /\b(e-?commerce|marketplace|storefront|shopping cart|checkout|catalog|seller|vendor|merchant)\b/.test(
      domainContext,
    )
  ) {
    productDomains.push('marketplace')
  }
  if (
    confirmed.categoryKey === 'learning' ||
    /\b(learning|education|course|lesson|quiz|instructor|curriculum|training|campus events?|student events?)\b/.test(
      domainContext,
    )
  ) {
    productDomains.push('education')
  }
  if (
    /\b(publishing|article|blog|newsletter|media library|content management)\b/.test(domainContext)
  ) {
    productDomains.push('content')
  }
  if (
    /\b(support tickets?|support ticket|help ?desk|ticket management|ticketing|customer support|support inbox|issue tracker)\b/.test(
      domainContext,
    )
  ) {
    productDomains.push('support')
  } else if (
    /\b(internal tool|staff portal|operations dashboard|internal workflow)\b/.test(domainContext)
  ) {
    productDomains.push('internal-tool')
  }
  if (productDomains.length === 0) {
    productDomains.push('generic')
  }

  const platformQuestion = confirmed.items.find((item) =>
    /\b(platform|application type|app type|where should .* run|target device)\b/i.test(item.prompt),
  )
  const explicitPlatform = platformQuestion?.displayValue.toLowerCase() ?? ''
  const text = platformQuestion ? explicitPlatform : combined
  let platform: ApplicationPlatform = 'unspecified'

  if (
    /\b(web and mobile|mobile and web|web,? mobile|mobile,? web|multiple platforms)\b/.test(text)
  ) {
    platform = 'multi-platform'
  } else if (
    /\b(backend-only|backend only|backend api|rest api service|api service)\b/.test(text)
  ) {
    platform = 'backend-api'
  } else if (/\b(desktop application|desktop app|desktop software)\b/.test(text)) {
    platform = 'desktop'
  } else if (/\b(responsive web|web application|web app|browser-based|web platform)\b/.test(text)) {
    platform = 'web'
  } else if (
    /\b(native mobile|mobile application|mobile app|flutter|dart|ios app|android app)\b/.test(text)
  ) {
    platform = 'mobile'
  } else if (
    !platformQuestion &&
    /\b(fastapi|backend-only|microservice|rest service)\b/.test(combined)
  ) {
    platform = 'backend-api'
  }

  return { productDomains, platform }
}

function pickCategories(ids: readonly string[]): StackCategoryDefinition[] {
  return ids.map((id) => {
    const def = CORE_CATEGORY_DEFINITIONS[id]
    if (!def) {
      return {
        id,
        name: id,
        description: `Select a technology for ${id}.`,
        required: true,
        isCustom: false,
      }
    }
    return { ...def }
  })
}

export function detectRecommendationTemplate(
  confirmed: ConfirmedDiscoveryContext,
  projectPlatform?: ProjectPlatform,
): Exclude<RecommendationTemplateKey, 'manual-web'> {
  const combined = getConfirmedDiscoveryText(confirmed)
  const { productDomains, platform } = classifyProjectContext(confirmed)
  const effectivePlatform = projectPlatform ?? platform
  const domainContext = `${confirmed.ideaText} ${confirmed.items
    .map((item) => item.displayValue)
    .join(' ')}`.toLowerCase()
  const hasCampusEvents =
    productDomains.includes('education') &&
    /\b(campus events?|student events?|rsvp|event feed)\b/.test(domainContext)
  const isFinance = productDomains.includes('finance')

  if (
    projectPlatform === undefined &&
    (platform === 'backend-api' ||
      /\b(ledger api|fastapi|backend service|microservice)\b/.test(combined))
  ) {
    return isFinance ? 'ledger-api-backend' : 'backend-api'
  }
  if (
    hasCampusEvents &&
    (effectivePlatform === 'mobile' || /\b(flutter|dart|ios|android)\b/.test(combined))
  ) {
    return 'campus-hub-mobile'
  }
  if (effectivePlatform === 'mobile') {
    return 'generic-mobile'
  }
  if (isFinance) {
    return 'fintrack-web'
  }
  return 'generic-web'
}

/** Core category coverage expected for each deterministic recommendation template. */
export function getTemplateCategoryIds(templateKey: RecommendationTemplateKey): string[] {
  if (templateKey === 'campus-hub-mobile' || templateKey === 'generic-mobile') {
    return ['mobile-framework', 'programming-language', 'backend-service', 'local-storage']
  }
  if (templateKey === 'ledger-api-backend' || templateKey === 'backend-api') {
    return ['programming-language', 'backend-framework', 'database', 'deployment']
  }
  if (templateKey === 'fintrack-web' || templateKey === 'generic-web') {
    return ['frontend', 'framework', 'backend-runtime', 'database', 'orm', 'styling']
  }
  return ['frontend', 'framework', 'database', 'styling']
}

export function buildManualOnlyDraft(options: {
  projectId: string
  projectName: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  platform?: ProjectPlatform
  templateHint?: Exclude<RecommendationTemplateKey, 'manual-web'>
}): ProjectTechStackDraft {
  const discoveryRevision = computeDiscoveryRevision(options.confirmedDiscovery)
  const detected =
    options.templateHint ??
    detectRecommendationTemplate(options.confirmedDiscovery, options.platform)

  const categories: StackCategoryDefinition[] =
    detected === 'fintrack-web' || detected === 'generic-web'
      ? pickCategories(['frontend', 'framework', 'database', 'styling'])
      : pickCategories(getTemplateCategoryIds(detected))

  const selections: StackSelectionItem[] = categories.map((cat) => ({
    categoryId: cat.id,
    technologyId: null,
    recommendationStatus: 'manual',
    rationale: cat.description,
  }))

  const baseline: TechStackBaseline = {
    discoveryRevision,
    mode: 'manual-only',
    templateKey: 'manual-web',
    subtitle: `Choose technologies for each layer of ${options.projectName}.`,
    summary: '',
    reasoningGroups: [],
    items: selections,
    categories,
  }

  const customTechnologies: Record<string, TechnologyDefinition> = {}
  const stackRevision = computeStackRevision({
    categories,
    selections,
    customTechnologies,
  })

  return {
    projectId: options.projectId,
    discoveryRevision,
    stackRevision,
    categories,
    baseline,
    selections,
    customTechnologies,
    compatibility: {
      stackRevision,
      status: 'not-checked',
      issues: [],
    },
    updatedAt: new Date().toISOString(),
  }
}

export function buildRecommendedBaseline(options: {
  projectName: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  platform?: ProjectPlatform
  mode?: Exclude<RecommendationMode, 'manual-only'>
}): TechStackBaseline {
  const { projectName, confirmedDiscovery, platform, mode = 'complete' } = options
  const discoveryRevision = computeDiscoveryRevision(confirmedDiscovery)
  const templateKey = detectRecommendationTemplate(confirmedDiscovery, platform)
  const requirementContext = `${confirmedDiscovery.ideaText} ${confirmedDiscovery.items
    .map((item) => item.displayValue)
    .join(' ')}`.toLocaleLowerCase()
  const offlineStorageRequired = /\boffline\b|local cache|on-device storage/.test(
    requirementContext,
  )

  if (templateKey === 'campus-hub-mobile') {
    const categories = pickCategories(getTemplateCategoryIds(templateKey))
    const items: StackSelectionItem[] = [
      {
        categoryId: 'mobile-framework',
        technologyId: 'flutter',
        recommendationStatus: 'recommended',
        rationale: 'Single codebase for iOS and Android student event feeds.',
      },
      {
        categoryId: 'programming-language',
        technologyId: 'dart',
        recommendationStatus: 'recommended',
        rationale: 'Native compilation and type-safe UI state management.',
      },
      {
        categoryId: 'backend-service',
        technologyId: 'firebase',
        recommendationStatus: 'recommended',
        rationale: 'Real-time event updates and push notifications without custom servers.',
      },
      {
        categoryId: 'local-storage',
        technologyId: 'sqlite-local',
        recommendationStatus: 'recommended',
        rationale: 'Offline access to saved campus events and organization schedules.',
      },
    ]

    return {
      discoveryRevision,
      mode: 'complete',
      templateKey: 'campus-hub-mobile',
      subtitle: `Cross-platform mobile stack recommended for ${projectName}.`,
      summary:
        'Cross-platform Flutter mobile architecture with Firebase auth/sync and local SQLite caching for campus events.',
      reasoningGroups: [
        {
          label: 'Architecture',
          text: 'Flutter + Dart compiles directly for iOS and Android from one shared codebase.',
        },
        {
          label: 'Data & sync',
          text: 'Firebase manages user sessions and real-time updates alongside offline SQLite caching.',
        },
      ],
      categories,
      items,
    }
  }

  if (templateKey === 'ledger-api-backend') {
    const categories = pickCategories(getTemplateCategoryIds(templateKey))
    const items: StackSelectionItem[] = [
      {
        categoryId: 'programming-language',
        technologyId: 'python',
        recommendationStatus: 'recommended',
        rationale: 'Strong ecosystem for financial calculations and data validation.',
      },
      {
        categoryId: 'backend-framework',
        technologyId: 'fastapi',
        recommendationStatus: 'recommended',
        rationale: 'Automatic OpenAPI schema generation and typed request validation.',
      },
      {
        categoryId: 'database',
        technologyId: 'postgresql',
        recommendationStatus: 'recommended',
        rationale: 'ACID-compliant ledger storage and relational reporting queries.',
      },
      {
        categoryId: 'deployment',
        technologyId: 'docker',
        recommendationStatus: 'recommended',
        rationale: 'Consistent local and production API environment packaging.',
      },
    ]

    return {
      discoveryRevision,
      mode: 'complete',
      templateKey: 'ledger-api-backend',
      subtitle: `Backend service stack recommended for ${projectName}.`,
      summary:
        'Python + FastAPI REST service backed by PostgreSQL and Docker for reproducible deployment.',
      reasoningGroups: [
        {
          label: 'Architecture',
          text: 'Python + FastAPI delivers typed REST handlers and OpenAPI documentation out of the box.',
        },
        {
          label: 'Data & deployment',
          text: 'PostgreSQL preserves transactional integrity while Docker standardizes runtime environments.',
        },
      ],
      categories,
      items,
    }
  }

  if (templateKey === 'backend-api') {
    const categories = pickCategories(getTemplateCategoryIds(templateKey))
    const items: StackSelectionItem[] = [
      {
        categoryId: 'programming-language',
        technologyId: 'python',
        recommendationStatus: 'recommended',
        rationale: 'A clear, maintainable language for service and API implementation.',
      },
      {
        categoryId: 'backend-framework',
        technologyId: 'fastapi',
        recommendationStatus: 'recommended',
        rationale: 'Typed request validation and generated API documentation.',
      },
      {
        categoryId: 'database',
        technologyId: mode === 'partial' ? null : 'postgresql',
        recommendationStatus: mode === 'partial' ? 'unavailable' : 'recommended',
        rationale:
          mode === 'partial'
            ? "Couldn't load a persistence recommendation. Retry or choose manually."
            : 'Relational persistence for structured service data and transactional operations.',
      },
      {
        categoryId: 'deployment',
        technologyId: 'docker',
        recommendationStatus: 'recommended',
        rationale: 'Consistent service packaging across development and deployment.',
      },
    ]
    return {
      discoveryRevision,
      mode,
      templateKey,
      subtitle: `Backend service technologies for ${projectName}.`,
      summary: 'A typed Python API stack with relational persistence and repeatable packaging.',
      reasoningGroups: [
        {
          label: 'Service architecture',
          text: 'FastAPI provides typed request validation and an OpenAPI contract.',
        },
        {
          label: 'Data & deployment',
          text: 'PostgreSQL supports structured data while Docker packages the service runtime.',
        },
      ],
      categories,
      items,
    }
  }

  if (templateKey === 'generic-mobile') {
    const categories = pickCategories(getTemplateCategoryIds(templateKey))
    const items: StackSelectionItem[] = [
      {
        categoryId: 'mobile-framework',
        technologyId: 'flutter',
        recommendationStatus: 'recommended',
        rationale: `One mobile codebase for the confirmed workflows in ${projectName}.`,
      },
      {
        categoryId: 'programming-language',
        technologyId: 'dart',
        recommendationStatus: 'recommended',
        rationale: 'A typed language supported by the selected Flutter framework.',
      },
      {
        categoryId: 'backend-service',
        technologyId: null,
        recommendationStatus: 'manual',
        rationale: 'Choose a service only if the confirmed product requires one.',
      },
      {
        categoryId: 'local-storage',
        technologyId: offlineStorageRequired ? 'sqlite-local' : null,
        recommendationStatus: offlineStorageRequired ? 'recommended' : 'manual',
        rationale: offlineStorageRequired
          ? 'SQLite supports the confirmed offline or on-device data requirement.'
          : 'Choose local storage only if offline or on-device persistence is required.',
      },
    ]
    return {
      discoveryRevision,
      mode,
      templateKey,
      subtitle: `Mobile technologies for ${projectName}.`,
      summary: 'Flutter and Dart support a shared mobile application codebase.',
      reasoningGroups: [
        {
          label: 'Application platform',
          text: 'Flutter and Dart support native iOS and Android clients from one codebase.',
        },
        {
          label: 'Project requirements',
          text: 'A backend service remains unselected until the confirmed workflows require one. Local storage is recommended only when offline or on-device persistence is stated.',
        },
      ],
      categories,
      items,
    }
  }

  const isFintrack = templateKey === 'fintrack-web'
  const categories = pickCategories([
    'frontend',
    'framework',
    'backend-runtime',
    'database',
    'orm',
    'styling',
  ])

  const completeItems: StackSelectionItem[] = [
    {
      categoryId: 'frontend',
      technologyId: 'react',
      recommendationStatus: 'recommended',
      rationale: isFintrack
        ? 'Component model suited for interactive expense forms and spending charts.'
        : `Component model suited for interactive workflows in ${projectName}.`,
    },
    {
      categoryId: 'framework',
      technologyId: 'nextjs',
      recommendationStatus: 'recommended',
      rationale: 'Combines server rendering, routing, and API endpoints in one workspace.',
    },
    {
      categoryId: 'backend-runtime',
      technologyId: 'nodejs',
      recommendationStatus: 'recommended',
      rationale: 'Shared TypeScript ecosystem across client UI and backend logic.',
    },
    {
      categoryId: 'database',
      technologyId: mode === 'partial' ? null : 'postgresql',
      recommendationStatus: mode === 'partial' ? 'unavailable' : 'recommended',
      rationale:
        mode === 'partial'
          ? "Couldn't load database recommendation. Retry or choose manually."
          : isFintrack
            ? 'Suitable for structured financial records and transactional consistency.'
            : `Suitable for structured application records and relational queries in ${projectName}.`,
    },
    {
      categoryId: 'orm',
      technologyId: mode === 'partial' ? null : 'drizzle',
      recommendationStatus: mode === 'partial' ? 'manual' : 'recommended',
      rationale:
        mode === 'partial'
          ? 'Select a data access layer after choosing your database.'
          : 'Type-safe SQL queries and straightforward schema migrations.',
    },
    {
      categoryId: 'styling',
      technologyId: 'tailwindcss',
      recommendationStatus: 'recommended',
      rationale: 'Rapid responsive interface development for desktop and mobile views.',
    },
  ]

  return {
    discoveryRevision,
    mode,
    templateKey,
    subtitle: `Technologies recommended for ${projectName}.`,
    summary:
      mode === 'partial'
        ? '4 of 6 categories recommended. Select a database and ORM to complete your stack.'
        : isFintrack
          ? 'A TypeScript-based stack with relational storage for financial records and monthly budget tracking.'
          : `A TypeScript-based web stack tailored to the core workflows of ${projectName}.`,
    reasoningGroups: isFintrack
      ? [
          {
            label: 'Architecture',
            text: 'Next.js + React keeps UI rendering and API routes in one TypeScript codebase.',
          },
          {
            label: 'Data requirements',
            text: 'PostgreSQL + Drizzle ensures strict relational integrity for expenses and monthly budgets.',
          },
          {
            label: 'Development workflow',
            text: 'Shared TypeScript types across database schema, server handlers, and UI components.',
          },
          {
            label: 'Deployment',
            text: 'Standard Node.js runtime compatible with managed PostgreSQL and serverless or container hosts.',
          },
        ]
      : [
          {
            label: 'Architecture',
            text: `Next.js + React organizes UI views and server handlers for ${projectName} in one codebase.`,
          },
          {
            label: 'Data requirements',
            text: 'PostgreSQL + Drizzle pairs relational integrity with type-safe queries.',
          },
          {
            label: 'Development workflow',
            text: 'Shared TypeScript interfaces from UI components down to database tables.',
          },
        ],
    categories,
    items: completeItems,
  }
}

export function createDraftFromBaseline(options: {
  projectId: string
  baseline: TechStackBaseline
}): ProjectTechStackDraft {
  const stackRevision = computeStackRevision({
    categories: options.baseline.categories,
    selections: options.baseline.items,
    customTechnologies: {},
  })

  return {
    projectId: options.projectId,
    discoveryRevision: options.baseline.discoveryRevision,
    stackRevision,
    categories: options.baseline.categories.map((cat) => ({ ...cat })),
    baseline: options.baseline,
    selections: options.baseline.items.map((item) => ({ ...item })),
    customTechnologies: {},
    compatibility: {
      stackRevision,
      status: options.baseline.mode === 'partial' ? 'not-checked' : 'compatible',
      issues: [],
    },
    updatedAt: new Date().toISOString(),
  }
}

/**
 * Conservative reset policy: restores every category covered by the original AI baseline
 * while preserving independently added optional or custom categories and custom technologies cataloged in them.
 */
export function applyResetToRecommended(draft: ProjectTechStackDraft): ProjectTechStackDraft {
  if (!draft.baseline) {
    return draft
  }

  const baselineMap = new Map(draft.baseline.items.map((item) => [item.categoryId, item]))
  const nextSelections = draft.selections.map((sel) => {
    const baseItem = baselineMap.get(sel.categoryId)
    if (!baseItem) {
      return sel
    }
    return { ...baseItem }
  })

  const stackRevision = computeStackRevision({
    categories: draft.categories,
    selections: nextSelections,
    customTechnologies: draft.customTechnologies,
  })

  return {
    ...draft,
    stackRevision,
    selections: nextSelections,
    compatibility: {
      stackRevision,
      status: 'not-checked',
      issues: [],
    },
    updatedAt: new Date().toISOString(),
  }
}

/**
 * Conservative requirements-refresh merge policy: updates the baseline and discovery revision,
 * keeps existing user choices where their category remains applicable in the refreshed software type,
 * adds any newly introduced required categories, and drops obsolete categories not carrying user-added custom techs.
 */
export function mergeStackAfterRequirementsRefresh(options: {
  previousDraft: ProjectTechStackDraft
  nextBaseline: TechStackBaseline
}): ProjectTechStackDraft {
  const { previousDraft, nextBaseline } = options
  const prevSelectionMap = new Map(previousDraft.selections.map((item) => [item.categoryId, item]))
  const prevBaselineMap = new Map(
    (previousDraft.baseline?.items ?? []).map((item) => [item.categoryId, item]),
  )

  const mergedCategories: StackCategoryDefinition[] = nextBaseline.categories.map((c) => ({ ...c }))
  const nextCategoryIds = new Set(mergedCategories.map((c) => c.id))

  // Preserve optional user-added categories and categories holding custom technologies
  for (const prevCat of previousDraft.categories) {
    if (nextCategoryIds.has(prevCat.id)) {
      continue
    }
    const prevSel = prevSelectionMap.get(prevCat.id)
    const holdsCustomTech =
      prevCat.isCustom ||
      (prevSel?.technologyId
        ? Boolean(previousDraft.customTechnologies[prevSel.technologyId])
        : false)
    if (!prevCat.required || holdsCustomTech) {
      mergedCategories.push({ ...prevCat })
      nextCategoryIds.add(prevCat.id)
    }
  }

  const nextBaselineMap = new Map(nextBaseline.items.map((item) => [item.categoryId, item]))

  const mergedSelections: StackSelectionItem[] = mergedCategories.map((cat) => {
    const newBase = nextBaselineMap.get(cat.id)
    const oldSel = prevSelectionMap.get(cat.id)
    const oldBase = prevBaselineMap.get(cat.id)

    if (!oldSel) {
      return (
        newBase ?? {
          categoryId: cat.id,
          technologyId: null,
          recommendationStatus: 'manual',
          rationale: cat.description,
        }
      )
    }

    const wasUserModified =
      oldSel.technologyId !== null && oldSel.technologyId !== (oldBase?.technologyId ?? null)

    if (wasUserModified) {
      return { ...oldSel }
    }

    return newBase ? { ...newBase } : { ...oldSel }
  })

  const stackRevision = computeStackRevision({
    categories: mergedCategories,
    selections: mergedSelections,
    customTechnologies: previousDraft.customTechnologies,
  })

  return {
    projectId: previousDraft.projectId,
    discoveryRevision: nextBaseline.discoveryRevision,
    stackRevision,
    categories: mergedCategories,
    baseline: nextBaseline,
    selections: mergedSelections,
    customTechnologies: previousDraft.customTechnologies,
    compatibility: {
      stackRevision,
      status: 'not-checked',
      issues: [],
    },
    updatedAt: new Date().toISOString(),
  }
}

function buildFeatureSeedNodesForTemplate(
  options: {
    projectName: string
    confirmedDiscovery: ConfirmedDiscoveryContext
  },
  template: Exclude<RecommendationTemplateKey, 'manual-web'>,
): FeatureSeedNode[] {
  const rootId = 'node_root'

  if (template === 'fintrack-web') {
    return [
      {
        id: rootId,
        parentId: null,
        kind: 'project',
        title: options.projectName,
        subtitle: '4 modules — 12 features',
      },
      {
        id: 'mod_accounts',
        parentId: rootId,
        kind: 'module',
        title: 'Accounts',
        subtitle: '3 features',
      },
      { id: 'feat_sign_in', parentId: 'mod_accounts', kind: 'feature', title: 'Sign in' },
      { id: 'feat_profile', parentId: 'mod_accounts', kind: 'feature', title: 'User profile' },
      {
        id: 'feat_account_settings',
        parentId: 'mod_accounts',
        kind: 'feature',
        title: 'Account settings',
      },
      {
        id: 'mod_transactions',
        parentId: rootId,
        kind: 'module',
        title: 'Transactions',
        subtitle: '3 features — 3 subfeatures',
      },
      {
        id: 'feat_add_tx',
        parentId: 'mod_transactions',
        kind: 'feature',
        title: 'Add transaction',
      },
      { id: 'sub_amount', parentId: 'feat_add_tx', kind: 'subfeature', title: 'Enter amount' },
      { id: 'sub_category', parentId: 'feat_add_tx', kind: 'subfeature', title: 'Select category' },
      {
        id: 'sub_note',
        parentId: 'feat_add_tx',
        kind: 'subfeature',
        title: 'Add transaction note',
      },
      { id: 'feat_categories', parentId: 'mod_transactions', kind: 'feature', title: 'Categories' },
      {
        id: 'feat_tx_history',
        parentId: 'mod_transactions',
        kind: 'feature',
        title: 'Transaction history',
      },
      {
        id: 'mod_budgets',
        parentId: rootId,
        kind: 'module',
        title: 'Budgets',
        subtitle: '3 features',
      },
      {
        id: 'feat_monthly_budget',
        parentId: 'mod_budgets',
        kind: 'feature',
        title: 'Monthly budget',
      },
      {
        id: 'feat_budget_limits',
        parentId: 'mod_budgets',
        kind: 'feature',
        title: 'Budget limits',
      },
      {
        id: 'feat_spending_summary',
        parentId: 'mod_budgets',
        kind: 'feature',
        title: 'Spending summary',
      },
      {
        id: 'mod_reports',
        parentId: rootId,
        kind: 'module',
        title: 'Reports',
        subtitle: '3 features',
      },
      {
        id: 'feat_financial_overview',
        parentId: 'mod_reports',
        kind: 'feature',
        title: 'Financial overview',
      },
      {
        id: 'feat_expense_reports',
        parentId: 'mod_reports',
        kind: 'feature',
        title: 'Expense reports',
      },
      { id: 'feat_export_data', parentId: 'mod_reports', kind: 'feature', title: 'Export data' },
    ]
  }

  if (template === 'campus-hub-mobile') {
    return [
      {
        id: rootId,
        parentId: null,
        kind: 'project',
        title: options.projectName,
        subtitle: '3 modules — 6 features',
      },
      { id: 'mod_auth', parentId: rootId, kind: 'module', title: 'Student Access' },
      { id: 'feat_campus_login', parentId: 'mod_auth', kind: 'feature', title: 'Campus sign in' },
      {
        id: 'feat_student_profile',
        parentId: 'mod_auth',
        kind: 'feature',
        title: 'Student preferences',
      },
      { id: 'mod_events', parentId: rootId, kind: 'module', title: 'Event Discovery' },
      {
        id: 'feat_event_feed',
        parentId: 'mod_events',
        kind: 'feature',
        title: 'Campus event feed',
      },
      { id: 'feat_event_rsvp', parentId: 'mod_events', kind: 'feature', title: 'RSVP & reminders' },
      { id: 'mod_offline', parentId: rootId, kind: 'module', title: 'Offline Schedule' },
      {
        id: 'feat_saved_events',
        parentId: 'mod_offline',
        kind: 'feature',
        title: 'Saved schedules',
      },
      {
        id: 'feat_sync_queue',
        parentId: 'mod_offline',
        kind: 'feature',
        title: 'Offline schedule sync',
      },
    ]
  }

  if (template === 'ledger-api-backend') {
    return [
      {
        id: rootId,
        parentId: null,
        kind: 'project',
        title: options.projectName,
        subtitle: '3 modules — 6 features',
      },
      { id: 'mod_security', parentId: rootId, kind: 'module', title: 'Service Auth' },
      {
        id: 'feat_api_keys',
        parentId: 'mod_security',
        kind: 'feature',
        title: 'API key verification',
      },
      { id: 'feat_health', parentId: 'mod_security', kind: 'feature', title: 'Health & readiness' },
      { id: 'mod_ledger', parentId: rootId, kind: 'module', title: 'Ledger Endpoints' },
      {
        id: 'feat_post_entries',
        parentId: 'mod_ledger',
        kind: 'feature',
        title: 'Record journal entries',
      },
      {
        id: 'feat_query_balances',
        parentId: 'mod_ledger',
        kind: 'feature',
        title: 'Account balance queries',
      },
      { id: 'mod_ops', parentId: rootId, kind: 'module', title: 'Audit & Export' },
      { id: 'feat_audit_log', parentId: 'mod_ops', kind: 'feature', title: 'Immutable entry log' },
      {
        id: 'feat_statement_export',
        parentId: 'mod_ops',
        kind: 'feature',
        title: 'Statement export',
      },
    ]
  }

  if (template === 'backend-api') {
    return [
      {
        id: rootId,
        parentId: null,
        kind: 'project',
        title: options.projectName,
        subtitle: '3 modules — 6 features',
      },
      { id: 'mod_service_auth', parentId: rootId, kind: 'module', title: 'Service Access' },
      {
        id: 'feat_request_auth',
        parentId: 'mod_service_auth',
        kind: 'feature',
        title: 'Authenticate service requests',
      },
      {
        id: 'feat_payload_validation',
        parentId: 'mod_service_auth',
        kind: 'feature',
        title: 'Validate request payloads',
      },
      { id: 'mod_endpoints', parentId: rootId, kind: 'module', title: 'Service Endpoints' },
      {
        id: 'feat_process_operations',
        parentId: 'mod_endpoints',
        kind: 'feature',
        title: 'Process confirmed operations',
      },
      {
        id: 'feat_query_state',
        parentId: 'mod_endpoints',
        kind: 'feature',
        title: 'Query confirmed state',
      },
      { id: 'mod_operations', parentId: rootId, kind: 'module', title: 'Operations' },
      {
        id: 'feat_audit_activity',
        parentId: 'mod_operations',
        kind: 'feature',
        title: 'Audit service activity',
      },
      {
        id: 'feat_export_service_data',
        parentId: 'mod_operations',
        kind: 'feature',
        title: 'Export service data',
      },
    ]
  }

  return buildContextualFeatureSeedNodes(options, 'generic')
}

function moduleTitleForCapability(
  capability: string,
  options: {
    domain: ProductDomain
    contextText: string
  },
): string {
  const lower = capability.toLowerCase()
  const isSupport =
    options.domain === 'support' ||
    /\b(?:support tickets?|help ?desk|ticket)\b/.test(options.contextText)

  if (
    /\b(?:admin(?:istration|istrator|istrative)?|settings?|team members?|permissions?|roles?|categor(?:y|ies)|configur\w*|account|profile|sign in|log in|authenticat\w*)\b/.test(
      lower,
    )
  ) {
    return isSupport ? 'Administration' : 'Account & Settings'
  }
  if (isSupport) {
    return 'Ticket Management'
  }
  if (
    /\b(?:report(?:s|ing)?|analytics?|metrics?|dashboard|overview|summar(?:y|ies)|export)\b/.test(
      lower,
    )
  ) {
    return 'Reporting'
  }
  if (
    /\b(?:assign\w*|share|invite|collaborat\w*|comments?|notes?|messages?|notifications?|approv\w*)\b/.test(
      lower,
    )
  ) {
    return 'Collaboration'
  }
  if (options.domain === 'content') {
    return 'Content'
  }
  if (/\b(?:tasks?|projects?|milestones?|sprints?|kanban)\b/.test(options.contextText)) {
    return 'Project Workspace'
  }
  return 'Workspace'
}

/**
 * Builds capability-driven scope seeds from the confirmed discovery answers.
 * Reusable across domains: the confirmed capabilities become product features
 * grouped into meaningful modules. When confirmation lacks concrete
 * capabilities, only the project root is returned so the incomplete state is
 * honest instead of fabricating a generic workflow.
 */
function buildContextualFeatureSeedNodes(
  options: {
    projectName: string
    confirmedDiscovery: ConfirmedDiscoveryContext
  },
  domain: ProductDomain,
): FeatureSeedNode[] {
  const rootId = 'node_root'
  const root: FeatureSeedNode = {
    id: rootId,
    parentId: null,
    kind: 'project',
    title: options.projectName,
  }
  const capabilities = extractConfirmedCapabilities(options.confirmedDiscovery)
  if (capabilities.length === 0) {
    return [root]
  }

  const contextText = `${options.confirmedDiscovery.ideaText} ${options.confirmedDiscovery.items
    .map((item) => item.displayValue)
    .join(' ')}`.toLowerCase()
  const nodes: FeatureSeedNode[] = [root]
  const moduleIdByTitle = new Map<string, string>()
  const usedModuleIds = new Set<string>()
  const usedFeatureIds = new Set<string>()

  const ensureModule = (title: string): string => {
    const existing = moduleIdByTitle.get(title)
    if (existing) {
      return existing
    }
    const slug = slugifyCapability(title) || 'module'
    let candidate = `mod_ctx_${slug}`
    let counter = 1
    while (usedModuleIds.has(candidate)) {
      counter += 1
      candidate = `mod_ctx_${slug}_${counter}`
    }
    usedModuleIds.add(candidate)
    moduleIdByTitle.set(title, candidate)
    nodes.push({ id: candidate, parentId: rootId, kind: 'module', title })
    return candidate
  }

  for (const capability of capabilities) {
    const moduleTitle = moduleTitleForCapability(capability, {
      domain,
      contextText,
    })
    const moduleId = ensureModule(moduleTitle)
    const slug = slugifyCapability(capability) || 'feature'
    let featureId = `feat_ctx_${slug}`
    let counter = 1
    while (usedFeatureIds.has(featureId)) {
      counter += 1
      featureId = `feat_ctx_${slug}_${counter}`
    }
    usedFeatureIds.add(featureId)
    nodes.push({
      id: featureId,
      parentId: moduleId,
      kind: 'feature',
      title: capability,
    })
  }

  return nodes
}

function buildDomainFeatureNodes(
  options: { projectName: string; confirmedDiscovery: ConfirmedDiscoveryContext },
  domain: ProductDomain,
): FeatureSeedNode[] {
  const combined = getConfirmedDiscoveryText(options.confirmedDiscovery)
  if (domain === 'booking') {
    const nodes: FeatureSeedNode[] = [
      { id: 'node_root', parentId: null, kind: 'project', title: options.projectName },
      { id: 'mod_appointments', parentId: 'node_root', kind: 'module', title: 'Appointments' },
      {
        id: 'feat_availability',
        parentId: 'mod_appointments',
        kind: 'feature',
        title: 'View appointment availability',
      },
      {
        id: 'feat_booking',
        parentId: 'mod_appointments',
        kind: 'feature',
        title: 'Create an appointment booking',
      },
      {
        id: 'feat_manage_booking',
        parentId: 'mod_appointments',
        kind: 'feature',
        title: 'Manage an existing booking',
      },
    ]
    if (/\b(cancel|cancellation|reschedule|change appointment)\b/.test(combined)) {
      nodes.push({
        id: 'feat_booking_changes',
        parentId: 'mod_appointments',
        kind: 'feature',
        title: 'Cancel or reschedule a booking',
      })
    }
    return nodes
  }
  if (domain === 'marketplace') {
    const nodes: FeatureSeedNode[] = [
      { id: 'node_root', parentId: null, kind: 'project', title: options.projectName },
      { id: 'mod_marketplace', parentId: 'node_root', kind: 'module', title: 'Marketplace' },
      {
        id: 'feat_catalog',
        parentId: 'mod_marketplace',
        kind: 'feature',
        title: 'Browse the product catalog',
      },
      {
        id: 'feat_listings',
        parentId: 'mod_marketplace',
        kind: 'feature',
        title: 'Manage product listings',
      },
    ]
    if (/\b(cart|check ?out|purchase|place an order)\b/.test(combined)) {
      nodes.push({
        id: 'feat_checkout',
        parentId: 'mod_marketplace',
        kind: 'feature',
        title: 'Complete a purchase',
      })
    }
    if (/\b(orders?|deliver(?:y|ies)|shipments?)\b/.test(combined)) {
      nodes.push({
        id: 'feat_orders',
        parentId: 'mod_marketplace',
        kind: 'feature',
        title: 'Review order status',
      })
    }
    return nodes
  }

  return buildContextualFeatureSeedNodes(options, domain)
}

function buildRawFeatureSeedNodes(options: {
  projectName: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  platform?: ProjectPlatform
}): FeatureSeedNode[] {
  const template = detectRecommendationTemplate(options.confirmedDiscovery, options.platform)
  if (template === 'ledger-api-backend' || template === 'backend-api') {
    return buildFeatureSeedNodesForTemplate(options, template)
  }
  const { productDomains } = classifyProjectContext(options.confirmedDiscovery)
  const domainContext = `${options.confirmedDiscovery.ideaText} ${options.confirmedDiscovery.items
    .map((item) => item.displayValue)
    .join(' ')}`.toLowerCase()
  const campusEvents =
    productDomains.includes('education') &&
    /\b(campus event|student event|event feed|rsvp)\b/.test(domainContext)
  const domains = productDomains.map((domain) =>
    domain === 'education' && campusEvents ? 'campus-events' : domain,
  )

  const fixtures = domains.map((domain) => {
    if (domain === 'finance') {
      return buildFeatureSeedNodesForTemplate(options, 'fintrack-web')
    }
    if (domain === 'campus-events') {
      return buildFeatureSeedNodesForTemplate(options, 'campus-hub-mobile')
    }
    if (domain === 'booking' || domain === 'marketplace') {
      return buildDomainFeatureNodes(options, domain)
    }
    return buildDomainFeatureNodes(options, domain)
  })

  if (fixtures.length === 1) {
    return fixtures[0] ?? []
  }

  const root: FeatureSeedNode = {
    id: 'node_root',
    parentId: null,
    kind: 'project',
    title: options.projectName,
  }
  const merged: FeatureSeedNode[] = [root]
  fixtures.forEach((nodes, fixtureIndex) => {
    const domain = domains[fixtureIndex] ?? 'generic'
    const prefix = `${domain}_${fixtureIndex + 1}`
    for (const node of nodes) {
      if (node.kind === 'project') {
        continue
      }
      merged.push({
        ...node,
        id: `${prefix}_${node.id}`,
        parentId: node.parentId === 'node_root' ? root.id : `${prefix}_${node.parentId}`,
      })
    }
  })
  return merged
}

/** Feature fixtures follow the product domain; stack recommendations only use platform context. */
export function buildFeatureSeedNodes(options: {
  projectName: string
  confirmedDiscovery: ConfirmedDiscoveryContext
  platform?: ProjectPlatform
}): FeatureSeedNode[] {
  return decomposeFeatureSeedNodes(buildRawFeatureSeedNodes(options), options)
}
