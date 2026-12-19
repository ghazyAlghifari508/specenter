import {
  WIREFRAME_DEVICE_VIEWPORTS,
  type WireframeDevice,
  type WireframeLayoutType,
  type WireframeNodePosition,
  type WireframePage,
  type WireframeSectionContent,
  type WireframeSectionLayout,
  type WireframeViewportState,
} from './wireframe-schema'
import type {
  WireframePageSource,
  WireframeProjectDomain,
  WireframeSectionSource,
  WireframeSourceSnapshot,
} from './wireframe-source'
import { clampWireframeZoom } from './wireframe-viewport'

const FRAME_GAP = 96
const FRAME_PADDING = 96
const FRAME_HEADER = 28

const SECTION_KEYWORDS: readonly { type: WireframeLayoutType; pattern: RegExp }[] = [
  {
    type: 'table-list',
    pattern:
      /\b(?:list|inbox|queue|table|directory|history|records?|transactions?|tickets?|invoices?|orders?|entries|grid|rows?|manage|search|filter|filters?)\b/i,
  },
  {
    type: 'reporting',
    pattern:
      /\b(?:report|reports|reporting|chart|charts|analytics|insights?|metrics?|statistics|stats|volume|trend|breakdown|summary|workload)\b/i,
  },
  {
    type: 'calendar-scheduling',
    pattern:
      /\b(?:calendar|schedule|scheduling|availability|appointments?|bookings?|time slots?|date range|dates?|slots?)\b/i,
  },
  {
    type: 'detail',
    pattern:
      /\b(?:detail|details|information|info|conversation|comments?|notes?|history|timeline|activity)\b/i,
  },
  {
    type: 'form',
    pattern:
      /\b(?:form|settings?|profile|preferences?|configuration|configure|fields?|inputs?|create|add|edit|update|submit|name|password|search|filter|filters?)\b/i,
  },
  {
    type: 'catalog-grid',
    pattern:
      /\b(?:catalog|products?|items?|cards?|grid|gallery|listings?|inventory|plans?|pricing|packages?|courses?|recipes?)\b/i,
  },
  {
    type: 'content-article',
    pattern:
      /\b(?:content|article|description|text|copy|story|brief|details|documentation|faq|help|about)\b/i,
  },
  {
    type: 'authentication',
    pattern: /\b(?:login|sign[ -]?in|sign[ -]?up|authentication|password|email verification)\b/i,
  },
]

function includesDomain(
  snapshot: WireframeSourceSnapshot,
  domain: WireframeProjectDomain,
): boolean {
  return snapshot.projectDomains.includes(domain)
}

function classifyByKeywords<T extends WireframeLayoutType>(
  text: string,
  keywords: readonly { type: T; pattern: RegExp }[],
  fallback: T,
): T {
  const normalized = text.trim().toLowerCase().replace(/\s+/g, ' ')
  for (const keyword of keywords) {
    if (keyword.pattern.test(normalized)) {
      return keyword.type
    }
  }
  return fallback
}

function pageText(snapshot: WireframeSourceSnapshot, page: WireframePageSource): string {
  return [
    page.name,
    page.slug,
    page.title,
    page.description,
    page.sections.map((section) => section.title).join(' '),
    snapshot.projectName,
    snapshot.ideaText,
    snapshot.confirmedRequirements.join(' '),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

/**
 * Picks a low-fidelity page composition from the canonical page identity,
 * section structure, confirmed project context, and domain. It is deterministic:
 * no model or network call is involved.
 */
export function classifyWireframePageLayout(
  snapshot: WireframeSourceSnapshot,
  page: WireframePageSource,
): WireframeLayoutType {
  const text = pageText(snapshot, page)
  const pageName = page.name.trim().toLowerCase().replace(/\s+/g, ' ')
  const sectionTitles = page.sections.map((section) =>
    section.title.trim().toLowerCase().replace(/\s+/g, ' '),
  )

  if (
    /\b(?:login|sign[ -]?in|sign[ -]?up|register|registration|auth(?:entication)?|forgot password|reset password)\b/i.test(
      pageName,
    )
  ) {
    return 'authentication'
  }
  if (/\b(?:admin|administration|settings?|configuration|preferences?)\b/i.test(pageName)) {
    return 'settings'
  }
  if (/\b(?:manage|list|inbox|queue|history|directory)\b/i.test(pageName)) {
    return 'table-list'
  }
  if (
    /\b(?:create|add|new|edit|update|checkout|submit|register|invite|apply|record)\b/i.test(
      pageName,
    )
  ) {
    return 'form'
  }
  if (
    /\b(?:detail|details|conversation|conversation view|inspect)\b/i.test(pageName) ||
    /\bticket\s*(?:#|detail|details|record)\b/i.test(pageName)
  ) {
    return 'detail'
  }
  if (/\b(?:schedule|calendar|availability|appointment|booking|reservation)\b/i.test(pageName)) {
    return 'calendar-scheduling'
  }
  if (
    /\b(?:report|reports|reporting|analytics|insights?|statistics|volume|budget|spending)\b/i.test(
      pageName,
    )
  ) {
    return 'reporting'
  }
  if (/\b(?:catalog|products?|storefront|inventory|listings?|menu)\b/i.test(pageName)) {
    return 'catalog-grid'
  }
  if (/\b(?:dashboard|overview|home|homepage|landing|summary)\b/i.test(pageName)) {
    return 'dashboard'
  }
  if (
    /\b(?:ticket|tickets|inbox|queue|list|table|tasks?|projects?|transactions?|orders?)\b/i.test(
      pageName,
    )
  ) {
    return 'table-list'
  }
  if (
    /\b(?:article|content|blog|news|post|docs?|documentation|guide|help|about)\b/i.test(pageName)
  ) {
    return 'content-article'
  }

  const sectionHint = classifyByKeywords(sectionTitles.join(' '), SECTION_KEYWORDS, 'generic')
  if (sectionHint !== 'generic') {
    return sectionHint
  }
  if (
    includesDomain(snapshot, 'support') &&
    /ticket|support|inbox/.test(text) &&
    /\b(?:search|filter|queue)\b/.test(text)
  ) {
    return 'table-list'
  }
  if (
    includesDomain(snapshot, 'finance') &&
    /\b(?:expense|budget|transaction|ledger)\b/.test(text)
  ) {
    return /\b(?:report|summary|overview)\b/.test(text) ? 'reporting' : 'table-list'
  }
  if (includesDomain(snapshot, 'booking') && /\b(?:appointment|booking|schedule)\b/.test(text)) {
    return /\b(?:availability|calendar|date)\b/.test(text) ? 'calendar-scheduling' : 'form'
  }
  if (
    includesDomain(snapshot, 'marketplace') &&
    /\b(?:product|shop|store|cart|checkout)\b/.test(text)
  ) {
    return /\b(?:checkout|cart)\b/.test(text) ? 'form' : 'catalog-grid'
  }
  if (includesDomain(snapshot, 'education') && /\b(?:course|lesson|class|student)\b/.test(text)) {
    return 'catalog-grid'
  }
  if (includesDomain(snapshot, 'content') && /\b(?:article|post|news|content)\b/.test(text)) {
    return 'content-article'
  }
  if (/\b(?:create|add|new|edit|form|submit)\b/i.test(sectionTitles.join(' '))) {
    return 'form'
  }
  if (/\b(?:list|table|queue)\b/i.test(sectionTitles.join(' '))) {
    return 'table-list'
  }
  return 'generic'
}

/**
 * Classifies a screen section into a concrete low-fidelity structure. Unknown
 * sections preserve the confirmed section title and fall back to a conservative
 * neutral content structure rather than inventing unsupported behavior.
 */
export function classifyWireframeSectionLayout(
  snapshot: WireframeSourceSnapshot,
  page: WireframePageSource,
  section: WireframeSectionSource,
): WireframeLayoutType {
  const title = section.title.trim().toLowerCase().replace(/\s+/g, ' ')
  const titleHint = classifyByKeywords(title, SECTION_KEYWORDS, 'generic')
  if (titleHint !== 'generic') {
    return titleHint
  }

  const context = `${page.name} ${page.description} ${snapshot.ideaText}`.toLowerCase()
  if (/\b(?:sign[ -]?in|log[ -]?in|login|sign[ -]?up|authentication|password)\b/.test(title)) {
    return 'authentication'
  }
  if (/\b(?:chart|metric|trend|report|insight|analytics)\b/.test(title)) {
    return 'reporting'
  }
  if (/\b(?:search|filter|sort|query)\b/.test(title)) {
    return 'form'
  }
  if (/\b(?:note|comment|message|thread|conversation)\b/.test(title)) {
    return 'detail'
  }
  if (/\b(?:availability|appointment|booking|calendar)\b/.test(title)) {
    return 'calendar-scheduling'
  }
  if (/\b(?:settings?|profile|account|preferences?|configuration)\b/.test(title)) {
    return 'form'
  }
  if (/\b(?:list|table|queue|inbox)\b/.test(title)) {
    return 'table-list'
  }
  if (/\b(?:create|add|edit|update|record|submit)\b/.test(title)) {
    return 'form'
  }
  if (
    /\b(?:items?|products?|catalog|cards?|courses?|plans?)\b/.test(title) ||
    (includesDomain(snapshot, 'marketplace') && /\b(?:product|catalog)\b/.test(context))
  ) {
    return 'catalog-grid'
  }
  if (/\b(?:detail|information|overview|summary)\b/.test(title)) {
    return 'detail'
  }
  return 'generic'
}

function defaultSectionDescription(
  snapshot: WireframeSourceSnapshot,
  page: WireframePageSource,
  section: WireframeSectionSource,
): string {
  const title = section.title.trim()
  const pageLabel = page.name.trim() || snapshot.projectName || 'this page'
  if (/\b(?:search|filter)\b/i.test(title)) {
    return `Search and narrow ${pageLabel.toLowerCase()} results.`
  }
  if (/\b(?:report|chart|analytics|metric)\b/i.test(title)) {
    return 'Summary metrics and trends.'
  }
  if (/\b(?:note|comment|message)\b/i.test(title)) {
    return 'Notes and updates for this record.'
  }
  if (/\b(?:settings?|profile|configuration)\b/i.test(title)) {
    return 'Review and update these preferences.'
  }
  if (/\b(?:ticket|list|table|inbox|queue)\b/i.test(title)) {
    return 'Review items with clear status and ownership.'
  }
  if (/\b(?:availability|appointment|booking|calendar|schedule)\b/i.test(title)) {
    return 'Choose an available date and time.'
  }
  return `Placeholder content for ${title}.`
}

function defaultRows(layout: WireframeLayoutType): number {
  if (layout === 'table-list') return 5
  if (layout === 'reporting') return 4
  if (layout === 'catalog-grid') return 3
  if (layout === 'calendar-scheduling') return 4
  if (layout === 'settings' || layout === 'form') return 3
  if (layout === 'detail') return 2
  return 3
}

export function generateSectionLayout(
  snapshot: WireframeSourceSnapshot,
  page: WireframePageSource,
  section: WireframeSectionSource,
  order: number,
): WireframeSectionLayout {
  const layoutType = classifyWireframeSectionLayout(snapshot, page, section)
  const content: WireframeSectionContent = {
    description: defaultSectionDescription(snapshot, page, section),
    placeholder: { rows: defaultRows(layoutType) },
  }
  return {
    sectionId: section.id,
    title: section.title,
    linkedFeatureIds: [...section.linkedFeatureIds],
    layoutType,
    content,
    order,
    manuallyEdited: false,
  }
}

export function createDefaultSectionContent(
  snapshot: WireframeSourceSnapshot,
  page: WireframePageSource,
  section: WireframeSectionSource,
): WireframeSectionContent {
  return {
    description: defaultSectionDescription(snapshot, page, section),
    placeholder: { rows: defaultRows(classifyWireframeSectionLayout(snapshot, page, section)) },
  }
}

export function createWireframePage(
  snapshot: WireframeSourceSnapshot,
  page: WireframePageSource,
  nowIso: string,
): WireframePage {
  const sections = [...page.sections].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  return {
    pageId: page.pageId,
    sourceSitemapRevision: snapshot.sourceSitemapRevision,
    name: page.name,
    slug: page.slug,
    title: page.title,
    description: page.description,
    parentPageId: page.parentPageId,
    order: page.order,
    linkedFeatureIds: [...page.linkedFeatureIds],
    layout: classifyWireframePageLayout(snapshot, page),
    sectionLayouts: sections.map((section, index) =>
      generateSectionLayout(snapshot, page, section, index),
    ),
    manuallyEdited: false,
    device: 'desktop',
    updatedAt: nowIso,
  }
}

export function computeWireframeFrameSize(
  device: WireframeDevice,
  layout: WireframeLayoutType,
): { width: number; height: number } {
  const viewport = WIREFRAME_DEVICE_VIEWPORTS[device]
  if (device === 'desktop') {
    return { ...viewport }
  }
  if (device === 'tablet') {
    const extra =
      layout === 'table-list' || layout === 'dashboard' || layout === 'settings' ? 120 : 0
    return { width: viewport.width, height: Math.min(viewport.height + extra, 1180) }
  }
  const extra =
    layout === 'table-list' || layout === 'dashboard' || layout === 'reporting' ? 180 : 80
  return { width: viewport.width, height: Math.min(viewport.height + extra, 1120) }
}

export function computeWireframePositions(
  pages: readonly Pick<WireframePage, 'pageId' | 'device' | 'layout'>[],
  startX = FRAME_PADDING,
  startY = FRAME_PADDING,
): Record<string, WireframeNodePosition> {
  const positions: Record<string, WireframeNodePosition> = {}
  let cursorX = startX
  for (const page of pages) {
    const size = computeWireframeFrameSize(page.device, page.layout)
    positions[page.pageId] = { x: cursorX, y: startY }
    cursorX += size.width + FRAME_GAP
  }
  return positions
}

export function getWireframePageBounds(
  page: Pick<WireframePage, 'pageId' | 'device' | 'layout' | 'position'>,
): { x: number; y: number; width: number; height: number } {
  const size = computeWireframeFrameSize(page.device, page.layout)
  const position = page.position ?? { x: FRAME_PADDING, y: FRAME_PADDING }
  return {
    x: position.x,
    y: position.y,
    width: size.width,
    height: size.height + FRAME_HEADER,
  }
}

export function computeWireframeFitViewport(
  pages: readonly Pick<WireframePage, 'pageId' | 'device' | 'layout' | 'position'>[],
  canvasWidth: number,
  canvasHeight: number,
): WireframeViewportState {
  if (pages.length === 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    return { x: 0, y: 0, zoom: 1, canvasWidth, canvasHeight }
  }
  const bounds = pages.map((page) => getWireframePageBounds(page))
  const minX = Math.min(...bounds.map((bound) => bound.x))
  const minY = Math.min(...bounds.map((bound) => bound.y))
  const maxX = Math.max(...bounds.map((bound) => bound.x + bound.width))
  const maxY = Math.max(...bounds.map((bound) => bound.y + bound.height))
  const contentWidth = Math.max(1, maxX - minX)
  const contentHeight = Math.max(1, maxY - minY)
  const padding = 48
  const usableWidth = Math.max(1, canvasWidth - padding * 2)
  const usableHeight = Math.max(1, canvasHeight - padding * 2)
  const zoom = clampWireframeZoom(
    Math.min(usableWidth / contentWidth, usableHeight / contentHeight),
  )
  const centerX = minX + contentWidth / 2
  const centerY = minY + contentHeight / 2
  return {
    x: canvasWidth / 2 - centerX * zoom,
    y: canvasHeight / 2 - centerY * zoom,
    zoom,
    canvasWidth,
    canvasHeight,
  }
}

export function isWireframeApplicable(snapshot: WireframeSourceSnapshot): boolean {
  if (snapshot.applicability === 'not-applicable') {
    return false
  }
  return !(
    snapshot.platform === 'backend-api' ||
    /\b(?:backend[- ]only|backend api|rest(?:ful)? api service|api service|headless service|microservice)\b/i.test(
      snapshot.ideaText,
    )
  )
}
