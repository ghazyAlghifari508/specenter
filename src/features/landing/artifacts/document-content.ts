/**
 * Approved illustrative planning documents for the landing showcase.
 * Both documents belong to the same Expense Tracker project, so their wording,
 * section numbering, and identifiers must stay aligned.
 */
export type DocumentBlockKind = 'title' | 'h2' | 'h3' | 'paragraph'

export interface DocumentBlock {
  readonly id: string
  readonly kind: DocumentBlockKind
  readonly text: string
}

export interface ShowcaseDocument {
  /** File label shown in the document chrome, e.g. `prd.md`. */
  readonly file: string
  /** Title shown in the document header. */
  readonly header: string
  /** Body title, always visible so a reset never leaves an empty frame. */
  readonly title: string
  readonly blocks: readonly DocumentBlock[]
}

export function documentWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean)
}

export function countDocumentWords(document: ShowcaseDocument): number {
  return document.blocks.reduce((total, block) => total + documentWords(block.text).length, 0)
}

const PRD_BLOCKS: readonly DocumentBlock[] = [
  {
    id: 'prd-1-overview-heading',
    kind: 'h2',
    text: '1. Product overview',
  },
  {
    id: 'prd-1-overview-intro',
    kind: 'paragraph',
    text: 'Expense Tracker is a personal finance application that helps users record daily expenses, organize financial transactions, manage monthly budgets, and understand spending patterns. The initial release focuses on manual expense tracking and predictable budgeting without relying on external banking integrations.',
  },
  {
    id: 'prd-1-overview-users',
    kind: 'paragraph',
    text: 'The primary users are individuals who need a simple way to understand where their money goes and monitor spending against planned monthly limits.',
  },
  { id: 'prd-2-expenses-heading', kind: 'h2', text: '2. Expenses' },
  { id: 'prd-2-1-heading', kind: 'h3', text: '2.1 Create expense' },
  {
    id: 'prd-2-1-fields',
    kind: 'paragraph',
    text: 'Users can create expense records by providing an amount, category, transaction date, and optional description. Each record must belong to the authenticated account and contain a stable identifier.',
  },
  {
    id: 'prd-2-1-validation',
    kind: 'paragraph',
    text: 'The application must validate required fields before saving. After a successful creation, update the relevant spending totals. Users can edit or remove existing expense records, with associated reports and budget calculations updated accordingly.',
  },
  { id: 'prd-2-2-heading', kind: 'h3', text: '2.2 Recurring expenses' },
  {
    id: 'prd-2-2-occurrences',
    kind: 'paragraph',
    text: 'Users can configure weekly or monthly recurrence for an expense. Each scheduled occurrence creates a separate transaction associated with its original recurrence rule.',
  },
  {
    id: 'prd-2-2-history',
    kind: 'paragraph',
    text: 'Changes to a recurrence rule affect future occurrences without modifying historical transactions. Disabling a rule prevents future generation while retaining existing records.',
  },
  { id: 'prd-2-3-heading', kind: 'h3', text: '2.3 Categories' },
  {
    id: 'prd-2-3-defaults',
    kind: 'paragraph',
    text: 'Users can organize expenses using default and custom categories. Custom categories may be renamed or removed.',
  },
  {
    id: 'prd-2-3-reassignment',
    kind: 'paragraph',
    text: 'If a category contains existing transactions, the application must require reassignment before deletion. Historical reports must remain consistent after category changes.',
  },
  { id: 'prd-3-budgets-heading', kind: 'h2', text: '3. Budgets' },
  { id: 'prd-3-1-heading', kind: 'h3', text: '3.1 Monthly budget' },
  {
    id: 'prd-3-1-limit',
    kind: 'paragraph',
    text: 'Users can create monthly budgets for individual expense categories. Each budget contains a spending limit, applicable category, and month.',
  },
  { id: 'prd-3-2-heading', kind: 'h3', text: '3.2 Budget limits' },
  {
    id: 'prd-3-2-remaining',
    kind: 'paragraph',
    text: 'The remaining budget is calculated from the configured spending limit minus the total matching expenses for the selected month. Budget values must be recalculated whenever an expense is added, updated, or deleted.',
  },
  { id: 'prd-3-3-heading', kind: 'h3', text: '3.3 Notifications' },
  {
    id: 'prd-3-3-threshold',
    kind: 'paragraph',
    text: 'The application notifies users when spending reaches a configured threshold or exceeds the monthly limit. Repeated notifications for the same unchanged threshold state should be prevented.',
  },
  { id: 'prd-4-reports-heading', kind: 'h2', text: '4. Reports' },
  { id: 'prd-4-1-heading', kind: 'h3', text: '4.1 Spending summary' },
  {
    id: 'prd-4-1-ranges',
    kind: 'paragraph',
    text: 'Users can review spending totals for selected date ranges, including monthly summaries and comparisons between periods.',
  },
  { id: 'prd-4-2-heading', kind: 'h3', text: '4.2 Category report' },
  {
    id: 'prd-4-2-reconcile',
    kind: 'paragraph',
    text: 'Reports display spending distribution across categories. Category totals must reconcile with the overall expense total.',
  },
  { id: 'prd-4-3-heading', kind: 'h3', text: '4.3 Export report' },
  {
    id: 'prd-4-3-export',
    kind: 'paragraph',
    text: 'Users can export filtered expense records using a consistent currency and date format. Exports must include only records belonging to the current account.',
  },
  { id: 'prd-5-data-heading', kind: 'h2', text: '5. Data requirements and constraints' },
  {
    id: 'prd-5-money',
    kind: 'paragraph',
    text: 'Monetary values must use fixed decimal precision. Each expense requires a valid amount, category reference, transaction date, and account ownership.',
  },
  {
    id: 'prd-5-invalid',
    kind: 'paragraph',
    text: 'Invalid operations must not modify stored records. The application must provide understandable loading, empty, error, and success states where appropriate.',
  },
  {
    id: 'prd-5-exclusions',
    kind: 'paragraph',
    text: 'The first release excludes bank synchronization, investment tracking, currency conversion, and shared financial accounts.',
  },
]

const AC_BLOCKS: readonly DocumentBlock[] = [
  {
    id: 'ac-intro',
    kind: 'paragraph',
    text: 'These criteria define the expected behavior, data constraints, and validation requirements of the features described in the Expense Tracker product requirements document.',
  },
  { id: 'ac-1-heading', kind: 'h2', text: '1. Expenses' },
  { id: 'ac-1-1-heading', kind: 'h3', text: 'AC-1.1 — Create expense' },
  {
    id: 'ac-1-1-record',
    kind: 'paragraph',
    text: 'An expense record must contain a positive monetary amount, a valid category, and a transaction date. Monetary amounts support a maximum of two decimal places.',
  },
  {
    id: 'ac-1-1-validation',
    kind: 'paragraph',
    text: 'If a required field is empty or invalid, the application must prevent record creation and display an appropriate field-level validation message. No invalid record may affect spending totals.',
  },
  {
    id: 'ac-1-1-created',
    kind: 'paragraph',
    text: 'After successful creation, the new expense must appear in the transaction history and contribute exactly once to the corresponding monthly spending total.',
  },
  {
    id: 'ac-1-1-edit',
    kind: 'paragraph',
    text: 'Editing an expense must replace its previous values without creating a duplicate transaction. If an update fails, the previously stored record must remain unchanged.',
  },
  { id: 'ac-1-2-heading', kind: 'h3', text: 'AC-1.2 — Recurring expenses' },
  {
    id: 'ac-1-2-intervals',
    kind: 'paragraph',
    text: 'A recurrence rule must support weekly and monthly intervals.',
  },
  {
    id: 'ac-1-2-unique',
    kind: 'paragraph',
    text: 'Each scheduled occurrence must create exactly one expense record associated with the original recurrence rule. Reprocessing the same occurrence must not create duplicate records.',
  },
  {
    id: 'ac-1-2-future',
    kind: 'paragraph',
    text: 'Editing the recurrence rule must affect only future occurrences. Disabling the rule must prevent future generation without removing existing expense history.',
  },
  { id: 'ac-1-3-heading', kind: 'h3', text: 'AC-1.3 — Category assignment' },
  {
    id: 'ac-1-3-reference',
    kind: 'paragraph',
    text: 'Each expense must reference an available default category or a custom category belonging to the current account.',
  },
  {
    id: 'ac-1-3-delete',
    kind: 'paragraph',
    text: 'Renaming a category must preserve all associated expense records. Deleting a category that contains transactions must require reassignment before deletion can proceed.',
  },
  { id: 'ac-2-heading', kind: 'h2', text: '2. Budgets' },
  { id: 'ac-2-1-heading', kind: 'h3', text: 'AC-2.1 — Monthly budget' },
  {
    id: 'ac-2-1-record',
    kind: 'paragraph',
    text: 'Each budget must contain a valid category, applicable month, and positive monetary spending limit.',
  },
  {
    id: 'ac-2-1-conflict',
    kind: 'paragraph',
    text: 'The system must prevent invalid or conflicting budget records for the same category and month.',
  },
  { id: 'ac-2-2-heading', kind: 'h3', text: 'AC-2.2 — Budget limits' },
  {
    id: 'ac-2-2-remaining',
    kind: 'paragraph',
    text: 'Remaining budget must equal the configured spending limit minus the sum of matching expenses within the applicable month.',
  },
  {
    id: 'ac-2-2-updates',
    kind: 'paragraph',
    text: 'Creating, editing, or deleting an expense must update the corresponding remaining budget accurately. Exceeding the limit must be reflected without silently changing the configured budget.',
  },
  { id: 'ac-2-3-heading', kind: 'h3', text: 'AC-2.3 — Notifications' },
  {
    id: 'ac-2-3-threshold',
    kind: 'paragraph',
    text: 'When spending reaches a configured threshold, the application must display the corresponding notification.',
  },
  {
    id: 'ac-2-3-repeat',
    kind: 'paragraph',
    text: 'An unchanged monthly threshold state must not produce repeated notifications. Notification behavior must remain consistent after relevant expense modifications.',
  },
  { id: 'ac-3-heading', kind: 'h2', text: '3. Reports' },
  { id: 'ac-3-1-heading', kind: 'h3', text: 'AC-3.1 — Spending summary' },
  {
    id: 'ac-3-1-total',
    kind: 'paragraph',
    text: 'Displayed spending totals must equal the sum of eligible expense records within the selected date range.',
  },
  {
    id: 'ac-3-1-empty',
    kind: 'paragraph',
    text: 'If no records exist within that range, display an appropriate empty state rather than fabricated values.',
  },
  { id: 'ac-3-2-heading', kind: 'h3', text: 'AC-3.2 — Category report' },
  {
    id: 'ac-3-2-reconcile',
    kind: 'paragraph',
    text: 'Category subtotals must reconcile with the overall spending total. Updating the selected filters must update both summary and category values consistently.',
  },
  { id: 'ac-3-3-heading', kind: 'h3', text: 'AC-3.3 — Export report' },
  {
    id: 'ac-3-3-filters',
    kind: 'paragraph',
    text: 'Exported records must respect the active filters and include the expense identifier, amount, category, date, and description.',
  },
  {
    id: 'ac-3-3-account',
    kind: 'paragraph',
    text: 'Exports must not contain financial records belonging to another account.',
  },
  { id: 'ac-4-heading', kind: 'h2', text: '4. Non-functional requirements' },
  {
    id: 'ac-4-safety',
    kind: 'paragraph',
    text: 'Validation failures must preserve existing records. Unauthorized access must not expose account-owned expenses, budgets, categories, or report data.',
  },
  {
    id: 'ac-4-states',
    kind: 'paragraph',
    text: 'Loading, empty, and error states must remain understandable and must not display fabricated financial information.',
  },
  { id: 'ac-5-heading', kind: 'h2', text: '5. Definition of done' },
  {
    id: 'ac-5-verification',
    kind: 'paragraph',
    text: 'Each implementation task must satisfy its associated acceptance criteria before being marked complete. Failed verification must be reported and resolved before completion.',
  },
]

export const PRODUCT_REQUIREMENTS_DOCUMENT: ShowcaseDocument = {
  file: 'prd.md',
  header: 'Product requirements',
  title: 'Expense Tracker — Product Requirements Document',
  blocks: PRD_BLOCKS,
}

export const ACCEPTANCE_CRITERIA_DOCUMENT: ShowcaseDocument = {
  file: 'ac.md',
  header: 'Acceptance criteria',
  title: 'Acceptance Criteria — Expense Tracker',
  blocks: AC_BLOCKS,
}

export const SHOWCASE_DOCUMENTS = {
  prd: PRODUCT_REQUIREMENTS_DOCUMENT,
  acceptance: ACCEPTANCE_CRITERIA_DOCUMENT,
} as const
