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
  /** Illustrative project the document belongs to. */
  readonly project: string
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

/**
 * Compact PRD excerpt (~115 words). The streaming illustration demonstrates how
 * Specenter structures a specification, so the excerpt stays representative and
 * structured instead of reproducing a whole document.
 */
const PRD_BLOCKS: readonly DocumentBlock[] = [
  { id: 'prd-1-overview-heading', kind: 'h2', text: '1. Product overview' },
  {
    id: 'prd-1-overview-body',
    kind: 'paragraph',
    text: 'Expense Tracker helps users record daily expenses, manage monthly budgets, and understand spending patterns. The initial release focuses on manual transaction tracking without external banking integrations.',
  },
  { id: 'prd-2-scope-heading', kind: 'h2', text: '2. Product scope' },
  {
    id: 'prd-2-scope-body',
    kind: 'paragraph',
    text: 'Users can create and edit expense records, organize transactions into categories, configure recurring expenses, and review spending history. Each transaction belongs to the authenticated account and includes an amount, category, and date.',
  },
  { id: 'prd-2-1-heading', kind: 'h3', text: '2.1 Recurring expenses' },
  {
    id: 'prd-2-1-body',
    kind: 'paragraph',
    text: 'Support weekly and monthly recurrence. Each scheduled occurrence creates a separate transaction. Changes to recurrence rules must not modify previously recorded expenses.',
  },
  { id: 'prd-3-budgets-heading', kind: 'h2', text: '3. Budget management' },
  {
    id: 'prd-3-budgets-body',
    kind: 'paragraph',
    text: 'Users can define category-based monthly spending limits. Remaining budgets must update whenever relevant expenses are created, edited, or deleted.',
  },
  { id: 'prd-4-reports-heading', kind: 'h2', text: '4. Reports' },
  {
    id: 'prd-4-reports-body',
    kind: 'paragraph',
    text: 'Provide spending summaries, category breakdowns, and filtered transaction exports.',
  },
]

/**
 * Compact acceptance-criteria excerpt (~95 words) covering one representative
 * criterion per feature area instead of the complete criteria document.
 */
const AC_BLOCKS: readonly DocumentBlock[] = [
  { id: 'ac-1-heading', kind: 'h2', text: '1. Expenses' },
  { id: 'ac-1-1-heading', kind: 'h3', text: 'AC-1.1 — Create expense' },
  {
    id: 'ac-1-1-body',
    kind: 'paragraph',
    text: 'An expense requires a positive amount, valid category, and transaction date. Invalid values must prevent record creation. Successful records must contribute exactly once to the corresponding monthly spending total.',
  },
  { id: 'ac-1-2-heading', kind: 'h3', text: 'AC-1.2 — Recurring expenses' },
  {
    id: 'ac-1-2-body',
    kind: 'paragraph',
    text: 'Each scheduled occurrence must create exactly one transaction. Updating a recurrence rule must affect future occurrences only. Disabling a rule must preserve previously recorded expenses.',
  },
  { id: 'ac-2-heading', kind: 'h2', text: '2. Budgets' },
  { id: 'ac-2-1-heading', kind: 'h3', text: 'AC-2.1 — Budget limits' },
  {
    id: 'ac-2-1-body',
    kind: 'paragraph',
    text: 'Remaining budget must equal the configured limit minus matching monthly expenses. Creating, editing, or deleting an expense must update the calculated balance.',
  },
  { id: 'ac-3-heading', kind: 'h2', text: '3. Reports' },
  { id: 'ac-3-1-heading', kind: 'h3', text: 'AC-3.1 — Spending summary' },
  {
    id: 'ac-3-1-body',
    kind: 'paragraph',
    text: 'Report totals must match the selected transaction date range. Category subtotals must reconcile with the overall spending total.',
  },
]

export const PRODUCT_REQUIREMENTS_DOCUMENT: ShowcaseDocument = {
  file: 'prd.md',
  project: 'Expense Tracker',
  title: 'Expense Tracker',
  blocks: PRD_BLOCKS,
}

export const ACCEPTANCE_CRITERIA_DOCUMENT: ShowcaseDocument = {
  file: 'ac.md',
  project: 'Expense Tracker',
  title: 'Acceptance Criteria — Expense Tracker',
  blocks: AC_BLOCKS,
}

export const SHOWCASE_DOCUMENTS = {
  prd: PRODUCT_REQUIREMENTS_DOCUMENT,
  acceptance: ACCEPTANCE_CRITERIA_DOCUMENT,
} as const
