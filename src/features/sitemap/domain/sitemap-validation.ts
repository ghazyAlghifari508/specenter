import type { SitemapPage } from './sitemap-schema'

export interface SitemapValidationIssue {
  pageId: string | null
  code:
    | 'empty-name'
    | 'duplicate-id'
    | 'duplicate-slug'
    | 'invalid-slug'
    | 'missing-parent'
    | 'self-parent'
    | 'cycle'
    | 'duplicate-order'
  message: string
}

export interface SitemapValidationResult {
  valid: boolean
  rootPageId: string | null
  issues: SitemapValidationIssue[]
}

const SLUG_PATTERN = /^\/$|^\/[a-z0-9][a-z0-9-]*(?:\/(?:[a-z0-9][a-z0-9-]*|:[a-z][a-z0-9-]*))*$/

export function getSitemapDescendantIds(pages: readonly SitemapPage[], pageId: string): string[] {
  const childrenByParent = new Map<string, string[]>()
  for (const page of pages) {
    if (!page.parentPageId) {
      continue
    }
    const siblings = childrenByParent.get(page.parentPageId) ?? []
    siblings.push(page.id)
    childrenByParent.set(page.parentPageId, siblings)
  }
  const visited = new Set<string>()
  const queue = [...(childrenByParent.get(pageId) ?? [])]
  while (queue.length > 0) {
    const current = queue.shift()!
    if (current === pageId || visited.has(current)) {
      continue
    }
    visited.add(current)
    for (const nest of childrenByParent.get(current) ?? []) {
      if (!visited.has(nest)) {
        queue.push(nest)
      }
    }
  }
  return Array.from(visited)
}

export function validateSitemap(pages: readonly SitemapPage[]): SitemapValidationResult {
  const issues: SitemapValidationIssue[] = []
  const byId = new Map<string, SitemapPage>()
  const slugOwners = new Map<string, string>()

  for (const page of pages) {
    if (byId.has(page.id)) {
      issues.push({
        pageId: page.id,
        code: 'duplicate-id',
        message: `Duplicate page identity "${page.id}".`,
      })
    } else {
      byId.set(page.id, page)
    }
    if (page.name.trim().length === 0) {
      issues.push({
        pageId: page.id,
        code: 'empty-name',
        message: 'Page name is required.',
      })
    }
    if (!SLUG_PATTERN.test(page.slug)) {
      issues.push({
        pageId: page.id,
        code: 'invalid-slug',
        message: `Page slug "${page.slug}" must be a lowercase path like /tickets.`,
      })
    }
    const previousOwner = slugOwners.get(page.slug)
    if (previousOwner !== undefined) {
      issues.push({
        pageId: page.id,
        code: 'duplicate-slug',
        message: `Slug "${page.slug}" is already used by another page.`,
      })
    } else {
      slugOwners.set(page.slug, page.id)
    }
  }

  for (const page of pages) {
    if (!page.parentPageId) {
      continue
    }
    if (page.parentPageId === page.id) {
      issues.push({
        pageId: page.id,
        code: 'self-parent',
        message: 'A page cannot be its own parent.',
      })
      continue
    }
    if (!byId.has(page.parentPageId)) {
      issues.push({
        pageId: page.id,
        code: 'missing-parent',
        message: `${page.name} references a missing parent page.`,
      })
      continue
    }
  }

  for (const page of pages) {
    const seen = new Set<string>([page.id])
    let cursor: SitemapPage | undefined = page
    while (cursor?.parentPageId) {
      if (seen.has(cursor.parentPageId)) {
        issues.push({
          pageId: page.id,
          code: 'cycle',
          message: 'Circular page hierarchy detected.',
        })
        break
      }
      seen.add(cursor.parentPageId)
      cursor = byId.get(cursor.parentPageId)
    }
  }

  const siblingOrders = new Map<string, Set<number>>()
  for (const page of pages) {
    const key = page.parentPageId ?? '__root__'
    const orders = siblingOrders.get(key) ?? new Set<number>()
    if (orders.has(page.order)) {
      issues.push({
        pageId: page.id,
        code: 'duplicate-order',
        message: 'Sibling pages must have distinct order values.',
      })
    }
    orders.add(page.order)
    siblingOrders.set(key, orders)
  }

  const root = pages.find((page) => page.parentPageId === null) ?? null
  return {
    valid: issues.length === 0,
    rootPageId: root?.id ?? null,
    issues,
  }
}

/**
 * A reparent is valid only when the page is not root, the destination exists
 * and differs from the current parent, and the destination is not the page or
 * any of its descendants (no cycles).
 */
export function validateReparentPage(
  pages: readonly SitemapPage[],
  pageId: string,
  targetParentId: string | null,
): { valid: boolean; reason: string | null } {
  const page = pages.find((candidate) => candidate.id === pageId)
  if (!page) {
    return { valid: false, reason: 'Selected page no longer exists.' }
  }
  if (!page.parentPageId) {
    return { valid: false, reason: 'The root page cannot be moved under another page.' }
  }
  if (targetParentId === null) {
    return { valid: false, reason: 'Choose a parent page for this page.' }
  }
  const target = pages.find((candidate) => candidate.id === targetParentId)
  if (!target) {
    return { valid: false, reason: 'Destination page does not exist.' }
  }
  if (target.id === page.id) {
    return { valid: false, reason: "A page can't become its own parent." }
  }
  if (getSitemapDescendantIds(pages, page.id).includes(target.id)) {
    return { valid: false, reason: "Can't move a page under its own descendant." }
  }
  return { valid: true, reason: null }
}
