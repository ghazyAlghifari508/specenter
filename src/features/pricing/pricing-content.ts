/** Single source of the plan universe shared by pricing, billing and the server. */
export const PLAN_IDS = ['free', 'starter', 'pro', 'max'] as const
export type PlanId = (typeof PLAN_IDS)[number]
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

export const PLAN_ORDER: readonly PlanId[] = PLAN_IDS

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
    aiRevisionsIncluded: true,
    previewChangesIncluded: true,
    versionHistoryIncluded: false,
    aiAgentIncluded: false,
    sectionHeading: 'Essential planning',
    features: ['1 project', 'Core planning artifacts', 'AI-assisted revisions', 'Markdown export'],
    landingPreviewFeatures: [
      '1 active project',
      'Feature Canvas, Spec, AC, and tasks',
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
      'Implement with AI Agent (coming soon)',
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
      'Implement with AI Agent (coming soon)',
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

/**
 * Three verified plan highlights shown in the Plan Finder recommendation card.
 * The wording reuses the plan catalog's approved feature names; Max keeps the
 * high-volume positioning with the same three entitlements as Pro and no
 * invented credit quantities.
 */
export const PLAN_FINDER_BENEFITS: Record<PlanId, readonly [string, string, string]> = {
  free: ['1 project', 'Core planning artifacts', 'Markdown export'],
  starter: ['Up to 3 projects', 'AI-assisted revisions', 'Preview changes before applying'],
  pro: [
    'Unlimited projects',
    'Implement with AI Agent (coming soon)',
    'Extra credit purchases (coming soon)',
  ],
  max: [
    'Unlimited projects',
    'Implement with AI Agent (coming soon)',
    'Extra credit purchases (coming soon)',
  ],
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
    description: 'Discovery, Feature Canvas, Spec, and acceptance criteria',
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
    id: 'proposal-review',
    title: 'Review proposals and export Markdown',
    description: 'Review, apply, or discard a ready proposal and export planning artifacts',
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
 * Shared AI-usage facts for pricing and help content.
 */
export const AI_USAGE_POLICY_REFERENCE = {
  heading: 'What counts toward your AI usage?',
  description:
    'AI generation and revisions use your allowance. Reading, reviewing proposals, and exporting Markdown do not.',
  usesAllowance: {
    title: 'Uses your allowance',
    items: [
      'Generate features',
      'Generate product requirements',
      'Generate acceptance criteria',
      'Generate implementation tasks',
      'Request AI-assisted revisions on every plan',
    ],
    note: 'Only AI-powered operations count. Your monthly allowance resets each month.',
  },
  noAllowance: {
    title: "Doesn't use your allowance",
    items: ['Read existing plans', 'Review or discard a ready proposal', 'Export your artifacts'],
    note: 'Existing artifacts remain readable and exportable when AI usage runs out. AI revisions resume when usage is available.',
  },
  helpLinkLabel: 'How AI credits work',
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

const INCLUDED_CELL: ComparisonCell = { kind: 'included', label: 'Available' }
const EXCLUDED_CELL: ComparisonCell = { kind: 'excluded', label: 'Not available' }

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

/**
 * Differences-only rows for the compact Compare plans table, in display order.
 * Every row separates at least one plan from the others; the core planning
 * capabilities all four plans share are stated once in the supporting copy
 * instead of being repeated as identical rows.
 */
export const COMPARISON_ROWS: readonly ComparisonRow[] = [
  { id: 'projects', label: 'Projects', cell: projectLimitCell },
  {
    id: 'version-history',
    label: 'Version history',
    cell: entitlementCell('versionHistoryIncluded'),
  },
  {
    id: 'ai-agent-implementation',
    label: 'Implement with AI Agent',
    cell: (planId) =>
      PLAN_CATALOG[planId].aiAgentIncluded ? { kind: 'text', text: 'Coming soon' } : EXCLUDED_CELL,
  },
  {
    id: 'extra-credit-purchases',
    label: 'Extra credit purchases',
    cell: (planId) =>
      PLAN_CATALOG[planId].extraUsageEligible
        ? { kind: 'text', text: 'Coming soon' }
        : EXCLUDED_CELL,
  },
]

export interface PricingFaqItem {
  id: string
  question: string
  answer: string
}

export const PRICING_FAQ_ITEMS: readonly PricingFaqItem[] = [
  {
    id: 'free-plan-included',
    question: "What's included in the Free plan?",
    answer:
      'You can plan one project, generate product requirements, acceptance criteria, and implementation tasks, request AI-assisted revisions within your allowance, and export your plan as Markdown.',
  },
  {
    id: 'project-limits',
    question: 'How many projects can I create?',
    answer:
      'Free includes one project, Starter includes up to three, and Pro and Max include unlimited projects. Each project contains its own planning documents and implementation tasks. AI generation remains subject to your credit allowance.',
  },
  {
    id: 'ai-agent-implementation',
    question: 'Which plans include AI Agent implementation?',
    answer:
      'AI Agent implementation is planned for Pro and Max and is not available yet. Free and Starter users can still export their planning documents as Markdown and use them manually with their preferred coding tools.',
  },
  {
    id: 'ai-credits',
    question: 'How do AI credits work?',
    answer:
      'AI-powered generation and revisions consume credits. Reading, reviewing or discarding proposals, and exporting Markdown do not. Your monthly credit allowance resets each month, and unused monthly credits do not roll over.',
  },
  {
    id: 'out-of-ai-credits',
    question: 'What happens when I run out of AI credits?',
    answer:
      'You can still read and export your existing plans. AI generation and revisions resume when credits are available. Pro and Max subscribers can purchase extra credits.',
  },
  {
    id: 'purchase-extra-credits',
    question: 'Can I purchase additional AI credits?',
    answer:
      'Extra credits are planned for Pro and Max as a one-time purchase and are not available yet. There are no automatic top-ups or additional recurring charges.',
  },
  {
    id: 'yearly-billing',
    question: 'How does yearly billing work?',
    // Yearly prices are read from the shared plan catalog so they stay in sync.
    answer: `Pay for 10 months and get 12 months of access. Starter costs ${formatUsd(PLAN_CATALOG.starter.pricing.annual)} per year, Pro costs ${formatUsd(PLAN_CATALOG.pro.pricing.annual)}, and Max costs ${formatUsd(PLAN_CATALOG.max.pricing.annual)}. Your AI credit allowance still resets monthly.`,
  },
  {
    id: 'external-coding-agents',
    question: 'Does Specenter include Claude Code or Codex?',
    answer:
      'No. Specenter provides the planning and agent handoff workflow. Access to external coding agents is separate and may require its own subscription or API credits.',
  },
] as const
