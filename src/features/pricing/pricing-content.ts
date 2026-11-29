export type PlanId = 'free' | 'pro' | 'max'
export type BillingPeriod = 'monthly' | 'yearly'

export type PriceInformation = { status: 'known'; amount: number } | { status: 'undecided' }

export interface PlanCatalogEntry {
  id: PlanId
  name: string
  badge: string | null
  landingBadge?: string
  highlighted: boolean
  description: string
  price: PriceInformation
  monthlyInterval: string
  yearlyInterval: string
  compactMonthlyInterval: string
  compactYearlyInterval: string
  ctaLabel: string
  usageSummary: string
  usageNote: string
  yearlyUsageNote: string
  extraUsageEligible: boolean
  sectionHeading: string
  features: readonly string[]
  landingPreviewFeatures: readonly string[]
}

export const PLAN_ORDER: readonly PlanId[] = ['free', 'pro', 'max']

export const PLAN_CATALOG: Record<PlanId, PlanCatalogEntry> = {
  free: {
    id: 'free',
    name: 'Free',
    badge: null,
    highlighted: false,
    description: 'Try the whole workflow on one project.',
    price: { status: 'known', amount: 0 },
    monthlyInterval: 'forever',
    yearlyInterval: 'forever',
    compactMonthlyInterval: '',
    compactYearlyInterval: '',
    ctaLabel: 'Get started',
    usageSummary: '— Monthly AI usage',
    usageNote: 'Resets monthly · no rollover',
    yearlyUsageNote: 'Resets monthly · no rollover',
    extraUsageEligible: false,
    sectionHeading: 'Planning tools',
    features: [
      'Guided project discovery',
      'Tech stack selection',
      'Feature Canvas',
      'Product requirements',
      'Acceptance criteria',
      'Task Canvas',
      'Markdown export',
    ],
    landingPreviewFeatures: [
      '1 active project',
      'Feature Canvas, PRD, AC, and tasks',
      'Markdown export',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    badge: 'Featured',
    landingBadge: 'Placeholder tier',
    highlighted: true,
    description: 'For regular planning across several projects.',
    price: { status: 'undecided' },
    monthlyInterval: '/ month',
    yearlyInterval: '/ year',
    compactMonthlyInterval: '/ mo',
    compactYearlyInterval: '/ yr',
    ctaLabel: 'Get Pro',
    usageSummary: '— Monthly AI usage',
    usageNote: 'Resets monthly · extra usage eligible',
    yearlyUsageNote: 'Monthly allowance, resets each month',
    extraUsageEligible: true,
    sectionHeading: 'Everything in Free, plus',
    features: [
      'AI-assisted revisions',
      'Diff preview before changes apply',
      'Version history',
      'Project library',
      '— active projects',
      'Email support',
    ],
    landingPreviewFeatures: [
      'Up to — active projects',
      'AI-assisted revisions and diffs',
      'Full version history',
      'Custom tech stack planning',
    ],
  },
  max: {
    id: 'max',
    name: 'Max',
    badge: null,
    highlighted: false,
    description: 'For heavy planning and large project libraries.',
    price: { status: 'undecided' },
    monthlyInterval: '/ month',
    yearlyInterval: '/ year',
    compactMonthlyInterval: '/ mo',
    compactYearlyInterval: '/ yr',
    ctaLabel: 'Get Max',
    usageSummary: '— Monthly AI usage',
    usageNote: 'Higher monthly allowance · resets monthly',
    yearlyUsageNote: 'Higher monthly allowance · resets monthly',
    extraUsageEligible: true,
    sectionHeading: 'Everything in Pro, plus',
    features: [
      'Higher monthly AI usage',
      '— active projects',
      'Optional extra usage purchases',
      'Priority support queue',
    ],
    landingPreviewFeatures: [
      'Higher monthly AI usage',
      '— active projects',
      'Optional extra usage purchases',
    ],
  },
}

export function formatPlanPrice(price: PriceInformation): string {
  if (price.status === 'known') {
    return `$${price.amount}`
  }
  return '$—'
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

export type ComparisonCell =
  | { kind: 'included'; label: string }
  | { kind: 'text'; text: string }
  | { kind: 'undecided'; text: string }

export interface ComparisonRow {
  id: string
  label: string
  values: Record<PlanId, ComparisonCell>
}

export interface ComparisonCategory {
  id: string
  title: string
  defaultOpen: boolean
  rows: readonly ComparisonRow[]
}

export const COMPARISON_GROUPS: readonly ComparisonCategory[] = [
  {
    id: 'usage-limits',
    title: 'Usage & limits',
    defaultOpen: true,
    rows: [
      {
        id: 'monthly-ai-usage',
        label: 'Monthly AI usage allowance',
        values: {
          free: { kind: 'undecided', text: '—' },
          pro: { kind: 'undecided', text: '—' },
          max: { kind: 'undecided', text: '—' },
        },
      },
      {
        id: 'active-projects',
        label: 'Active projects',
        values: {
          free: { kind: 'text', text: '1' },
          pro: { kind: 'undecided', text: '—' },
          max: { kind: 'undecided', text: '—' },
        },
      },
      {
        id: 'extra-usage',
        label: 'Optional extra usage purchases',
        values: {
          free: { kind: 'text', text: 'Not included' },
          pro: { kind: 'text', text: 'Eligible' },
          max: { kind: 'text', text: 'Eligible' },
        },
      },
    ],
  },
  {
    id: 'software-planning',
    title: 'Software planning',
    defaultOpen: true,
    rows: [
      {
        id: 'discovery',
        label: 'Project discovery',
        values: {
          free: { kind: 'included', label: 'Included' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
      {
        id: 'tech-stack',
        label: 'Tech stack selection',
        values: {
          free: { kind: 'included', label: 'Included' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
      {
        id: 'feature-canvas',
        label: 'Feature Canvas',
        values: {
          free: { kind: 'included', label: 'Included' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
      {
        id: 'prd',
        label: 'Product Requirements Document',
        values: {
          free: { kind: 'included', label: 'Included' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
      {
        id: 'acceptance-criteria',
        label: 'Acceptance criteria',
        values: {
          free: { kind: 'included', label: 'Included' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
      {
        id: 'implementation-tasks',
        label: 'Implementation tasks',
        values: {
          free: { kind: 'included', label: 'Included' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
    ],
  },
  {
    id: 'editing-management',
    title: 'Editing & project management',
    defaultOpen: false,
    rows: [
      {
        id: 'manual-editing',
        label: 'Manual editing on any artifact',
        values: {
          free: { kind: 'included', label: 'Included' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
      {
        id: 'ai-revisions',
        label: 'AI-assisted revisions & diff preview',
        values: {
          free: { kind: 'undecided', text: '—' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
      {
        id: 'version-history',
        label: 'Version history',
        values: {
          free: { kind: 'undecided', text: '—' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
      {
        id: 'project-library',
        label: 'Project library',
        values: {
          free: { kind: 'text', text: '1 project' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
    ],
  },
  {
    id: 'export-policies',
    title: 'Export & usage policies',
    defaultOpen: false,
    rows: [
      {
        id: 'markdown-export',
        label: 'Markdown & tasks/ export',
        values: {
          free: { kind: 'included', label: 'Included' },
          pro: { kind: 'included', label: 'Included' },
          max: { kind: 'included', label: 'Included' },
        },
      },
      {
        id: 'manual-no-usage',
        label: 'Manual editing & export consumption',
        values: {
          free: { kind: 'text', text: 'No AI usage' },
          pro: { kind: 'text', text: 'No AI usage' },
          max: { kind: 'text', text: 'No AI usage' },
        },
      },
      {
        id: 'rollover-policy',
        label: 'Monthly allowance rollover',
        values: {
          free: { kind: 'text', text: 'No rollover' },
          pro: { kind: 'text', text: 'No rollover' },
          max: { kind: 'text', text: 'No rollover' },
        },
      },
      {
        id: 'usage-order',
        label: 'Allowance consumption order',
        values: {
          free: { kind: 'text', text: 'Monthly only' },
          pro: { kind: 'text', text: 'Monthly first, then extra' },
          max: { kind: 'text', text: 'Monthly first, then extra' },
        },
      },
    ],
  },
] as const

/**
 * Purely illustrative example data matching FigCraft `Extra Usage Messaging` (`41977`–`42038`).
 * Separated intentionally from subscription catalog quantities.
 */
export const EXTRA_USAGE_ILLUSTRATION = {
  eyebrow: 'OPTIONAL ADD-ON',
  headline: 'More usage. Same plan.',
  description:
    'Add extra AI usage to your Pro or Max plan with a one-time purchase, without changing your subscription.',
  bullets: [
    'Available for active Pro and Max subscribers',
    'One-time purchase — no extra subscription',
    'Monthly allowance is always used first',
  ],
  panelTitle: 'AI usage',
  eligibilityPill: 'Pro & Max',
  monthlyExample: {
    title: 'Monthly allowance',
    value: '100 / 100 used',
    caption: 'Monthly allowance used first · resets monthly',
  },
  flowCue: 'Used after monthly allowance',
  extraExample: {
    title: 'Extra usage',
    value: '+50 available',
    caption: 'One-time purchase · does not change your plan',
  },
  panelFooter: 'Managed in Plan & Billing',
} as const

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
      'Supported payment methods, final pricing, and refund settlement terms are still provisional and will be published before paid checkout opens.',
  },
] as const
