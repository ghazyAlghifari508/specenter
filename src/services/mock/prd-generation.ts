import {
  type FeatureHierarchyNode,
  type InitialPrdHandoff,
  type PrdFeatureTraceability,
  type PrdSectionSeed,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  type GenerateInitialPrdRequest,
  PrdGenerationError,
  type PrdGenerationService,
} from '@/services/prd-generation'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import type { ProjectRecord } from '@/schemas/project'

function safeDiagramLabel(value: string): string {
  return (
    value
      .replace(/[\r\n"<>[\]{}|\\]/g, ' ')
      .trim()
      .slice(0, 48) || 'Confirmed feature'
  )
}

interface SelectedTechnology {
  categoryId: string
  categoryName: string
  technologyId: string
  technologyName: string
  rationale: string
}

type ProductDomain = 'finance' | 'padel-booking' | 'appointments' | 'general'

function discoveryValue(
  project: ProjectRecord,
  match: (item: NonNullable<ProjectRecord['confirmedDiscovery']>['items'][number]) => boolean,
): string | null {
  const item = project.confirmedDiscovery?.items.find(
    (candidate) => match(candidate) && candidate.displayValue.trim().length > 0,
  )
  return item?.displayValue.trim() || null
}

function getProductDomain(
  project: ProjectRecord,
  nodes: readonly FeatureHierarchyNode[],
): ProductDomain {
  const context = [
    project.confirmedDiscovery?.categoryKey,
    project.confirmedDiscovery?.ideaText,
    project.discoveryDraft?.ideaText,
    project.description,
    project.name,
    ...nodes.filter((node) => node.kind === 'feature').map((node) => node.title),
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase()

  if (
    project.confirmedDiscovery?.categoryKey === 'finance-fintrack' ||
    /personal finance|\bbudget\b|\bexpenses?\b|\bincome\b|transactions?/.test(context)
  ) {
    return 'finance'
  }
  if (
    project.confirmedDiscovery?.categoryKey === 'appointments' &&
    /padel|court|venue/.test(context)
  ) {
    return 'padel-booking'
  }
  if (project.confirmedDiscovery?.categoryKey === 'appointments' || /appointments?/.test(context)) {
    return 'appointments'
  }
  return 'general'
}

function isRecurringTransactionsExcluded(project: ProjectRecord): boolean {
  const decision = discoveryValue(project, (item) => {
    const prompt = `${item.code} ${item.questionId} ${item.sectionTitle} ${item.prompt}`
    return /recurring\s+transactions?/i.test(prompt)
  })
  return Boolean(
    decision && /\b(no|not|exclude[ds]?|without|out of scope|do not|does not)\b/i.test(decision),
  )
}

function getApprovedFeatures(
  project: ProjectRecord,
  features: readonly FeatureHierarchyNode[],
): FeatureHierarchyNode[] {
  if (
    getProductDomain(project, features) !== 'finance' ||
    !isRecurringTransactionsExcluded(project)
  ) {
    return [...features]
  }
  return features.filter((feature) => !/recurring\s+transactions?/i.test(feature.title))
}

function getDiscoveryText(project: ProjectRecord, expression: RegExp): string | null {
  return discoveryValue(project, (item) =>
    expression.test(`${item.code} ${item.sectionTitle} ${item.prompt}`),
  )
}

function normalizeSentence(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
}

function lowerFirst(value: string): string {
  return value ? value.charAt(0).toLocaleLowerCase() + value.slice(1) : value
}

const AUDIENCE_VERB_PREFIX =
  /^(?:to\s|recording|managing|tracking|using|creating|handling|organizing|organising|booking|scheduling|reviewing|planning|building)\b/i

function cleanAudienceCandidate(value: string): string | null {
  const candidate = normalizeSentence(value)
  if (!candidate || candidate.length > 80) return null
  if (AUDIENCE_VERB_PREFIX.test(candidate) || /\bto\s+\w+ing\b/i.test(candidate)) return null
  return candidate
}

function extractAudience(value: string | null): string | null {
  if (!value) return null
  const phrase = normalizeSentence(value)
  if (!phrase) return null
  const qualified = phrase.match(
    /^(.+?)\s+(?:who|that|which)\s+(?:have|has|need|manage|use|want|face|are|is)\b/i,
  )
  if (qualified?.[1]) return cleanAudienceCandidate(qualified[1])
  const forPhrase = phrase.match(/\bfor\s+(.+?)(?:\s+who\b|,|\.|$)/i)
  if (forPhrase?.[1]) return cleanAudienceCandidate(forPhrase[1])
  return cleanAudienceCandidate(phrase)
}

function extractProblem(value: string | null): string | null {
  if (!value) return null
  const match = value.match(/\b(?:have|has|manage|face|struggle with|rely on)\s+(.+?)(?:[.!?]|$)/i)
  return match?.[1] ? normalizeSentence(match[1]) : null
}

/** Builds one grammatically complete outcome sentence without concatenating raw answer fragments. */
function buildValueStatement(outcome: string | null): string | null {
  if (!outcome) return null
  const statement = normalizeSentence(outcome).replace(/^to\s+/i, '')
  if (!statement) return null
  if (/^(?:the\s+)?(?:users?|customers?|people|students)\b/i.test(statement)) {
    return `The first release aims to deliver: ${lowerFirst(statement)}.`
  }
  return `The first release aims to ${lowerFirst(statement)}.`
}

function buildArchitectureDescription(project: ProjectRecord): string {
  const byCategory = new Map(
    getSelectedTechnologies(project).map((item) => [item.categoryId, item]),
  )
  const client = byCategory.get('frontend') ?? byCategory.get('mobile-framework')
  const backend = byCategory.get('backend-framework') ?? byCategory.get('backend-runtime')
  const database = byCategory.get('database')
  const localStorage = byCategory.get('local-storage')
  const external = byCategory.get('backend-service')
  if (backend && database) {
    return `The ${client?.technologyName ?? 'selected client'} presents the product workflow. ${backend.technologyName} receives application requests and applies domain rules before the persistence layer writes records to ${database.technologyName}.`
  }
  if (backend && external) {
    return `The ${client?.technologyName ?? 'selected client'} sends requests to ${backend.technologyName}, which validates application behavior and coordinates with ${external.technologyName}.`
  }
  if (external) {
    return `The ${client?.technologyName ?? 'selected client'} communicates with the selected external service (${external.technologyName}); its request and response contract remains tied to the confirmed product requirements.`
  }
  if (localStorage) {
    return `The ${client?.technologyName ?? 'selected client'} manages interaction state and stores the confirmed local data in ${localStorage.technologyName}. No server-side application layer is selected.`
  }
  if (database) {
    return `A ${database.technologyName} database is selected, but no application API or backend is confirmed to protect and access it. Resolve that boundary before implementation.`
  }
  if (client) {
    return `The ${client.technologyName} client presents the confirmed product workflows. No backend or persistence layer is selected yet.`
  }
  return 'The application architecture cannot be finalized until a platform and its application boundaries are selected.'
}

function buildProductOverview(
  project: ProjectRecord,
  projectName: string,
  projectSummary: string,
  features: readonly FeatureHierarchyNode[],
  domain: ProductDomain,
): { background: string; description: string; targetUsers: string; value: string } {
  const audienceAnswer = getDiscoveryText(
    project,
    /BL01|target user|audience|user role|customer|user group/i,
  )
  const contextSource = project.confirmedDiscovery?.ideaText ?? project.description
  const audience =
    extractAudience(audienceAnswer) ?? extractAudience(contextSource) ?? defaultAudience(domain)
  const audienceLower = lowerFirst(audience)
  const problem = extractProblem(audienceAnswer) ?? extractProblem(contextSource)
  const outcome = getDiscoveryText(project, /BL03|outcome|value proposition|main outcome/i)
  const value = buildValueStatement(outcome)
  const featureText = features.map((feature) => feature.title.toLocaleLowerCase()).join(' ')
  const featureList = features
    .slice(0, 4)
    .map((feature) => lowerFirst(feature.title))
    .join(', ')

  if (domain === 'finance') {
    const activity = /transaction|income|expense|spending/.test(featureText)
      ? 'record income and expenses'
      : 'manage their confirmed financial records'
    return {
      background: problem
        ? `${audience} have ${lowerFirst(problem)}.`
        : `${audience} often rely on fragmented records, which makes their financial activity difficult to review.`,
      description: `${projectName} provides ${audienceLower} with a structured way to ${activity}${
        features.some((feature) => /budget/i.test(feature.title))
          ? ' and compare spending with budgets'
          : ''
      }.`,
      targetUsers: audience,
      value:
        value ??
        `The product brings the confirmed financial workflows together for ${audienceLower}.`,
    }
  }
  if (domain === 'padel-booking') {
    return {
      background: problem
        ? `${audience} need a dependable way to coordinate court availability and reservations.`
        : `${projectName} addresses the effort of finding and reserving an available padel court.`,
      description: `${projectName} connects customers with padel venues and lets them reserve courts using the booking rules confirmed for each venue.`,
      targetUsers: audience,
      value:
        value ??
        'Customers can review court availability and venue operators can manage reservations in one workflow.',
    }
  }
  if (domain === 'appointments') {
    return {
      background: problem
        ? `${audience} need a clearer way to coordinate appointments.`
        : `${projectName} addresses appointment coordination for ${audienceLower}.`,
      description: `${projectName} gives ${audienceLower} a single place to request and manage appointments, following the availability and confirmation rules confirmed in Discovery.`,
      targetUsers: audience,
      value: value ?? 'The product brings the confirmed appointment workflow into one place.',
    }
  }
  return {
    background: problem
      ? `${audience} currently face ${lowerFirst(problem)}.`
      : projectSummary.trim()
        ? `The initial project brief frames the need for ${lowerFirst(normalizeSentence(projectSummary))}.`
        : `${projectName} addresses the confirmed product scope for ${audienceLower}.`,
    description: featureList
      ? `${projectName} supports the confirmed feature areas for ${audienceLower}: ${featureList}.`
      : project.confirmedDiscovery?.ideaText.trim() ||
        project.description.trim() ||
        `${projectName} supports the approved feature scope.`,
    targetUsers: audience,
    value: value ?? 'The expected user benefit remains to be confirmed.',
  }
}

function defaultAudience(domain: ProductDomain): string {
  if (domain === 'finance') return 'people managing personal finances'
  if (domain === 'padel-booking') return 'customers and venue operators'
  if (domain === 'appointments') return 'customers and appointment providers'
  return 'the confirmed target users'
}

function buildProductGoals(
  domain: ProductDomain,
  features: readonly FeatureHierarchyNode[],
): string {
  if (domain === 'finance') {
    const goals = []
    if (features.some((feature) => /transaction|income|expense/i.test(feature.title))) {
      goals.push('Reduce the effort needed to record income and expenses.')
    }
    if (features.some((feature) => /categor/i.test(feature.title))) {
      goals.push('Help users review spending by transaction category.')
    }
    if (features.some((feature) => /budget/i.test(feature.title))) {
      goals.push('Show spending against the confirmed budget periods and limits.')
    }
    return goals.length > 0
      ? goals.map((goal) => `- ${goal}`).join('\n')
      : '- Confirm a product goal against the approved financial features.'
  }
  if (domain === 'padel-booking') {
    return [
      '- Let customers find an available court and submit a reservation with the confirmed guest details.',
      '- Give venue operators a clear way to review bookings and apply the confirmed payment-verification steps.',
    ].join('\n')
  }
  if (domain === 'appointments') {
    return '- Let customers request an appointment using the availability and confirmation rules recorded in Discovery.'
  }
  if (features.length === 0) return '- Confirm product goals with the project stakeholders.'
  const names = features.map((feature) => lowerFirst(feature.title))
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]
  return `- Deliver the confirmed ${list} workflow${names.length > 1 ? 's' : ''} with explicit validation and outcomes.`
}

function buildSuccessMetrics(
  domain: ProductDomain,
  features: readonly FeatureHierarchyNode[],
): string {
  if (domain === 'finance') {
    const rows = [
      [
        'Transaction save completion rate',
        'Measures whether users can complete the confirmed record-entry workflow.',
      ],
      [
        'Invalid transaction submission rate',
        'Shows where amount, category, or date validation needs attention.',
      ],
    ]
    if (features.some((feature) => /budget/i.test(feature.title))) {
      rows.push([
        'Budget review usage',
        'Shows whether users can access the confirmed budget summaries.',
      ])
    }
    return `| Metric | Purpose |\n| --- | --- |\n${rows.map((row) => `| ${row[0]} | ${row[1]} |`).join('\n')}\n\nTarget values and measurement windows remain to be agreed.`
  }
  if (domain === 'padel-booking') {
    return [
      '| Metric | Purpose |',
      '| --- | --- |',
      '| Booking completion rate | Measures whether customers can submit a valid court reservation. |',
      '| Rejected overlapping reservation attempts | Tracks how often the availability rule prevents conflicting bookings. |',
      '| Payment verification time | Measures the interval between guest payment and venue-owner confirmation. |',
      '',
      'Target values and measurement windows remain to be agreed.',
    ].join('\n')
  }
  return 'Select product-specific success measures and agree their baseline and measurement window before assigning target values.'
}

function buildPagesAndScreens(
  modules: readonly FeatureHierarchyNode[],
  features: readonly FeatureHierarchyNode[],
  nodes: readonly FeatureHierarchyNode[],
  domain: ProductDomain,
): string {
  const areas = modules.flatMap((module, index) => {
    const areaFeatures = features.filter((feature) => feature.parentId === module.id)
    if (areaFeatures.length === 0) return []
    const descriptions = areaFeatures.map(
      (feature) =>
        `- **${feature.title}:** ${describeFeature(feature, features, getFeatureChildren(feature, nodes), domain)}`,
    )
    return [
      [`#### 5.3.${index + 1} ${module.title}`, module.description.trim(), ...descriptions]
        .filter(Boolean)
        .join('\n\n'),
    ]
  })
  if (areas.length > 0) return areas.join('\n\n')
  return features.length > 0
    ? features
        .map(
          (feature, index) =>
            `#### 5.3.${index + 1} ${feature.title}\n\n${describeFeature(feature, features, getFeatureChildren(feature, nodes), domain)}`,
        )
        .join('\n\n')
    : 'No product surface is confirmed yet. Define a screen only when it supports an approved user workflow.'
}

function slugifyDirectory(value: string): string {
  return (
    value
      .toLocaleLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'feature'
  )
}

function getSelectedTechnologies(project: ProjectRecord): SelectedTechnology[] {
  const draft = project.techStackDraft
  if (!draft) return []
  const categoryNames = new Map(draft.categories.map((category) => [category.id, category.name]))
  return draft.selections.flatMap((selection) => {
    if (!selection.technologyId) return []
    const technology = resolveTechnology(selection.technologyId, draft.customTechnologies)
    return [
      {
        categoryId: selection.categoryId,
        categoryName: categoryNames.get(selection.categoryId) ?? selection.categoryId,
        technologyId: selection.technologyId,
        technologyName:
          technology?.name ?? selection.customContext?.trim() ?? selection.technologyId,
        rationale: selection.rationale.trim(),
      },
    ]
  })
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function buildArchitectureDiagram(project: ProjectRecord): string {
  const selected = getSelectedTechnologies(project)
  const byCategory = new Map(selected.map((item) => [item.categoryId, item]))
  const client = byCategory.get('frontend') ?? byCategory.get('mobile-framework')
  const backend = byCategory.get('backend-framework') ?? byCategory.get('backend-runtime')
  const externalService = byCategory.get('backend-service')
  const database = byCategory.get('database')
  const localStorage = byCategory.get('local-storage')
  if (selected.length === 0) {
    return 'flowchart LR\n  user([User]) --> pending["Architecture awaits confirmed technology selections"]'
  }

  const lines = ['flowchart LR', '  user([User])']
  lines.push(
    `  user --> client["${safeDiagramLabel(`Client interface${client ? `: ${client.technologyName}` : ''}`)}"]`,
  )
  if (backend) {
    lines.push(
      `  client --> api["${safeDiagramLabel(`API: ${backend.technologyName}`)}"]`,
      '  api --> domain["Domain services"]',
    )
    if (database) {
      lines.push(
        '  domain --> persistence["Persistence layer"]',
        `  persistence --> database["Database: ${safeDiagramLabel(database.technologyName)}"]`,
      )
    } else if (externalService) {
      lines.push(
        `  domain --> service["External service: ${safeDiagramLabel(externalService.technologyName)}"]`,
      )
    } else {
      lines.push('  domain --> state["Persistence contract remains to be selected"]')
    }
  } else if (externalService) {
    lines.push(
      `  client --> service["External API: ${safeDiagramLabel(externalService.technologyName)}"]`,
    )
  } else if (localStorage) {
    lines.push(
      `  client --> local["Local storage: ${safeDiagramLabel(localStorage.technologyName)}"]`,
    )
    if (database) {
      lines.push(
        `  client -.-> pending["${safeDiagramLabel(`${database.technologyName} is selected, but an application API is not`)}"]`,
      )
    }
  } else if (database) {
    lines.push(
      `  client -.-> pending["${safeDiagramLabel(`${database.technologyName} is selected, but an application API is not`)}"]`,
    )
  } else {
    lines.push('  client --> state["Client state; persistence requirements are not confirmed"]')
  }
  return lines.join('\n')
}

function technologyResponsibility(categoryId: string): string {
  const responsibilities: Record<string, string> = {
    frontend: 'Product screens and client interaction state.',
    'mobile-framework': 'Mobile product screens and device interaction state.',
    framework: 'Application routing and shared framework behavior.',
    'backend-framework': 'Request handling, validation, and application operations.',
    'backend-runtime': 'Runtime for application operations and API requests.',
    'backend-service': 'External service contract and request/response handling.',
    database: 'Persistent application records and queryable relationships.',
    'local-storage': 'Persistent or session state on the client device.',
    deployment: 'Hosting and runtime delivery for the selected application.',
  }
  return (
    responsibilities[categoryId] ?? 'Role remains to be confirmed against the product requirements.'
  )
}

function buildStackTable(project: ProjectRecord): string {
  const draft = project.techStackDraft
  const selected = getSelectedTechnologies(project)
  if (selected.length === 0) {
    return 'No technology selections are confirmed. Choose the target platform and stack before finalizing architecture decisions.'
  }
  const rows = selected.map(
    (item) =>
      `| ${escapeMarkdownCell(item.categoryName)} | ${escapeMarkdownCell(item.technologyName)} | ${escapeMarkdownCell(item.rationale || technologyResponsibility(item.categoryId))} |`,
  )
  const unconfirmed = draft?.selections
    .filter((item) => !item.technologyId)
    .map(
      (item) =>
        draft.categories.find((category) => category.id === item.categoryId)?.name ??
        item.categoryId,
    )
  const pendingNote =
    unconfirmed && unconfirmed.length > 0
      ? `\n\nUnconfirmed stack choices: ${unconfirmed.join(', ')}.`
      : ''
  return `| Layer | Confirmed technology | Purpose |\n| --- | --- | --- |\n${rows.join('\n')}${pendingNote}`
}

function buildSuggestedFolderStructure(
  project: ProjectRecord,
  features: readonly FeatureHierarchyNode[],
): string {
  const selected = getSelectedTechnologies(project)
  const technologyIds = new Set(selected.map((item) => item.technologyId.toLocaleLowerCase()))
  const categories = new Set(selected.map((item) => item.categoryId))
  const directories = [...new Set(features.map((feature) => slugifyDirectory(feature.title)))]
  if (directories.length === 0)
    return 'Confirm the target platform and framework before proposing source directories.'

  if (technologyIds.has('flutter') || categories.has('mobile-framework')) {
    return [
      'lib/',
      '├── features/',
      ...directories.flatMap((directory, index) => [
        `${index === directories.length - 1 ? '│   └── ' : '│   ├── '}${directory}/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}├── data/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}├── domain/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}└── presentation/`,
      ]),
      '└── shared/',
    ].join('\n')
  }
  if (
    technologyIds.has('fastapi') ||
    technologyIds.has('python') ||
    technologyIds.has('django') ||
    categories.has('backend-framework') ||
    categories.has('backend-runtime')
  ) {
    return [
      'app/',
      '├── api/',
      '│   ├── routes/',
      '│   └── schemas/',
      '├── features/',
      ...directories.flatMap((directory, index) => [
        `${index === directories.length - 1 ? '│   └── ' : '│   ├── '}${directory}/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}├── models/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}└── services/`,
      ]),
      '└── shared/',
    ].join('\n')
  }
  if (categories.has('frontend') || categories.has('framework') || technologyIds.has('nextjs')) {
    return [
      'src/',
      '├── app/',
      '├── components/',
      '│   └── ui/',
      '├── features/',
      ...directories.flatMap((directory, index) => [
        `${index === directories.length - 1 ? '│   └── ' : '│   ├── '}${directory}/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}├── components/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}├── domain/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}└── services/`,
      ]),
      '├── lib/',
      '└── types/',
    ].join('\n')
  }
  return 'Confirm the target platform and framework before proposing source directories.'
}

function getFeatureChildren(
  feature: FeatureHierarchyNode,
  nodes: readonly FeatureHierarchyNode[],
): FeatureHierarchyNode[] {
  return nodes
    .filter((node) => node.kind === 'subfeature' && node.parentId === feature.id)
    .sort((a, b) => a.order - b.order)
}

function buildFinanceFeatureDescription(
  feature: FeatureHierarchyNode,
  allFeatures: readonly FeatureHierarchyNode[],
  children: readonly FeatureHierarchyNode[],
): string {
  const title = feature.title.toLocaleLowerCase()
  const scope = `${feature.title} ${feature.description} ${children.map((child) => child.title).join(' ')}`
  if (/transaction|income|expense|spending/.test(title)) {
    const fields = children.map((child) => child.title.toLocaleLowerCase())
    const statedFields = [
      fields.some((field) => /amount/.test(field)) ? 'amount' : null,
      fields.some((field) => /categor/.test(field)) ||
      allFeatures.some((item) => /categor/.test(item.title))
        ? 'category'
        : null,
      fields.some((field) => /date/.test(field)) ? 'transaction date' : null,
    ].filter(Boolean)
    const detail =
      statedFields.length > 0 ? ` The confirmed inputs include ${statedFields.join(', ')}.` : ''
    const validation = /amount/.test(scope.toLocaleLowerCase())
      ? ' Amounts must be greater than zero.'
      : ''
    return `Users record income and expense transactions for review in their transaction history.${detail}${validation}`
  }
  if (/categor/.test(title)) {
    return 'Users assign a category to a transaction so financial activity can be reviewed by category.'
  }
  if (/budget/.test(title)) {
    return 'Users set a spending limit for the confirmed budget period and compare eligible expenses with that limit. Rollover behavior remains unresolved unless Discovery confirms it.'
  }
  if (/report|summary/.test(title)) {
    return 'Users review financial totals and breakdowns supported by the confirmed transaction data. The report periods and export formats follow the resolved project requirements.'
  }
  return (
    feature.description.trim() ||
    (children.length > 0
      ? `The confirmed actions include ${children.map((child) => child.title.toLocaleLowerCase()).join(', ')}.`
      : 'The feature is in scope, but its user actions and validation rules need to be defined before implementation.')
  )
}

function buildBookingFeatureDescription(
  feature: FeatureHierarchyNode,
  children: readonly FeatureHierarchyNode[],
  domain: ProductDomain,
): string {
  if (feature.description.trim()) return feature.description.trim()
  if (/book|reserv|appointment|schedul/i.test(feature.title)) {
    const inputs = children.map((child) => child.title.toLocaleLowerCase())
    return `${domain === 'padel-booking' ? 'Customers choose an available court and time' : 'Customers request an appointment'}${inputs.length > 0 ? `, including ${inputs.join(', ')}` : ''}. Availability rules, confirmation state, and conflict handling must follow confirmed Discovery decisions.`
  }
  if (/payment/i.test(feature.title)) {
    return 'The payment method and verification steps follow the confirmed booking requirements.'
  }
  return children.length > 0
    ? `The confirmed actions include ${children.map((child) => child.title.toLocaleLowerCase()).join(', ')}.`
    : 'The feature is in scope, but its user actions and validation rules need to be defined before implementation.'
}

function describeFeature(
  feature: FeatureHierarchyNode,
  allFeatures: readonly FeatureHierarchyNode[],
  children: readonly FeatureHierarchyNode[],
  domain: ProductDomain,
): string {
  if (domain === 'finance') return buildFinanceFeatureDescription(feature, allFeatures, children)
  if (domain === 'padel-booking' || domain === 'appointments') {
    return buildBookingFeatureDescription(feature, children, domain)
  }
  if (feature.description.trim()) return feature.description.trim()
  if (children.length > 0) {
    return `The confirmed actions include ${children.map((child) => child.title.toLocaleLowerCase()).join(', ')}.`
  }
  return 'The feature is in scope, but its user actions and validation rules need to be defined before implementation.'
}

function buildCoreFeatures(
  features: readonly FeatureHierarchyNode[],
  nodes: readonly FeatureHierarchyNode[],
  domain: ProductDomain,
): string {
  if (features.length === 0) return 'No feature is confirmed for the first release.'
  return features
    .map((feature, index) => {
      const children = getFeatureChildren(feature, nodes)
      const description = describeFeature(feature, features, children, domain)
      return [
        `### 4.${index + 1} ${feature.title}`,
        description,
        children.length > 0
          ? `Supported actions:\n${children.map((child) => `- ${child.title}`).join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n')
    })
    .join('\n\n')
}

function buildFunctionalRequirements(
  features: readonly FeatureHierarchyNode[],
  nodes: readonly FeatureHierarchyNode[],
  domain: ProductDomain,
): string {
  if (features.length === 0) return '- No functional behavior is confirmed for the first release.'
  return features
    .map((feature) => {
      const detail = describeFeature(feature, features, getFeatureChildren(feature, nodes), domain)
      return `- **${feature.title}:** ${detail}`
    })
    .join('\n')
}

function buildUserFlows(
  domain: ProductDomain,
  features: readonly FeatureHierarchyNode[],
  nodes: readonly FeatureHierarchyNode[],
  discoveryText: string,
): { primary: string[]; secondary: string[] } {
  const featureText = features.map((feature) => `${feature.title} ${feature.description}`).join(' ')
  const allText = `${featureText} ${discoveryText}`.toLocaleLowerCase()
  if (domain === 'finance' && /transaction|income|expense/.test(allText)) {
    const updateBudget = features.some((feature) => /budget/i.test(feature.title))
    const diagram = [
      'flowchart TD',
      '  start["Open transaction form"] --> details["Enter amount, type, category, and date"]',
      '  details --> valid{"Valid transaction details?"}',
      '  valid -->|No| errors["Retain the form values and show validation errors"]',
      '  errors --> details',
      '  valid -->|Yes| save["Save transaction"]',
      `  save --> history["Update transaction history${updateBudget ? ' and budget summary' : ''}"]`,
    ].join('\n')
    return {
      primary: [
        'A user records an income or expense and receives field-level feedback before the saved record appears in history.',
        `\`\`\`mermaid\n${diagram}\n\`\`\``,
      ],
      secondary: features.some((feature) => /categor/i.test(feature.title))
        ? [
            'Users choose a category while recording a transaction; category totals use the saved transaction records.',
          ]
        : ['A separate secondary journey is not specified in the approved feature scope.'],
    }
  }

  if (domain === 'padel-booking' && /book|reserv/.test(allText)) {
    const hasGuestBooking =
      /without (?:creating|requiring) an account|guest booking|no account/i.test(allText)
    const hasOverlapRule = /overlap|double book|conflict/i.test(allText)
    const manualPayment = /manual(?:ly)? verify|verify payment manually/i.test(allText)
    const diagram = [
      'flowchart TD',
      '  open["Open public venue page"] --> court["Select court and time slot"]',
      `  court --> details["${safeDiagramLabel(hasGuestBooking ? 'Enter guest name and WhatsApp number' : 'Provide booking details')}"]`,
      `  details --> available{"Court and time available?"}`,
      ...(hasOverlapRule
        ? ['  available -->|No| conflict["Reject overlapping reservation"]', '  conflict --> court']
        : []),
      `  available -->|Yes| pending["${safeDiagramLabel(manualPayment ? 'Create pending-payment booking' : 'Create booking')}"]`,
      ...(manualPayment
        ? [
            '  pending --> owner["Venue owner verifies payment"]',
            '  owner --> confirmed["Confirm booking"]',
          ]
        : []),
    ].join('\n')
    return {
      primary: [
        `${hasGuestBooking ? 'Customers can book without creating an account. ' : ''}${hasOverlapRule ? 'The application checks the selected court and time range before saving to reject overlapping reservations.' : 'Availability and reservation rules follow the confirmed booking decisions.'}`,
        `\`\`\`mermaid\n${diagram}\n\`\`\``,
        ...(manualPayment
          ? [
              'Venue owners review pending bookings, verify payment manually, and confirm the reservation.',
            ]
          : []),
      ],
      secondary: features.some((feature) => /venue|court/i.test(feature.title))
        ? [
            'Venue operators configure their venues and courts before customers can reserve a time slot.',
          ]
        : ['A separate operator journey is not specified in the approved feature scope.'],
    }
  }

  const main = features[0]
  if (!main) {
    return {
      primary: [
        'Confirm the starting action, validation rules, and expected outcome before defining a complete user flow.',
      ],
      secondary: ['No separate secondary journey is confirmed.'],
    }
  }
  const children = getFeatureChildren(main, nodes)
  return {
    primary: [
      `The approved inputs identify ${main.title.toLocaleLowerCase()}${children.length ? ` and the actions ${children.map((child) => child.title.toLocaleLowerCase()).join(', ')}` : ''}, but do not define the sequence or outcome. Confirm those steps before implementation.`,
    ],
    secondary: features[1]
      ? [
          `${features[1].title}: ${describeFeature(features[1], features, getFeatureChildren(features[1], nodes), domain)}`,
        ]
      : ['No separate secondary journey is confirmed.'],
  }
}

function dataEntityCandidate(feature: FeatureHierarchyNode): string | null {
  const title = feature.title.trim()
  const actionMatch = title.match(
    /^(?:add|create|record|manage|edit|update|delete|configure|schedule|book|save|submit)\s+(?:a|an|the)?\s*(.+)$/i,
  )
  const candidate = actionMatch?.[1]?.trim() ?? title
  const normalized = candidate
    .replace(/\b(existing|new|daily|monthly|weekly|personal|financial)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!normalized) return null
  if (
    /^(?:sign in|log in|logout|sign out|search|browse|filter|view|export|report|summary|overview|dashboard|settings)$/i.test(
      normalized,
    )
  ) {
    return null
  }
  if (actionMatch || feature.title.toLocaleLowerCase() !== normalized.toLocaleLowerCase()) {
    return normalized
  }
  if (
    /^(?:transactions?|categories|budgets?|payments?|orders?|products?|appointments?|bookings?|events?|courses?|lessons?|profiles?|accounts?|subscriptions?|invoices?|inventory|shipments?|reviews?|tickets?)$/i.test(
      normalized,
    )
  ) {
    return normalized
  }
  return null
}

function toMermaidEntity(value: string): string {
  return (
    value
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .toLocaleUpperCase()
      .slice(0, 36) || 'FEATURE_DATA'
  )
}

function toDataFieldName(value: string): string {
  return toMermaidEntity(
    value.replace(/^(?:enter|select|choose|add|set|specify|input|provide|capture|update)\s+/i, ''),
  ).toLocaleLowerCase()
}

function getEntityFieldCandidates(
  feature: FeatureHierarchyNode,
  nodes: readonly FeatureHierarchyNode[],
): string[] {
  return nodes
    .filter((node) => node.kind === 'subfeature' && node.parentId === feature.id)
    .map((node) => node.title.trim())
    .filter(Boolean)
}

interface SchemaField {
  name: string
  type: string
  constraint: string
}

interface SchemaEntity {
  name: string
  purpose: string
  fields: SchemaField[]
  relationships: string[]
}

function renderRelationalSchema(
  entities: readonly SchemaEntity[],
  relationships: readonly string[],
  indexes: readonly string[],
): string[] {
  const sections = entities.map((entity) =>
    [
      `#### ${entity.name}`,
      entity.purpose,
      `| Field | Data type | Constraint |\n| --- | --- | --- |\n${entity.fields
        .map((field) => `| ${field.name} | ${field.type} | ${field.constraint} |`)
        .join('\n')}`,
    ].join('\n\n'),
  )
  return [
    '### 7.1 Tables / Collections & Data Contracts',
    'Proposed relational schema based on confirmed product behavior and explicit technical recommendations.',
    ...sections,
    ...(relationships.length > 0
      ? [`Relationships and integrity:\n${relationships.map((item) => `- ${item}`).join('\n')}`]
      : []),
    ...(indexes.length > 0
      ? [`Query support:\n${indexes.map((item) => `- ${item}`).join('\n')}`]
      : []),
    '### 7.2 Entity Relationship Diagram (ERD) / Data Flow Diagram',
  ]
}

function buildFinanceRelationalSchema(
  project: ProjectRecord,
  features: readonly FeatureHierarchyNode[],
  allNodes: readonly FeatureHierarchyNode[],
  markdownFence: string,
): string[] {
  const database = getSelectedTechnologies(project).find((item) => item.categoryId === 'database')
  const sqlite = database?.technologyId.toLocaleLowerCase().includes('sqlite') ?? false
  const idType = sqlite ? 'TEXT' : 'UUID'
  const amountType = sqlite ? 'INTEGER (minor units)' : 'DECIMAL(12,2)'
  const timeType = sqlite ? 'TEXT (ISO 8601)' : 'TIMESTAMPTZ'
  const hasTransactions = features.some((feature) =>
    /transaction|income|expense|spending/i.test(feature.title),
  )
  const hasCategories =
    features.some((feature) => /categor/i.test(feature.title)) ||
    allNodes.some((node) => node.kind === 'subfeature' && /categor/i.test(node.title))
  const hasBudgets = features.some((feature) => /budget/i.test(feature.title))
  const entities: SchemaEntity[] = [
    {
      name: 'users',
      purpose: 'Represents the owner identity used to keep personal financial records private.',
      fields: [
        { name: 'id', type: idType, constraint: 'Primary key' },
        { name: 'created_at', type: timeType, constraint: 'Required' },
      ],
      relationships: [],
    },
  ]
  if (hasCategories) {
    entities.push({
      name: 'categories',
      purpose: 'Stores the owner-scoped categories used to organize financial records.',
      fields: [
        { name: 'id', type: idType, constraint: 'Primary key' },
        { name: 'user_id', type: idType, constraint: 'Required; foreign key to users.id' },
        { name: 'name', type: 'TEXT', constraint: 'Required; unique within one owner' },
        { name: 'created_at', type: timeType, constraint: 'Required' },
      ],
      relationships: ['A user owns many categories.'],
    })
  }
  if (hasTransactions) {
    entities.push({
      name: 'transactions',
      purpose: 'Stores an income or expense record with its owner, amount, category, and date.',
      fields: [
        { name: 'id', type: idType, constraint: 'Primary key' },
        { name: 'user_id', type: idType, constraint: 'Required; foreign key to users.id' },
        ...(hasCategories
          ? [
              {
                name: 'category_id',
                type: idType,
                constraint: 'Required; foreign key to categories.id',
              },
            ]
          : []),
        { name: 'amount', type: amountType, constraint: 'Required; greater than zero' },
        { name: 'type', type: 'TEXT', constraint: "Required; 'income' or 'expense'" },
        { name: 'transaction_date', type: 'DATE', constraint: 'Required' },
        { name: 'notes', type: 'TEXT', constraint: 'Optional' },
        { name: 'created_at', type: timeType, constraint: 'Required' },
      ],
      relationships: [
        'A user owns many transactions.',
        ...(hasCategories ? ['A category classifies many transactions.'] : []),
      ],
    })
  }
  if (hasBudgets) {
    entities.push({
      name: 'budgets',
      purpose: 'Stores a spending limit for its owner and confirmed budget period.',
      fields: [
        { name: 'id', type: idType, constraint: 'Primary key' },
        { name: 'user_id', type: idType, constraint: 'Required; foreign key to users.id' },
        ...(hasCategories
          ? [
              {
                name: 'category_id',
                type: idType,
                constraint: 'Optional; foreign key to categories.id',
              },
            ]
          : []),
        { name: 'limit_amount', type: amountType, constraint: 'Required; greater than zero' },
        { name: 'period_start', type: 'DATE', constraint: 'Required' },
        { name: 'period_end', type: 'DATE', constraint: 'Required; on or after period_start' },
      ],
      relationships: [
        'A user owns many budgets.',
        ...(hasCategories ? ['A category may scope a budget.'] : []),
      ],
    })
  }
  const erd = [
    'erDiagram',
    ...(hasCategories ? ['  USERS ||--o{ CATEGORIES : owns'] : []),
    ...(hasTransactions ? ['  USERS ||--o{ TRANSACTIONS : owns'] : []),
    ...(hasCategories && hasTransactions ? ['  CATEGORIES ||--o{ TRANSACTIONS : classifies'] : []),
    ...(hasBudgets ? ['  USERS ||--o{ BUDGETS : configures'] : []),
    ...(hasBudgets && hasCategories ? ['  CATEGORIES o|--o{ BUDGETS : scopes'] : []),
    '  USERS {',
    `    string id PK`,
    '    datetime created_at',
    '  }',
    ...(hasCategories
      ? ['  CATEGORIES {', '    string id PK', '    string user_id FK', '    string name', '  }']
      : []),
    ...(hasTransactions
      ? [
          '  TRANSACTIONS {',
          '    string id PK',
          '    string user_id FK',
          ...(hasCategories ? ['    string category_id FK'] : []),
          `    ${sqlite ? 'int' : 'decimal'} amount`,
          '    string type',
          '    date transaction_date',
          '    string notes',
          '  }',
        ]
      : []),
    ...(hasBudgets
      ? [
          '  BUDGETS {',
          '    string id PK',
          '    string user_id FK',
          ...(hasCategories ? ['    string category_id FK'] : []),
          `    ${sqlite ? 'int' : 'decimal'} limit_amount`,
          '    date period_start',
          '    date period_end',
          '  }',
        ]
      : []),
  ].join('\n')
  const indexNotes = hasTransactions
    ? ['Index transactions by (user_id, transaction_date) for owner-scoped history queries.']
    : []
  const relationshipNotes = entities.flatMap((entity) => entity.relationships)
  return [
    ...renderRelationalSchema(entities, relationshipNotes, indexNotes),
    `${markdownFence}mermaid\n${erd}\n${markdownFence}`,
  ]
}

function buildPadelRelationalSchema(markdownFence: string): string[] {
  const entities: SchemaEntity[] = [
    {
      name: 'tenants',
      purpose: 'Represents an independent venue operator and its ownership boundary.',
      fields: [
        { name: 'id', type: 'UUID', constraint: 'Primary key' },
        { name: 'name', type: 'TEXT', constraint: 'Required' },
        { name: 'created_at', type: 'TIMESTAMPTZ', constraint: 'Required' },
      ],
      relationships: ['A tenant owns many venues.'],
    },
    {
      name: 'venues',
      purpose: 'Stores a venue managed by one tenant.',
      fields: [
        { name: 'id', type: 'UUID', constraint: 'Primary key' },
        { name: 'tenant_id', type: 'UUID', constraint: 'Required; foreign key to tenants.id' },
        { name: 'name', type: 'TEXT', constraint: 'Required' },
      ],
      relationships: ['A venue belongs to one tenant and contains many courts.'],
    },
    {
      name: 'courts',
      purpose: 'Stores a bookable court within one venue.',
      fields: [
        { name: 'id', type: 'UUID', constraint: 'Primary key' },
        { name: 'venue_id', type: 'UUID', constraint: 'Required; foreign key to venues.id' },
        { name: 'name', type: 'TEXT', constraint: 'Required; unique within one venue' },
        { name: 'is_active', type: 'BOOLEAN', constraint: 'Required; defaults to true' },
      ],
      relationships: ['A court belongs to one venue and has many bookings.'],
    },
    {
      name: 'bookings',
      purpose:
        'Stores a guest court reservation and the state used by manual payment verification.',
      fields: [
        { name: 'id', type: 'UUID', constraint: 'Primary key' },
        { name: 'court_id', type: 'UUID', constraint: 'Required; foreign key to courts.id' },
        { name: 'customer_name', type: 'TEXT', constraint: 'Required for guest booking' },
        { name: 'customer_whatsapp', type: 'TEXT', constraint: 'Required for guest booking' },
        { name: 'booking_date', type: 'DATE', constraint: 'Required' },
        { name: 'start_time', type: 'TIME', constraint: 'Required' },
        { name: 'duration_minutes', type: 'INTEGER', constraint: 'Required; greater than zero' },
        {
          name: 'status',
          type: 'TEXT',
          constraint: 'Required; pending_payment, confirmed, or cancelled',
        },
        { name: 'payment_status', type: 'TEXT', constraint: 'Required; pending or verified' },
        { name: 'created_at', type: 'TIMESTAMPTZ', constraint: 'Required' },
      ],
      relationships: ['A court has many bookings; every booking reserves exactly one court.'],
    },
  ]
  const erd = [
    'erDiagram',
    '  TENANTS ||--o{ VENUES : owns',
    '  VENUES ||--o{ COURTS : contains',
    '  COURTS ||--o{ BOOKINGS : reserved',
    '  TENANTS {',
    '    string id PK',
    '    string name',
    '  }',
    '  VENUES {',
    '    string id PK',
    '    string tenant_id FK',
    '    string name',
    '  }',
    '  COURTS {',
    '    string id PK',
    '    string venue_id FK',
    '    string name',
    '    boolean is_active',
    '  }',
    '  BOOKINGS {',
    '    string id PK',
    '    string court_id FK',
    '    string customer_name',
    '    string customer_whatsapp',
    '    date booking_date',
    '    string start_time',
    '    int duration_minutes',
    '    string status',
    '    string payment_status',
    '  }',
  ].join('\n')
  return [
    ...renderRelationalSchema(
      entities,
      entities.flatMap((entity) => entity.relationships),
      [
        'Index bookings by (court_id, booking_date, start_time) for availability queries. Check overlapping time ranges in the booking transaction.',
      ],
    ),
    `${markdownFence}mermaid\n${erd}\n${markdownFence}`,
  ]
}

function inferDocumentFieldType(field: string): string {
  const name = field.toLocaleLowerCase()
  if (/amount|price|cost|limit|total/.test(name)) return 'decimal'
  if (/date$|_date|date\b/.test(name)) return 'date'
  if (/time$|_time|time\b/.test(name)) return 'time'
  if (/duration|count|quantity|number of/.test(name)) return 'integer'
  if (/active|enabled|verified/.test(name)) return 'boolean'
  return 'string'
}

function buildFinanceDocumentSchema(
  features: readonly FeatureHierarchyNode[],
  projectName: string,
  databaseName: string,
  markdownFence: string,
): string[] {
  const hasTransactions = features.some((feature) =>
    /transaction|income|expense|spending/i.test(feature.title),
  )
  const hasCategories = features.some((feature) => /categor/i.test(feature.title))
  const hasBudgets = features.some((feature) => /budget/i.test(feature.title))
  const collections = [
    ...(hasCategories
      ? ['categories: { id: string, user_id: string, name: string, created_at: date }']
      : []),
    ...(hasTransactions
      ? [
          `transactions: { id: string, user_id: string${hasCategories ? ', category_id: string' : ''}, amount: decimal, type: string, transaction_date: date, notes?: string }`,
        ]
      : []),
    ...(hasBudgets
      ? [
          `budgets: { id: string, user_id: string${hasCategories ? ', category_id?: string' : ''}, limit_amount: decimal, period_start: date, period_end: date }`,
        ]
      : []),
  ]
  const diagram = [
    'flowchart LR',
    `  owner["${safeDiagramLabel(projectName)} record owner"]`,
    ...(hasCategories ? ['  owner --> categories["categories collection"]'] : []),
    ...(hasTransactions
      ? [`  owner --> transactions["transactions collection in ${safeDiagramLabel(databaseName)}"]`]
      : []),
    ...(hasCategories && hasTransactions ? ['  categories --> transactions'] : []),
    ...(hasBudgets ? ['  owner --> budgets["budgets collection"]'] : []),
  ].join('\n')
  return [
    '### 7.1 Tables / Collections & Data Contracts',
    'Proposed document collections; owner identifiers and category references remain in each record for scoped queries.',
    '| Collection | Document fields | Relationship and access rule |\n| --- | --- | --- |\n' +
      collections
        .map((collection) => {
          const name = collection.slice(0, collection.indexOf(':'))
          return `| ${name} | ${collection.slice(collection.indexOf('{') + 1, collection.lastIndexOf('}'))} | Owner-scoped; query by user_id${name === 'transactions' && hasCategories ? '; category_id references categories.id' : ''} |`
        })
        .join('\n'),
    '### 7.2 Entity Relationship Diagram (ERD) / Data Flow Diagram',
    `${markdownFence}mermaid\n${diagram}\n${markdownFence}`,
  ]
}

function buildDataContractSection(
  project: ProjectRecord,
  projectName: string,
  features: readonly FeatureHierarchyNode[],
  modules: readonly FeatureHierarchyNode[],
  allNodes: readonly FeatureHierarchyNode[],
  markdownFence: string,
): string[] {
  const draft = project.techStackDraft
  const selected = getSelectedTechnologies(project)
  const databaseCategory = draft?.categories.find((category) => category.id === 'database')
  const databaseSelection = selected.find((item) => item.categoryId === 'database')
  const databaseTechnology = databaseSelection
    ? resolveTechnology(databaseSelection.technologyId, draft?.customTechnologies ?? {})
    : null
  const localStorage = selected.find((item) => item.categoryId === 'local-storage')
  const backendService = selected.find((item) => item.categoryId === 'backend-service')
  const databaseDescription = [
    databaseSelection?.technologyId,
    databaseTechnology?.name,
    databaseTechnology?.shortDescription,
    databaseTechnology?.customContext,
    databaseSelection?.rationale,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase()
  const databaseKind = databaseSelection
    ? /mongo|document|nosql|firestore|dynamodb|couch|cosmos/.test(databaseDescription)
      ? 'document'
      : /postgres|mysql|sqlite|maria|relational|sql/.test(databaseDescription)
        ? 'relational'
        : 'unknown'
    : databaseCategory
      ? 'unknown'
      : draft && draft.categories.length > 0
        ? 'none'
        : 'unknown'

  const domain = getProductDomain(project, features)
  if (databaseKind === 'relational' && domain === 'finance') {
    return buildFinanceRelationalSchema(project, features, allNodes, markdownFence)
  }
  if (databaseKind === 'relational' && domain === 'padel-booking') {
    return buildPadelRelationalSchema(markdownFence)
  }
  if (databaseKind === 'document' && domain === 'finance') {
    return buildFinanceDocumentSchema(
      features,
      projectName,
      databaseSelection?.technologyName ?? 'selected document database',
      markdownFence,
    )
  }
  const moduleById = new Map(modules.map((module) => [module.id, module]))
  const entityCandidates = features.flatMap((feature) => {
    const title = dataEntityCandidate(feature)
    if (!title) return []
    const fields = getEntityFieldCandidates(feature, allNodes)
    if (fields.length === 0) return []
    const module = feature.parentId ? moduleById.get(feature.parentId) : undefined
    return [
      {
        source: feature,
        title,
        moduleTitle: module?.title ?? 'Unassigned feature area',
        fields,
      },
    ]
  })
  const entitiesByName = new Map(
    entityCandidates.map((entity) => [toMermaidEntity(entity.title), entity]),
  )
  const modelRows =
    entityCandidates.length > 0
      ? entityCandidates.map((entity) => {
          const relationships = entity.fields.flatMap((field) => {
            const match = field.match(/^(?:select|choose|assign|link)\s+(?:a|an|the)?\s*(.+)$/i)
            const targetName = match?.[1]?.trim()
            if (!targetName) return []
            const normalizedTarget = targetName.toLocaleLowerCase()
            const target =
              entitiesByName.get(toMermaidEntity(targetName)) ??
              entitiesByName.get(toMermaidEntity(`${targetName}s`)) ??
              (normalizedTarget.endsWith('y')
                ? entitiesByName.get(toMermaidEntity(`${targetName.slice(0, -1)}ies`))
                : undefined)
            return target && target.title !== entity.title
              ? [`${entity.title} may reference ${target.title}; confirm cardinality and key rules`]
              : []
          })
          return `| ${escapeMarkdownCell(entity.moduleTitle)} | ${escapeMarkdownCell(entity.title)} | ${escapeMarkdownCell(entity.fields.map((field) => `${toDataFieldName(field)}: ${inferDocumentFieldType(field)}`).join(', '))} | ${escapeMarkdownCell(relationships.join('; ') || 'No relationship is confirmed in the feature details')} |`
        })
      : [
          '| No entity is proposed | No persistable field is confirmed in the feature details | No relationship is inferred |',
        ]

  if (databaseKind === 'relational') {
    const erd =
      entityCandidates.length > 0
        ? [
            'erDiagram',
            ...entityCandidates.map((entity) => {
              const name = toMermaidEntity(entity.title)
              const fields = [
                '    string id PK',
                ...entity.fields.map((field) => {
                  const fieldName = toDataFieldName(field)
                  return `    ${inferDocumentFieldType(field)} ${fieldName}`
                }),
              ]
              return [`  ${name} {`, ...fields, '  }'].join('\n')
            }),
          ].join('\n')
        : `flowchart LR\n  features["Confirmed feature areas"] --> schema["Entity and relationship details need confirmation"]\n  schema --> database["${safeDiagramLabel(databaseSelection?.technologyName ?? 'Selected relational database')}"]`
    return [
      '### 7.1 Tables / Collections & Data Contracts',
      '| Feature area | Proposed entity | Typed fields from confirmed inputs | Relationship |\n| --- | --- | --- | --- |\n' +
        modelRows.join('\n'),
      entityCandidates.length > 0
        ? 'The proposed fields are derived from explicit form actions. Confirm ownership, nullability, uniqueness, and any additional business rules before implementation.'
        : 'The approved features do not yet define persistable data fields. Confirm the data contract before implementation rather than creating tables from feature names alone.',
      '### 7.2 Entity Relationship Diagram (ERD) / Data Flow Diagram',
      `${markdownFence}mermaid\n${erd}\n${markdownFence}`,
    ]
  }

  if (databaseKind === 'document') {
    const collectionRows =
      entityCandidates.length > 0
        ? entityCandidates
            .map(
              (entity) =>
                `| ${escapeMarkdownCell(entity.title)} | ${escapeMarkdownCell(entity.fields.map((field) => `${toDataFieldName(field)}: ${inferDocumentFieldType(field)}`).join(', '))} | Owner and reference behavior follows confirmed product requirements |`,
            )
            .join('\n')
        : '| No collection proposed | No persistable field is confirmed in the feature details | Confirm collection boundaries and access patterns before implementation |'
    const flowLines = [
      'flowchart LR',
      `  app["${safeDiagramLabel(projectName)}"] --> store["${safeDiagramLabel(databaseSelection?.technologyName ?? 'Selected document database')}"]`,
    ]
    entityCandidates.forEach((entity, index) => {
      const name = `collection${index + 1}`
      flowLines.push(`  store --> ${name}["${safeDiagramLabel(`${entity.title} collection`)}"]`)
    })
    return [
      '### 7.1 Tables / Collections & Data Contracts',
      '| Collection | Proposed document fields | Access boundary |\n| --- | --- | --- |\n' +
        collectionRows,
      'Collections and field types follow the selected document database; owner scoping and reference behavior must remain consistent with confirmed product rules. No SQL tables are assumed.',
      '### 7.2 Entity Relationship Diagram (ERD) / Data Flow Diagram',
      `${markdownFence}mermaid\n${flowLines.join('\n')}\n${markdownFence}`,
    ]
  }

  if (databaseKind === 'none') {
    const rows = [
      `| Client state | ${selected.find((item) => ['frontend', 'mobile-framework', 'framework'].includes(item.categoryId))?.technologyName ?? 'No client technology selected'} | Confirmed feature hierarchy only; persisted state shape is not specified |`,
      `| External API or managed service | ${backendService?.technologyName ?? 'No service selected'} | Request and response structures, authentication, and ownership are not specified |`,
      `| Local device storage | ${localStorage?.technologyName ?? 'Not selected'} | ${localStorage?.rationale || 'No local persistence requirement is confirmed'} |`,
      '| Browser storage | Not selected | Decide whether session or persistent browser storage is required before implementation |',
    ]
    const flowLines = ['flowchart LR', '  user([User])']
    const client = selected.find((item) =>
      ['frontend', 'mobile-framework', 'framework'].includes(item.categoryId),
    )
    if (client) flowLines.push(`  user --> client["${safeDiagramLabel(client.technologyName)}"]`)
    const dataSourceNode = client ? 'client' : 'user'
    if (backendService)
      flowLines.push(
        `  ${dataSourceNode} --> service["${safeDiagramLabel(backendService.technologyName)}"]`,
      )
    if (localStorage)
      flowLines.push(
        `  ${dataSourceNode} --> local["${safeDiagramLabel(localStorage.technologyName)}"]`,
      )
    if (!client && !backendService && !localStorage) {
      flowLines.push('  user --> pending["Data flow awaits confirmed architecture"]')
    }
    return [
      '### 7.1 Data Contracts & Client Storage',
      '| Boundary | Confirmed selection | Contract or state details |\n| --- | --- | --- |\n' +
        rows.join('\n'),
      'No separate database category is confirmed in the stack. A selected managed service may provide its own persistence, so confirm that service contract instead of assuming a database architecture.',
      '### 7.2 Data Flow Diagram',
      `${markdownFence}mermaid\n${flowLines.join('\n')}\n${markdownFence}`,
    ]
  }

  return [
    '### 7.1 Tables / Collections & Data Contracts',
    '| Persistence choice | Confirmed selection | Current data detail | Next decision |\n| --- | --- | --- | --- |\n' +
      `| Database | ${escapeMarkdownCell(databaseSelection?.technologyName ?? 'Not confirmed')} | ${escapeMarkdownCell(modules.map((module) => module.title).join(', ') || 'No confirmed feature areas')} | Confirm whether storage is relational, document-based, local, or external before defining entities and contracts |`,
    'The project context does not confirm a persistence architecture. No database entities or services are assumed.',
    '### 7.2 Entity Relationship Diagram (ERD) / Data Flow Diagram',
    `${markdownFence}mermaid\nflowchart LR\n  features["Confirmed feature areas"] --> pending["Data architecture awaits confirmation"]\n${markdownFence}`,
  ]
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new PrdGenerationError('cancelled', 'PRD generation cancelled.'))
      : Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new PrdGenerationError('cancelled', 'PRD generation cancelled.'))
      return
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    function onAbort() {
      clearTimeout(timer)
      reject(new PrdGenerationError('cancelled', 'PRD generation cancelled.'))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function createMockPrdGenerationService(): PrdGenerationService {
  return {
    async generateInitialPrd(request: GenerateInitialPrdRequest): Promise<InitialPrdHandoff> {
      const delayMs = request.delayMs ?? 900
      await waitWithAbort(delayMs, request.signal)

      if (request.signal?.aborted) {
        throw new PrdGenerationError('cancelled', 'PRD generation cancelled.')
      }

      if (request.simulateOutcome === 'failed') {
        throw new PrdGenerationError(
          'failed',
          "Couldn't generate your PRD. Review your feature structure and try again.",
        )
      }

      if (request.simulateOutcome === 'network-interrupted') {
        throw new PrdGenerationError(
          'network-interrupted',
          'Connection interrupted while generating your PRD. Your hierarchy changes remain saved.',
        )
      }

      if (request.simulateOutcome === 'insufficient-usage') {
        const isFreePlan = (request.planTier ?? 'free').toLowerCase() === 'free'
        throw new PrdGenerationError(
          'insufficient-usage',
          isFreePlan
            ? 'Not enough AI usage remaining on your Free plan to generate the initial PRD.'
            : 'Usage limit reached for this billing window. Retry later or check your workspace usage status.',
          isFreePlan,
        )
      }

      const nodes = request.canvasState.nodes
      const rootNode = nodes.find((node) => node.kind === 'project')
      const projectName = rootNode?.title.trim() || request.project.name
      const projectSummary =
        rootNode?.description.trim() ||
        request.project.description ||
        `${projectName} product specification structured from the approved feature hierarchy.`

      const modulesFromCanvas = nodes
        .filter((node) => node.kind === 'module')
        .sort((a, b) => a.order - b.order)
      const allFeatures = nodes
        .filter((node) => node.kind === 'feature')
        .sort((a, b) => a.order - b.order)
      const approvedFeatures = getApprovedFeatures(request.project, allFeatures)
      const approvedFeatureIds = new Set(approvedFeatures.map((feature) => feature.id))
      const features = approvedFeatures
      const activeNodes = nodes.filter((node) =>
        node.kind === 'feature'
          ? approvedFeatureIds.has(node.id)
          : node.kind === 'subfeature'
            ? Boolean(node.parentId && approvedFeatureIds.has(node.parentId))
            : node.kind === 'module'
              ? approvedFeatures.some((feature) => feature.parentId === node.id)
              : true,
      )
      const modules = modulesFromCanvas.filter((module) =>
        approvedFeatures.some((feature) => feature.parentId === module.id),
      )
      const discovery = request.project.confirmedDiscovery
      const stackSelections = request.project.techStackDraft?.selections ?? []
      const operationId = `prd_op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      const stackSummary = buildStackTable(request.project)
      const discoveryConstraints =
        discovery?.items
          ?.filter((item) =>
            /constraint|integrat|privacy|security|performance|platform|device/i.test(
              `${item.sectionTitle} ${item.prompt}`,
            ),
          )
          .map((item) => item.displayValue.trim())
          .filter(Boolean) ?? []
      const integrationHints = discoveryConstraints.filter((value) =>
        /integrat|payment|email|sms|map|calendar|oauth|api|stripe|midtrans/i.test(value),
      )
      const domain = getProductDomain(request.project, nodes)
      const productOverview = buildProductOverview(
        request.project,
        projectName,
        projectSummary,
        features,
        domain,
      )
      const productIdea = discovery?.ideaText.trim() || request.project.description
      const discoveryValues = discovery?.items.map((item) => item.displayValue).join(' ') ?? ''
      const productContextText = [
        productIdea,
        projectSummary,
        discoveryValues,
        ...features.map((feature) => `${feature.title} ${feature.description}`),
      ]
        .filter(Boolean)
        .join(' ')
      const coreFeatureMarkdown = [
        buildCoreFeatures(features, activeNodes, domain),
        ...(isRecurringTransactionsExcluded(request.project)
          ? ['Recurring transaction support is excluded from the first release.']
          : []),
      ]
        .filter(Boolean)
        .join('\n\n')
      const keyFeatures = buildFunctionalRequirements(features, activeNodes, domain)
      const allFeatureIds = features.map((feature) => feature.id)
      const markdownFence = '```'
      const flows = buildUserFlows(domain, features, activeNodes, productContextText)
      const architectureDiagram = buildArchitectureDiagram(request.project)
      const architectureDescription = buildArchitectureDescription(request.project)
      const folderStructure = buildSuggestedFolderStructure(request.project, features)
      const screenList = buildPagesAndScreens(modules, features, activeNodes, domain)
      const dataContractSection = buildDataContractSection(
        request.project,
        projectName,
        features,
        modules,
        activeNodes,
        markdownFence,
      )

      const sections: PrdSectionSeed[] = [
        {
          id: 'sec_overview',
          heading: '1. Overview',
          content: [
            '### 1.1 Background',
            productOverview.background,
            '### 1.2 Product Description',
            productOverview.description,
            '### 1.3 Target Users',
            productOverview.targetUsers,
            '### 1.4 Value Proposition',
            productOverview.value,
          ].join('\n\n'),
          featureIds: rootNode ? [rootNode.id] : [],
        },
        {
          id: 'sec_goals',
          heading: '2. Goals & Success Metrics',
          content: [
            '### 2.1 Business & Product Goals',
            buildProductGoals(domain, features),
            '### 2.2 Success Metrics',
            buildSuccessMetrics(domain, features),
          ].join('\n\n'),
          featureIds: [],
        },
        {
          id: 'sec_requirements',
          heading: '3. Requirements',
          content: [
            '### 3.1 Functional Requirements',
            keyFeatures,
            '### 3.2 Non-Functional Requirements',
            discoveryConstraints
              .filter((value) =>
                /privacy|security|performance|accessib|reliab|scale|availability/i.test(value),
              )
              .map(
                (value) =>
                  `- Apply the confirmed product constraint: ${value.replace(/[.!?]+$/, '')}.`,
              )
              .join('\n') ||
              '- No measurable non-functional target is confirmed. Define the privacy, security, reliability, or performance targets that apply to the selected product before release.',
            '### 3.3 Third-Party Integrations',
            integrationHints.length > 0
              ? integrationHints.map((value) => `- ${value.replace(/[.!?]+$/, '')}.`).join('\n')
              : '- No external integration is included in the confirmed first-release scope.',
          ].join('\n\n'),
          featureIds: allFeatureIds,
        },
        {
          id: 'sec_core_features',
          heading: '4. Core Features',
          content: coreFeatureMarkdown,
          featureIds: allFeatureIds,
        },
        {
          id: 'sec_user_flow',
          heading: '5. User Flow',
          content: [
            '### 5.1 Primary Flow',
            ...flows.primary,
            '### 5.2 Secondary Flow',
            ...flows.secondary,
            '### 5.3 Pages & Screens',
            screenList,
          ].join('\n\n'),
          featureIds: allFeatureIds,
        },
        {
          id: 'sec_architecture',
          heading: '6. Architecture & Tech Stack',
          content: [
            '### 6.1 High-Level Architecture',
            architectureDescription,
            `${markdownFence}mermaid\n${architectureDiagram}\n${markdownFence}`,
            '### 6.2 Tech Stack',
            stackSummary,
            '### 6.3 Folder Structure',
            'Suggested structure based on the confirmed platform and framework. These directories are a planning proposal, not a claim about an existing codebase.',
            `${markdownFence}text\n${folderStructure}\n${markdownFence}`,
          ].join('\n\n'),
          featureIds: [],
        },
        {
          id: 'sec_database',
          heading: '7. Database Schema',
          content: dataContractSection.join('\n\n'),
          featureIds: [],
        },
        {
          id: 'sec_constraints',
          heading: '8. Design & Technical Constraints',
          content: [
            '### 8.1 Design Constraints',
            discoveryConstraints
              .filter((value) =>
                /design|brand|accessib|device|mobile|user experience|ux/i.test(value),
              )
              .map(
                (value) =>
                  `- Follow the confirmed design constraint: ${value.replace(/[.!?]+$/, '')}.`,
              )
              .join('\n') ||
              'A visual system and device-specific interaction rules have not been selected yet.',
            '### 8.2 Technical Constraints',
            [
              ...discoveryConstraints
                .filter((value) =>
                  /constraint|platform|deadline|budget|privacy|security|performance/i.test(value),
                )
                .map(
                  (value) =>
                    `- Keep the implementation within this confirmed boundary: ${value.replace(/[.!?]+$/, '')}.`,
                ),
              stackSelections.length === 0
                ? '- Framework, persistence, and deployment choices remain open; do not assume a backend until the stack is selected.'
                : null,
            ]
              .filter(Boolean)
              .join('\n') ||
              '- No additional technical boundary is recorded for the selected stack.',
          ].join('\n\n'),
          featureIds: [],
        },
      ]

      const featureTraceability: PrdFeatureTraceability[] = allFeatures.map((feat) => ({
        featureId: feat.id,
        moduleId: feat.parentId,
        title: feat.title,
        priority: feat.priority,
      }))

      return {
        operationId,
        projectId: request.project.id,
        projectName,
        hierarchyRevision: request.canvasState.hierarchyRevision,
        discoveryRevision: request.canvasState.discoveryRevision,
        stackRevision: request.canvasState.stackRevision,
        status: 'ready',
        summary: `${projectName} PRD seeded from ${modules.length} modules and ${features.length} features.`,
        sections,
        featureTraceability,
        generatedAt: new Date().toISOString(),
      }
    },
  }
}

export const mockPrdGenerationService: PrdGenerationService = createMockPrdGenerationService()
