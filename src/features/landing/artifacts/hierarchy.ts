import { BarChart3, Receipt, Target, Wallet, type LucideIcon } from 'lucide-react'

/**
 * One illustrative project shared by every artifact preview in the showcase.
 * Presentation-only: nothing here reads or writes actual project state.
 */
export const SHOWCASE_PRODUCT = {
  name: 'Expense Tracker',
  meta: '3 features · 9 subfeatures',
  icon: Wallet,
} as const

export interface ShowcaseSubfeature {
  readonly id: string
  readonly label: string
  /** Outline number shared by task ownership rows and the PRD preview. */
  readonly code: string
}

export interface ShowcaseFeature {
  readonly id: string
  readonly label: string
  readonly icon: LucideIcon
  readonly subfeatures: readonly ShowcaseSubfeature[]
}

export interface ShowcaseTask {
  readonly id: string
  readonly label: string
  /** Subfeature this task is derived from. */
  readonly subfeatureId: string
}

export const SHOWCASE_FEATURES: readonly ShowcaseFeature[] = [
  {
    id: 'feat-expenses',
    label: 'Expenses',
    icon: Receipt,
    subfeatures: [
      { id: 'sub-expense-create', label: 'Create expense', code: '1.1' },
      { id: 'sub-expense-recurring', label: 'Recurring expenses', code: '1.2' },
      { id: 'sub-expense-categories', label: 'Categories', code: '1.3' },
    ],
  },
  {
    id: 'feat-budgets',
    label: 'Budgets',
    icon: Target,
    subfeatures: [
      { id: 'sub-budget-monthly', label: 'Monthly budget', code: '2.1' },
      { id: 'sub-budget-limits', label: 'Budget limits', code: '2.2' },
      { id: 'sub-budget-notifications', label: 'Notifications', code: '2.3' },
    ],
  },
  {
    id: 'feat-reports',
    label: 'Reports',
    icon: BarChart3,
    subfeatures: [
      { id: 'sub-report-summary', label: 'Spending summary', code: '3.1' },
      { id: 'sub-report-category', label: 'Category report', code: '3.2' },
      { id: 'sub-report-export', label: 'Export report', code: '3.3' },
    ],
  },
]

const TASKS: Record<string, readonly ShowcaseTask[]> = {
  'feat-expenses': [
    {
      id: 'task-expense-model',
      label: 'Define expense data model',
      subfeatureId: 'sub-expense-create',
    },
    { id: 'task-expense-api', label: 'Implement expense API', subfeatureId: 'sub-expense-create' },
    { id: 'task-expense-form', label: 'Build expense form', subfeatureId: 'sub-expense-create' },
    {
      id: 'task-expense-recurrence',
      label: 'Implement recurrence rules',
      subfeatureId: 'sub-expense-recurring',
    },
    {
      id: 'task-expense-categories',
      label: 'Implement category assignment',
      subfeatureId: 'sub-expense-categories',
    },
  ],
  'feat-budgets': [
    { id: 'task-budget-model', label: 'Define budget schema', subfeatureId: 'sub-budget-monthly' },
    {
      id: 'task-budget-validation',
      label: 'Implement budget validation',
      subfeatureId: 'sub-budget-limits',
    },
    {
      id: 'task-budget-notifications',
      label: 'Define notification behavior',
      subfeatureId: 'sub-budget-notifications',
    },
  ],
  'feat-reports': [
    {
      id: 'task-report-queries',
      label: 'Implement aggregation queries',
      subfeatureId: 'sub-report-summary',
    },
    {
      id: 'task-report-interface',
      label: 'Build category report interface',
      subfeatureId: 'sub-report-category',
    },
    {
      id: 'task-report-export',
      label: 'Implement export handler',
      subfeatureId: 'sub-report-export',
    },
  ],
}

/** Tasks derived from one feature, in display order. */
export function tasksForFeature(featureId: string): readonly ShowcaseTask[] {
  return TASKS[featureId] ?? []
}

/** The subfeature a task belongs to, or the feature's first subfeature. */
export function subfeatureForTask(
  feature: ShowcaseFeature,
  task: ShowcaseTask,
): ShowcaseSubfeature | undefined {
  return (
    feature.subfeatures.find((subfeature) => subfeature.id === task.subfeatureId) ??
    feature.subfeatures[0]
  )
}

/** Copy for the illustrative task detail panel. */
export const SHOWCASE_FOCUSED_TASK = {
  title: 'Build expense form',
  feature: 'Expenses',
  subfeature: 'Create expense',
  objective: 'Build the expense entry interface with amount, category, and validation behavior.',
} as const
