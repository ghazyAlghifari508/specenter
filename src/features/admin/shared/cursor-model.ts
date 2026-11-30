/**
 * Deterministic synthetic cursor model for F21 tests and future mock services.
 * Cursors are opaque base64 offset tokens; no backend pagination protocol is
 * established here and no total count or last page is derived.
 */
export interface AdminCursorPage<T> {
  rows: T[]
  previousCursor: string | null
  nextCursor: string | null
}

export function encodeAdminCursor(offset: number): string {
  return btoa(`offset:${Math.max(0, Math.floor(offset))}`)
}

export function decodeAdminCursor(cursor: string | null): number {
  if (!cursor) {
    return 0
  }
  try {
    const decoded = atob(cursor)
    if (!decoded.startsWith('offset:')) {
      return 0
    }
    const offset = Number(decoded.slice('offset:'.length))
    return Number.isFinite(offset) && offset > 0 ? Math.floor(offset) : 0
  } catch {
    return 0
  }
}

export function paginateAdminCursor<T>(
  rows: readonly T[],
  cursor: string | null,
  pageSize: number,
): AdminCursorPage<T> {
  const size = Math.max(1, Math.floor(pageSize) || 1)
  const offset = decodeAdminCursor(cursor)
  const pageRows = rows.slice(offset, offset + size)
  return {
    rows: pageRows,
    previousCursor: offset > 0 ? encodeAdminCursor(Math.max(0, offset - size)) : null,
    nextCursor: offset + size < rows.length ? encodeAdminCursor(offset + size) : null,
  }
}
