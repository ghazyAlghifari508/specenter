/**
 * Pure administrative paging helpers shared by the mock service and the
 * pagination components. No React dependency.
 */
export const ADMIN_DEFAULT_PAGE_SIZE = 25
export const ADMIN_PAGE_SIZE_OPTIONS = [25, 50, 100] as const

export interface AdminPageInfo {
  total: number
  page: number
  pageSize: number
  totalPages: number
  firstIndex: number
  lastIndex: number
}

export interface AdminPageRange {
  first: number
  last: number
  text: string
}

function formatCount(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}

export function normalizeAdminPageSize(
  value: unknown,
  options: readonly number[] = ADMIN_PAGE_SIZE_OPTIONS,
): number {
  const parsed = Number(value)
  return options.includes(parsed) ? parsed : ADMIN_DEFAULT_PAGE_SIZE
}

export function reconcileAdminPage(page: number, totalItems: number, pageSize: number): number {
  const size = Math.max(1, Math.floor(pageSize) || 1)
  const totalPages = Math.max(1, Math.ceil(Math.max(0, totalItems) / size))
  const requested = Math.floor(page) || 1
  return Math.min(Math.max(1, requested), totalPages)
}

export function describeAdminPageRange(
  page: number,
  pageSize: number,
  totalItems: number,
): AdminPageRange {
  const size = Math.max(1, Math.floor(pageSize) || 1)
  const total = Math.max(0, Math.floor(totalItems))
  const safePage = reconcileAdminPage(page, total, size)
  if (total === 0) {
    return { first: 0, last: 0, text: 'Showing 0 of 0' }
  }
  const first = (safePage - 1) * size + 1
  const last = Math.min(safePage * size, total)
  return {
    first,
    last,
    text: `Showing ${formatCount(first)}–${formatCount(last)} of ${formatCount(total)}`,
  }
}

/**
 * First page, last page, and the current neighborhood with em-dash gaps.
 * Small result sets render every page; large sets avoid excessive controls.
 */
export function buildAdminPageWindow(
  page: number,
  totalPages: number,
): ReadonlyArray<number | 'gap'> {
  const total = Math.max(1, Math.floor(totalPages))
  const current = Math.min(Math.max(1, Math.floor(page)), total)
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1)
  }

  const candidates = Array.from(
    new Set(
      [1, current - 1, current, current + 1, total].filter((value) => value >= 1 && value <= total),
    ),
  ).sort((left, right) => left - right)

  const window: Array<number | 'gap'> = []
  for (const [index, candidate] of candidates.entries()) {
    const previous = candidates[index - 1]
    if (previous !== undefined && candidate - previous > 1) {
      window.push('gap')
    }
    window.push(candidate)
  }
  return window
}

/** Slice rows and derive the page info used by administrative read models. */
export function paginateAdminRows<T>(
  rows: readonly T[],
  requestedPage: number,
  requestedPageSize: number,
): { rows: T[]; info: AdminPageInfo } {
  const pageSize = Math.max(1, Math.floor(requestedPageSize) || ADMIN_DEFAULT_PAGE_SIZE)
  const total = rows.length
  const page = reconcileAdminPage(requestedPage, total, pageSize)
  const start = (page - 1) * pageSize
  const pageRows = rows.slice(start, start + pageSize)
  return {
    rows: pageRows,
    info: {
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      firstIndex: total === 0 ? 0 : start + 1,
      lastIndex: start + pageRows.length,
    },
  }
}
