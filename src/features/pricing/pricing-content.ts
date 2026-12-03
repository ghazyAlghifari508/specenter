export type PlanId = 'free' | 'starter' | 'pro' | 'max'
export type BillingPeriod = 'monthly' | 'yearly'

/**
 * Approved USD pricing for a plan.
 *
 * `annual` is the exact yearly payment — the equivalent of ten monthly payments
 * that grant twelve months of access. `effectiveMonthly` is `annual / 12`
 * rounded for display only and is never used to reconstruct `annual`.
 */
export interface PlanPricing {
  monthly: number
  annual: number
  effectiveMonthly: number
}

/** Display rounding of the actual yearly discount (2 unpaid months of 12 ≈ 16.7%). */
export const YEARLY_SAVINGS_LABEL = 'Save 17%'

export interface PlanCatalogEntry {
  id: PlanId
  name: string
  badge: string | null
  highlighted: boolean
  description: string
  pricing: PlanPricing
  ctaLabel: string
  usageNote: string
  /** Maximum projects stored simultaneously; `null` means unlimited. */
  projectLimit: number | null
  extraUsageEligible: boolean
  aiRevisionsIncluded: boolean
  previewChangesIncluded: boolean
  versionHistoryIncluded: boolean
  aiAgentIncluded: boolean
  sectionHeading: string
  features: readonly string[]
  landingPreviewFeatures: readonly string[]
}

export const PLAN_ORDER: readonly PlanId[] = ['free', 'starter', 'pro', 'max']

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === 'string' && PLAN_ORDER.includes(value as PlanId)
}

export const PLAN_CATALOG: Record<PlanId, PlanCatalogEntry> = {
  free: {
    id: 'free',
    name: 'Free',
    badge: null,
    highlighted: false,
    description: 'Explore your first project.',
    pricing: { monthly: 0, annual: 0, effectiveMonthly: 0 },
    ctaLabel: 'Get started',
    usageNote: 'Resets monthly — no rollover',
    projectLimit: 1,
    extraUsageEligible: false,
    aiRevisionsIncluded: false,
    previewChangesIncluded: false,
    versionHistoryIncluded: false,
    aiAgentIncluded: false,
    sectionHeading: 'Essential planning',
    features: ['1 project', 'Core planning artifacts', 'Manual editing', 'Markdown export'],
    landingPreviewFeatures: [
      '1 active project',
      'Feature Canvas, PRD, AC, and tasks',
      'Markdown export',
    ],
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    badge: null,
    highlighted: false,
    description: 'For personal and side projects.',
    pricing: { monthly: 1, annual: 10, effectiveMonthly: 0.83 },
    ctaLabel: 'Get Starter',
    usageNote: 'Resets monthly — no rollover',
    projectLimit: 3,
    extraUsageEligible: false,
    aiRevisionsIncluded: true,
    previewChangesIncluded: true,
    versionHistoryIncluded: false,
    aiAgentIncluded: false,
    sectionHeading: 'Personal projects',
    features: [
      'Everything in Free',
      'Up to 3 projects',
      'AI-assisted revisions',
      'Preview changes before applying',
    ],
    landingPreviewFeatures: [
      'Everything in Free',
      'AI-assisted revisions and diffs',
      'Diff preview before changes apply',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    badge: 'Featured',
    highlighted: true,
    description: 'For developers building regularly.',
    pricing: { monthly: 5, annual: 50, effectiveMonthly: 4.17 },
    ctaLabel: 'Get Pro',
    usageNote: 'Resets monthly — extra usage eligible',
    projectLimit: null,
    extraUsageEligible: true,
    aiRevisionsIncluded: true,
    previewChangesIncluded: true,
    versionHistoryIncluded: true,
    aiAgentIncluded: true,
    sectionHeading: 'Regular planning',
    features: [
      'Everything in Starter',
      'Unlimited projects',
      'Implement with AI Agent',
      'Version history',
      'Extra AI usage purchases',
    ],
    landingPreviewFeatures: ['Everything in Starter', 'Version history', 'Project library'],
  },
  max: {
    id: 'max',
    name: 'Max',
    badge: null,
    highlighted: false,
    description: 'For high-volume project planning.',
    pricing: { monthly: 10, annual: 100, effectiveMonthly: 8.33 },
    ctaLabel: 'Get Max',
    usageNote: 'Higher monthly allowance — resets monthly',
    projectLimit: null,
    extraUsageEligible: true,
    aiRevisionsIncluded: true,
    previewChangesIncluded: true,
    versionHistoryIncluded: true,
    aiAgentIncluded: true,
    sectionHeading: 'High-volume planning',
    features: [
      'Everything in Pro',
      'Unlimited projects',
      'Implement with AI Agent',
      'Higher monthly AI allowance',
      'Extra AI usage purchases',
    ],
    landingPreviewFeatures: [
      'Everything in Pro',
      'Higher monthly AI usage',
      'Optional extra usage purchases',
    ],
  },
}

/** Display label for the approved simultaneous project limit. */
export function getProjectLimitLabel(planId: PlanId): string {
  const limit = PLAN_CATALOG[planId].projectLimit
  return limit === null ? 'Unlimited' : String(limit)
}

/** Default plan-finder scenario (Starter / Building a side project). */
export const PLAN_FINDER_DEFAULT_PLAN_ID: PlanId = 'starter'

export interface PlanFinderScenario {
  planId: PlanId
  title: string
  description: string
  recommendation: string
}

/**
 * Plan-finder scenarios mapped to intended plan positioning only. No credit
 * quantities, project limits, or unconfirmed entitlements are introduced.
 */
export const PLAN_FINDER_SCENARIOS: Record<PlanId, PlanFinderScenario> = {
  free: {
    planId: 'free',
    title: 'Exploring an idea',
    description: "I'm planning my first software project.",
    recommendation: 'Explore the complete planning workflow with one project.',
  },
  starter: {
    planId: 'starter',
    title: 'Building a side project',
    description: 'I work on personal projects occasionally.',
    recommendation: 'Plan up to three personal or side projects.',
  },
  pro: {
    planId: 'pro',
    title: 'Building regularly',
    description: 'I plan and develop software on a regular basis.',
    recommendation:
      'Plan unlimited projects and hand them off directly to your preferred AI coding agent.',
  },
  max: {
    planId: 'max',
    title: 'Planning at scale',
    description: 'I frequently work on multiple or complex projects.',
    recommendation: 'For high-volume planning with unlimited projects and AI Agent implementation.',
  },
}

export interface PlanPriceView {
  amount: number
  amountLabel: string
  interval: string
  compactInterval: string
  annualNote: string | null
}

function formatUsd(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`
}

/**
 * Shared display price for a plan and billing cycle. Yearly shows the effective
 * monthly price plus the exact yearly payment; the yearly amount is never
 * derived from the rounded effective monthly price.
 */
export function getPlanPriceView(planId: PlanId, period: BillingPeriod): PlanPriceView {
  const { pricing } = PLAN_CATALOG[planId]
  const isFree = pricing.monthly === 0 && pricing.annual === 0
  const isYearly = period === 'yearly' && !isFree
  const amount = isYearly ? pricing.effectiveMonthly : pricing.monthly

  return {
    amount,
    amountLabel: formatUsd(amount),
    interval: isFree ? 'forever' : '/ month',
    compactInterval: isFree ? '' : '/ mo',
    annualNote: isYearly ? `Billed ${formatUsd(pricing.annual)} yearly` : null,
  }
}

export interface UsageOperationItem {
  id: string
  title: string
  description: string
  usageLabel: 'uses AI usage' | 'no AI usage'
  consumesAiUsage: boolean
}

export const AI_USAGE_OPERATIONS: readonly UsageOperationItem[] = [
  {
    id: 'feature-spec-gen',
    title: 'Feature and specification generation',
    description: 'Discovery, Feature Canvas, PRD, and acceptance criteria',
    usageLabel: 'uses AI usage',
    consumesAiUsage: true,
  },
  {
    id: 'task-gen',
    title: 'Implementation task generation',
    description: 'Task Canvas, dependencies, and task prompts',
    usageLabel: 'uses AI usage',
    consumesAiUsage: true,
  },
  {
    id: 'ai-revisions',
    title: 'AI-assisted revisions',
    description: 'Asking the assistant to change an existing artifact',
    usageLabel: 'uses AI usage',
    consumesAiUsage: true,
  },
  {
    id: 'manual-editing',
    title: 'Manual editing',
    description: 'Direct edits to any artifact without the assistant',
    usageLabel: 'no AI usage',
    consumesAiUsage: false,
  },
  {
    id: 'artifact-export',
    title: 'Artifact export',
    description: 'Markdown and task prompt files',
    usageLabel: 'no AI usage',
    consumesAiUsage: false,
  },
] as const

/**
 * Copy preserved from the former pricing AI-usage section. The section itself
 * was replaced by the interactive plan finder; these facts stay available for
 * a future FAQ update and are intentionally not rendered on the pricing page.
 */
export const AI_USAGE_POLICY_REFERENCE = {
  heading: 'What counts toward your AI usage?',
  description:
    'AI generation and revisions use your allowance. Reading, editing, and exporting your plan manually do not.',
  usesAllowance: {
    title: 'Uses your allowance',
    items: [
      'Generate features',
      'Generate product requirements',
      'Generate acceptance criteria',
      'Generate implementation tasks',
      'Request AI revisions',
    ],
    note: 'Only AI-powered operations count. Your monthly allowance resets each month.',
  },
  noAllowance: {
    title: "Doesn't use your allowance",
    items: [
      'Read existing plans',
      'Edit documents manually',
      'Manage tasks manually',
      'Export your artifacts',
    ],
    note: 'Running out of AI usage never locks the workspace. Existing projects stay readable and editable.',
  },
  helpLinkLabel: 'How AI usage works',
} as const

export type ComparisonCell =
  | { kind: 'included'; label: string }
  | { kind: 'excluded'; label: string }
  | { kind: 'text'; text: string }

export interface ComparisonRow {
  id: string
  label: string
  /** Resolves the cell for a plan from the shared plan catalog where applicable. */
  cell: (planId: PlanId) => ComparisonCell
}

export interface ComparisonCategory {
  id: string
  title: string
  defaultOpen: boolean
  rows: readonly ComparisonRow[]
}

const INCLUDED_CELL: ComparisonCell = { kind: 'included', label: 'Available' }
const EXCLUDED_CELL: ComparisonCell = { kind: 'excluded', label: 'Not available' }

function alwaysIncluded(): ComparisonCell {
  return INCLUDED_CELL
}

type ComparisonEntitlement =
  | 'extraUsageEligible'
  | 'aiRevisionsIncluded'
  | 'previewChangesIncluded'
  | 'versionHistoryIncluded'
  | 'aiAgentIncluded'

function entitlementCell(entitlement: ComparisonEntitlement) {
  return (planId: PlanId): ComparisonCell =>
    PLAN_CATALOG[planId][entitlement] ? INCLUDED_CELL : EXCLUDED_CELL
}

function projectLimitCell(planId: PlanId): ComparisonCell {
  return { kind: 'text', text: getProjectLimitLabel(planId) }
}

function comparisonCellKey(cell: ComparisonCell): string {
  return cell.kind === 'text' ? `text:${cell.text}` : cell.kind
}

/** True when a row shows a genuine difference between the four plans. */
export function comparisonRowDiffers(row: ComparisonRow): boolean {
  return new Set(PLAN_ORDER.map((planId) => comparisonCellKey(row.cell(planId)))).size > 1
}

export const COMPARISON_GROUPS: readonly ComparisonCategory[] = [
  {
    id: 'usage-limits',
    title: 'Usage & limits',
    defaultOpen: true,
    rows: [
      { id: 'projects', label: 'Projects', cell: projectLimitCell },
      {
        id: 'extra-usage-purchases',
        label: 'Extra AI usage purchases',
        cell: entitlementCell('extraUsageEligible'),
      },
    ],
  },
  {
    id: 'software-planning',
    title: 'Software planning',
    defaultOpen: true,
    rows: [
      { id: 'project-discovery', label: 'Project discovery', cell: alwaysIncluded },
      { id: 'tech-stack', label: 'Tech stack selection', cell: alwaysIncluded },
      { id: 'feature-canvas', label: 'Feature Canvas', cell: alwaysIncluded },
      { id: 'prd', label: 'Product Requirements Document', cell: alwaysIncluded },
      { id: 'acceptance-criteria', label: 'Acceptance Criteria', cell: alwaysIncluded },
      { id: 'task-canvas', label: 'Task Canvas', cell: alwaysIncluded },
    ],
  },
  {
    id: 'editing-management',
    title: 'Editing & project management',
    defaultOpen: true,
    rows: [
      { id: 'manual-editing', label: 'Manual editing', cell: alwaysIncluded },
      {
        id: 'ai-revisions',
        label: 'AI-assisted revisions',
        cell: entitlementCell('aiRevisionsIncluded'),
      },
      {
        id: 'preview-changes',
        label: 'Preview changes before applying',
        cell: entitlementCell('previewChangesIncluded'),
      },
      {
        id: 'version-history',
        label: 'Version history',
        cell: entitlementCell('versionHistoryIncluded'),
      },
    ],
  },
  {
    id: 'implementation-export',
    title: 'Implementation & export',
    defaultOpen: true,
    rows: [
      {
        id: 'ai-agent-implementation',
        label: 'Implement with AI Agent',
        cell: entitlementCell('aiAgentIncluded'),
      },
      { id: 'markdown-export', label: 'Markdown export', cell: alwaysIncluded },
    ],
  },
]

export interface PricingFaqItem {
  id: string
  question: string
  answer: string
}

export const PRICING_FAQ_ITEMS: readonly PricingFaqItem[] = [
  {
    id: 'how-ai-usage-works',
    question: 'How does AI usage work?',
    answer:
      'Your plan includes a monthly AI usage allowance for AI-powered generation and revisions. Manual editing and document exports do not consume usage.',
  },
  {
    id: 'yearly-billing',
    question: 'How does yearly billing work?',
    answer:
      'Yearly billing charges the full annual amount once for twelve months of access. Plan features are identical to Monthly, and your monthly AI usage allowance still resets every month — a full year of allowance is not granted up front.',
  },
  {
    id: 'when-out-of-usage',
    question: 'What happens when I run out of AI usage?',
    answer:
      'You can still open existing projects, edit artifacts manually, manage tasks, and export Markdown files without consuming AI usage. Active Pro and Max subscribers may also purchase optional extra AI usage.',
  },
  {
    id: 'manual-edits-free',
    question: 'Can I edit generated specifications manually?',
    answer:
      'Yes. Direct edits to your Feature Canvas, PRD, acceptance criteria, and task plans never consume AI usage.',
  },
  {
    id: 'purchase-extra-usage',
    question: 'Can I purchase additional usage?',
    answer:
      'Active Pro and Max subscribers can make a one-time extra AI usage purchase separately from their subscription. The Free plan is not eligible for extra AI usage.',
  },
  {
    id: 'unused-rollover',
    question: 'Does unused monthly usage roll over?',
    answer:
      'No. Monthly AI usage allowances renew on a monthly schedule, and unused monthly allowance does not carry over into the next cycle—even when billed yearly.',
  },
  {
    id: 'extra-usage-renewal',
    question: 'Does extra usage renew automatically?',
    answer:
      'No. Extra AI usage is a one-time purchase only, with no automatic renewal, no automatic top-up, and no pay-as-you-go billing.',
  },
  {
    id: 'consumption-order',
    question: 'Which usage allowance is consumed first?',
    answer:
      'Your available monthly AI usage allowance is always consumed first. Any available extra AI usage balance is only used once your monthly allowance runs out.',
  },
  {
    id: 'change-plan',
    question: 'Can I change my plan later?',
    answer:
      'Plan upgrades and switches will be managed in Plan & Billing when subscriptions launch. Detailed upgrade proration and cancellation rules are still provisional.',
  },
  {
    id: 'external-agents',
    question: 'Does a Specenter subscription include Claude Code or Codex?',
    answer:
      'No. Specenter exports plain Markdown specifications for external coding tools like Claude Code, Codex, Cursor, Google Antigravity, and OpenCode, and does not include subscriptions to those tools.',
  },
  {
    id: 'what-to-export',
    question: 'What can I export?',
    answer:
      'You can export your planning workspace as Markdown artifacts—including prd.md, acceptance-criteria.md, and ordered tasks/ prompt files—at any time without consuming AI usage.',
  },
  {
    id: 'payment-methods',
    question: 'Which payment methods are available?',
    answer:
      'Supported payment methods and refund settlement terms are still provisional and will be published before paid checkout opens.',
  },
] as const
