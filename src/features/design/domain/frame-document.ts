import type { DesignDevice, DesignScreen, ProjectDesignDirection } from '@/schemas/design'
import { DESIGN_DEVICE_VIEWPORTS, deviceForViewport, resolveScreenViewport } from './canvas-layout'
import type { PrototypeNavigationItem } from './prototype-navigation'

/**
 * Deterministic local HTML-document builder for Design frames (R38.34,
 * R38.36.1). Pure and framework-free so generation, canvas rendering,
 * Preview, and Code inspection all share ONE document (§7/§22):
 *
 * - stored `screen.html` is used verbatim (only shell-normalised);
 * - otherwise the same builder produces the document from the screen's
 *   metadata and the committed Design Direction (palette, typography,
 *   radius/spacing tokens) — never a single fixed palette, never the
 *   Specenter chrome colors.
 *
 * R38.36.1 replaces the generic capability templates (single-feature
 * sidebar, repeated feature-name heading, "Capability details"
 * subtitle, Edit/Share/Archive trio, Highlights card, hash-invented
 * statistics) with intent-based compositions: a screen is classified
 * from the semantics of its feature subtree (commerce catalog,
 * appointment booking, product management, existing bookings,
 * checkout, order status, pricing, …) and rendered as the composition
 * a real user would operate for that job. Unknown structures fall back
 * to a `content` composition built from the feature's own sections —
 * never to the rejected capability-detail template.
 *
 * Documents are self-contained (inline CSS, no scripts, no external
 * resources), so they render inside a fully sandboxed iframe (§8).
 */

export type ScreenArchetype =
  | 'catalog'
  | 'booking'
  | 'bookings'
  | 'manage'
  | 'checkout'
  | 'order-status'
  | 'dashboard'
  | 'auth'
  | 'landing'
  | 'pricing'
  | 'settings'
  | 'form'
  | 'list'
  | 'detail'
  | 'content'

/**
 * Intent rules, most specific first. Classification runs twice: first
 * over the screen name alone (strong signal), then over the whole
 * feature subtree (name + description + subfeature titles + criteria)
 * so a feature named "Services" whose subfeatures include "Book
 * appointment" still becomes a booking screen.
 */
const ARCHETYPE_RULES: readonly { archetype: ScreenArchetype; pattern: RegExp }[] = [
  { archetype: 'settings', pattern: /\b(settings|preferences|configuration|config)\b/ },
  {
    archetype: 'auth',
    pattern: /\b(sign[\s-]?in|log[\s-]?in|sign[\s-]?up|register|auth\w*|password|forgot)\b/,
  },
  { archetype: 'pricing', pattern: /\b(pricing plans?|pricing|subscription tiers?|plan tiers)\b/ },
  {
    archetype: 'order-status',
    pattern:
      /\b(order status|track\w*\s+(my\s+)?orders?|order tracking|delivery status|my orders?|purchase history|order history|my purchases)\b/,
  },
  {
    archetype: 'checkout',
    pattern:
      /\b(checkout|place order|complete\s+(a\s+|your\s+)?purchase|complete\s+(a\s+|your\s+)?order|purchase|buy now|pay now|make a payment|payment)\b/,
  },
  {
    archetype: 'bookings',
    pattern:
      /\b(my bookings?|view bookings?|manage bookings?|booking management|booking history|appointments?\s+(list|history)|upcoming appointments?|my appointments?|reservations?\s+(list|history))\b/,
  },
  {
    archetype: 'booking',
    pattern: /\b(bookings?|appointments?|reservations?|reserve|schedule|availability)\b/,
  },
  { archetype: 'manage', pattern: /\b(manag\w*|admin\w*|inventory)\b/ },
  { archetype: 'form', pattern: /\b(edit|create|add|new)\s+(product|item|service)s?\b/ },
  {
    archetype: 'catalog',
    pattern: /\b(catalog|shop|store|storefront|marketplace|browse|products?|menu)\b/,
  },
  { archetype: 'landing', pattern: /\b(landing|marketing|homepage|home page|hero)\b/ },
  { archetype: 'dashboard', pattern: /\b(dashboard|overview|summary|home|analytics|reports?)\b/ },
  { archetype: 'detail', pattern: /\b(detail|details|profile)\b/ },
  { archetype: 'form', pattern: /\b(create|add|new|edit|form|input)\b/ },
  {
    archetype: 'list',
    pattern: /\b(list|history|transactions|items|records?|collection|inbox|members?|users?)\b/,
  },
]

export function detectScreenArchetype(input: {
  name: string
  description?: string
  featureTitles?: readonly string[]
  criteriaTitles?: readonly string[]
}): ScreenArchetype {
  const name = input.name.toLowerCase()
  for (const rule of ARCHETYPE_RULES) {
    if (rule.pattern.test(name)) return rule.archetype
  }
  const haystack = [
    name,
    input.description ?? '',
    ...(input.featureTitles ?? []),
    ...(input.criteriaTitles ?? []),
  ]
    .join(' ')
    .toLowerCase()
  for (const rule of ARCHETYPE_RULES) {
    if (rule.pattern.test(haystack)) return rule.archetype
  }
  return 'content'
}

export interface ScreenSection {
  title: string
  description?: string
}

export interface ScreenDocumentInput {
  screen: DesignScreen
  direction: ProjectDesignDirection
  featureTitles: readonly string[]
  criteriaTitles: readonly string[]
  /** Legacy label-only navigation fallback; new generation supplies `navigation`. */
  navigationTitles?: readonly string[]
  /** Canonical screen navigation (R38.43); prefers stable screen IDs. */
  navigation?: readonly PrototypeNavigationItem[]
  /** Project/brand name shown in app chrome; defaults to the screen name. */
  brandName?: string
  /** Subfeature sections (title + node description) driving content layouts. */
  sections?: readonly ScreenSection[]
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** Small deterministic hash → stable pseudo-variation per screen id. */
function hashString(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

function truncate(value: string, max: number): string {
  const trimmed = value.trim()
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed
}

function directionCss(direction: ProjectDesignDirection): string {
  const { colorPalette, typography, tokens } = direction
  const radius = tokens.radius ?? '8px'
  const baseSize = tokens['font-size-base'] ?? '16px'
  const spacing = /^\d+(\.\d+)?px$/.test(tokens.spacing ?? '') ? tokens.spacing : '16px'
  const fontFamily = typography.fallback
    ? `'${typography.primary}', ${typography.fallback}`
    : `'${typography.primary}', sans-serif`
  return `:root{
  --bg:${colorPalette.background};--surface:${colorPalette.surface};
  --ink:${colorPalette.onSurface};--primary:${colorPalette.primary};
  --primary-ink:#ffffff;--radius:${radius};--space:${spacing};
  --primary-soft:color-mix(in srgb, var(--primary) 12%, var(--surface));
  --muted:color-mix(in srgb, var(--ink) 62%, var(--surface));
  --line:color-mix(in srgb, var(--ink) 14%, var(--surface));
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{font-family:${fontFamily};font-size:${baseSize};background:var(--bg);color:var(--ink);line-height:1.5}
button{font:inherit;cursor:pointer}
svg{display:block}
.btn{display:inline-flex;align-items:center;gap:8px;border:0;border-radius:var(--radius);padding:10px 18px;font-weight:600;background:var(--primary);color:var(--primary-ink);text-decoration:none}
.btn.secondary{background:var(--surface);color:var(--ink);border:1px solid var(--line)}
.btn.ghost{background:transparent;color:var(--primary)}
.btn.sm{padding:7px 12px;font-size:.88em}
input,select,textarea{font:inherit;width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface);color:var(--ink)}
label{display:block;font-size:.85em;font-weight:600;margin-bottom:6px;color:var(--muted)}
.field{margin-bottom:14px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:20px}
.muted{color:var(--muted)}
.chip{display:inline-block;padding:2px 10px;border:1px solid var(--line);border-radius:999px;background:var(--surface);font-size:.8em}
table{width:100%;border-collapse:collapse}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);font-size:.9em;vertical-align:middle}
th{color:var(--muted);font-weight:600}
.daygrid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.day{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:var(--radius);height:40px;font-weight:600}
.day.selected{background:var(--primary);color:var(--primary-ink);border-color:var(--primary)}
.day.today{border-color:var(--primary);color:var(--primary)}
.day.past{opacity:.35}
.wd{font-size:.72em;color:var(--muted);text-align:center;font-weight:700;padding:4px 0}
.slot{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:var(--radius);height:42px;font-weight:600}
.slot.selected{background:var(--primary);color:var(--primary-ink);border-color:var(--primary)}
.slot:disabled{opacity:.35;text-decoration:line-through}
@media (max-width:640px){.stack{flex-direction:column!important}.grid{grid-template-columns:1fr!important}}`
}

function pageShell(
  screen: DesignScreen,
  direction: ProjectDesignDirection,
  archetype: ScreenArchetype,
  bodyHtml: string,
  documentHeights: Record<DesignDevice, number>,
): string {
  const heightMetas = (Object.entries(documentHeights) as [DesignDevice, number][])
    .map(([device, height]) => `<meta name="specenter-height-${device}" content="${height}">`)
    .join('\n')
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${heightMetas}
<title>${escapeHtml(screen.name)}</title>
<style>${directionCss(direction)}</style>
</head>
<body data-screen-archetype="${archetype}">
${bodyHtml}
</body>
</html>`
}

/* ------------------------------------------------------------------ */
/* Inline SVG icon set (no emoji, no external assets — §7)             */
/* ------------------------------------------------------------------ */

const ICON_PATHS: Record<string, string> = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4-4"/>',
  cart: '<path d="M3 4h2l2.4 12.2a1 1 0 0 0 1 .8H19a1 1 0 0 0 1-.8L21.5 8H6"/><circle cx="9.5" cy="20.5" r="1.3"/><circle cx="17" cy="20.5" r="1.3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chevR: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m4 12.5 5 5L20 6.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-5.5 8-5.5s6.5 1.5 8 5.5"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  home: '<path d="m3 11 9-7 9 7"/><path d="M5.5 9.5V20h13V9.5"/>',
  arrow: '<path d="M4 12h15M13.5 6l6 6-6 6"/>',
  receipt: '<path d="M6 3h12v18l-2-1.4L14 21l-2-1.4L10 21l-2-1.4L6 21z"/><path d="M9 8h6M9 12h6"/>',
  truck:
    '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18.5" r="1.8"/><circle cx="17.5" cy="18.5" r="1.8"/>',
  card: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10.5h18"/>',
  shield:
    '<path d="M12 3l7 2.8V12c0 4.4-3 7.4-7 9-4-1.6-7-4.6-7-9V5.8z"/><path d="m9 11.8 2.2 2.2L15.5 9.7"/>',
  dots: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  chat: '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z"/>',
  sliders:
    '<path d="M4 7h9M17.5 7H20M4 17h11M19.5 17H20"/><circle cx="15" cy="7" r="2.2"/><circle cx="17" cy="17" r="2.2"/>',
}

function icon(name: string, size = 18): string {
  const path = ICON_PATHS[name] ?? ICON_PATHS.grid!
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${path}</svg>`
}

function starIcon(filled: boolean, size = 13): string {
  const fill = filled ? 'currentColor' : 'none'
  const opacity = filled ? '1' : '0.35'
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true" style="flex:none;color:#d97706;opacity:${opacity}"><path d="m12 3 2.7 5.6 6.1.8-4.4 4.2 1 6-5.4-2.9-5.4 2.9 1-6L3.2 9.4l6.1-.8z"/></svg>`
}

function ratingStars(rating: number): string {
  const full = Math.round(rating)
  return Array.from({ length: 5 }, (_, i) => starIcon(i < full)).join('')
}

function navIconFor(title: string): string {
  const t = title.toLowerCase()
  if (/book|appointment|schedule|calendar|reserv/.test(t)) return 'calendar'
  if (/product|shop|catalog|store|inventory|stock|item/.test(t)) return 'box'
  if (/order|checkout|receipt|invoice/.test(t)) return 'receipt'
  if (/setting|preference|config/.test(t)) return 'gear'
  if (/dash|home|overview/.test(t)) return 'home'
  if (/pric|plan|billing|payment|card|subscri/.test(t)) return 'card'
  if (/user|profile|account|team|member|customer/.test(t)) return 'user'
  if (/report|analytic|metric|chart|stat/.test(t)) return 'grid'
  if (/message|chat|inbox|mail|notif/.test(t)) return 'chat'
  if (/search|browse|discover/.test(t)) return 'search'
  if (/cart|basket/.test(t)) return 'cart'
  return 'grid'
}

/* ------------------------------------------------------------------ */
/* Representative commerce content (deterministic, §5)                 */
/* ------------------------------------------------------------------ */

interface Product {
  name: string
  price: number
  category: string
  glyph: string
  rating: number
  reviews: number
}

const PRODUCTS: readonly Product[] = [
  {
    name: 'Ceramic Pour-Over Set',
    price: 48,
    category: 'Kitchen',
    glyph: 'cup',
    rating: 4.8,
    reviews: 214,
  },
  {
    name: 'Canvas Market Tote',
    price: 24,
    category: 'Accessories',
    glyph: 'tote',
    rating: 4.6,
    reviews: 318,
  },
  { name: 'Aura Desk Lamp', price: 62, category: 'Home', glyph: 'lamp', rating: 4.7, reviews: 189 },
  {
    name: 'Wireless Headphones',
    price: 129,
    category: 'Audio',
    glyph: 'audio',
    rating: 4.9,
    reviews: 1024,
  },
  {
    name: 'Potted Olive Tree',
    price: 28,
    category: 'Home',
    glyph: 'plant',
    rating: 4.5,
    reviews: 96,
  },
  {
    name: 'Insulated Steel Bottle',
    price: 32,
    category: 'Kitchen',
    glyph: 'bottle',
    rating: 4.7,
    reviews: 542,
  },
  {
    name: 'Haven Lounge Chair',
    price: 240,
    category: 'Home',
    glyph: 'chair',
    rating: 4.8,
    reviews: 73,
  },
  {
    name: 'Dotted Notebook Duo',
    price: 18,
    category: 'Stationery',
    glyph: 'book',
    rating: 4.6,
    reviews: 427,
  },
  {
    name: 'Round Sunglasses',
    price: 85,
    category: 'Accessories',
    glyph: 'glasses',
    rating: 4.4,
    reviews: 158,
  },
  {
    name: 'Runner Sneakers',
    price: 96,
    category: 'Apparel',
    glyph: 'shoe',
    rating: 4.7,
    reviews: 689,
  },
  {
    name: 'Vitamin C Serum',
    price: 44,
    category: 'Beauty',
    glyph: 'bottle',
    rating: 4.8,
    reviews: 931,
  },
  {
    name: 'Oslo Wall Clock',
    price: 54,
    category: 'Home',
    glyph: 'clock',
    rating: 4.5,
    reviews: 204,
  },
]

const CATALOG_COUNT = 8

function catalogProducts(screenId: string): Product[] {
  const seed = hashString(screenId)
  return Array.from({ length: CATALOG_COUNT }, (_, i) => PRODUCTS[(seed + i) % PRODUCTS.length]!)
}

interface StockRow {
  product: Product
  stock: number
}

function manageProducts(screenId: string): StockRow[] {
  const seed = hashString(screenId)
  const stocks = [42, 7, 0, 18, 3, 26, 9, 31]
  return catalogProducts(screenId).map((product, i) => ({
    product,
    stock: stocks[(seed + i) % stocks.length]!,
  }))
}

function stockStatus(stock: number): string {
  if (stock === 0) return 'Out of stock'
  if (stock <= 7) return 'Low stock'
  return 'In stock'
}

interface OrderRow {
  id: string
  customer: string
  items: number
  total: number
  status: string
}

const ORDER_CUSTOMERS = [
  'Maya Chen',
  'Luis Ortega',
  'Priya Nair',
  'Tom Becker',
  'Ana Silva',
  'Jonas Weber',
]
const ORDER_STATUSES = ['Preparing', 'On its way', 'Delivered', 'Processing']

function manageOrders(screenId: string): OrderRow[] {
  const seed = hashString(screenId)
  return Array.from({ length: 6 }, (_, i) => ({
    id: `#ORD-${2300 + ((seed + i * 37) % 180)}`,
    customer: ORDER_CUSTOMERS[(seed + i) % ORDER_CUSTOMERS.length]!,
    items: 1 + ((seed >> (i + 1)) % 4),
    total: 24 + ((seed + i * 53) % 160),
    status: ORDER_STATUSES[(seed + i) % ORDER_STATUSES.length]!,
  }))
}

interface CheckoutLine {
  product: Product
  qty: number
}

function checkoutLines(screenId: string): CheckoutLine[] {
  const seed = hashString(screenId)
  const qtys = [2, 1, 1]
  return qtys.map((qty, i) => ({
    product: PRODUCTS[(seed + 5 + i) % PRODUCTS.length]!,
    qty,
  }))
}

function money(value: number): string {
  return `$${value.toFixed(2)}`
}

/** Stylised inline-SVG product illustration (no remote/fake photos, §7). */
function productArt(glyph: string, seed: number): string {
  const tint = 6 + (seed % 3) * 5
  const shapes: Record<string, string> = {
    cup: '<path d="M38 32h34l-5 40H43z"/><path d="M72 40h7a9 9 0 0 1 0 18h-9"/><path d="M49 24c0-4 3-4 3-8M61 24c0-4 3-4 3-8"/><path d="M40 80h30"/>',
    tote: '<path d="M34 36h52l-4 42H38z"/><path d="M48 36v-3a12 12 0 0 1 24 0v3"/><path d="M41 54h38"/>',
    lamp: '<path d="M60 12 38 42h44z"/><path d="M60 42v26M43 78h34"/>',
    audio:
      '<path d="M28 64v-9a32 32 0 0 1 64 0v9"/><rect x="21" y="58" width="14" height="23" rx="5"/><rect x="85" y="58" width="14" height="23" rx="5"/>',
    plant:
      '<path d="M44 50h32l-4 28H48z"/><path d="M60 50V24M60 32c-8 0-12-5-12-12 8 0 12 5 12 12ZM60 27c8 0 12-5 12-12-8 0-12 5-12 12Z"/>',
    bottle:
      '<path d="M52 12h16v11l7 12v37a6 6 0 0 1-6 6H51a6 6 0 0 1-6-6V35l7-12z"/><path d="M45 54h30"/>',
    chair: '<path d="M38 12v34h42"/><path d="M38 46v26M80 46v26M38 60h42"/>',
    book: '<path d="M32 16h48v58H32z"/><path d="M41 30h30M41 42h30M41 54h19"/>',
    glasses:
      '<circle cx="45" cy="52" r="12"/><circle cx="75" cy="52" r="12"/><path d="M57 52h6M33 48 21 37M87 48l12-11"/>',
    shoe: '<path d="M18 60c13-2 21-8 27-18l4 8c8 2 16 4 25 6 6 1.4 10 3.2 10 7.2V68H18z"/><path d="M18 68h66"/>',
    clock: '<circle cx="60" cy="46" r="27"/><path d="M60 32v14l10 6"/>',
  }
  const glyphShapes = shapes[glyph] ?? '<path d="M28 36h64v44H28z"/><path d="M28 52h64M60 36v44"/>'
  return `<svg viewBox="0 0 120 92" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="display:block;background:color-mix(in srgb, var(--primary) ${tint}%, var(--surface))"><circle cx="18" cy="14" r="22" fill="var(--primary)" opacity="0.10"/><circle cx="108" cy="82" r="26" fill="var(--primary)" opacity="0.08"/><g fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.72">${glyphShapes}</g></svg>`
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function weekdayOf(year: number, monthIndex: number, day: number): number {
  return new Date(Date.UTC(year, monthIndex, day)).getUTCDay()
}

interface BookingService {
  name: string
  duration: string
  price: number
}

const BOOKING_SERVICES: readonly BookingService[] = [
  { name: 'Initial consultation', duration: '30 min', price: 25 },
  { name: 'Follow-up session', duration: '45 min', price: 40 },
  { name: 'Fitting appointment', duration: '30 min', price: 20 },
  { name: 'Group class', duration: '60 min', price: 35 },
  { name: 'Home visit', duration: '60 min', price: 65 },
  { name: 'Express service', duration: '20 min', price: 15 },
]

function bookingServiceOptions(screenId: string): BookingService[] {
  const seed = hashString(screenId)
  return Array.from(
    { length: 4 },
    (_, i) => BOOKING_SERVICES[(seed + i) % BOOKING_SERVICES.length]!,
  )
}

interface BookingCalendar {
  monthIndex: number
  label: string
  offset: number
  daysInMonth: number
  today: number
  selected: number
  weeks: number
  selectedLabel: string
}

function bookingCalendar(screenId: string): BookingCalendar {
  const seed = hashString(screenId)
  const monthIndex = (seed >> 2) % 12
  const daysInMonth = new Date(Date.UTC(2026, monthIndex + 1, 0)).getUTCDate()
  const offset = (seed >> 5) % 7
  const today = Math.min(daysInMonth, 1 + (seed % 18))
  const selected = Math.min(daysInMonth, today + 2)
  return {
    monthIndex,
    label: `${MONTHS[monthIndex]} 2026`,
    offset,
    daysInMonth,
    today,
    selected,
    weeks: Math.ceil((offset + daysInMonth) / 7),
    selectedLabel: `${WEEKDAYS[weekdayOf(2026, monthIndex, selected)]}, ${selected} ${MONTHS[monthIndex]}`,
  }
}

const TIME_SLOTS = ['09:00', '10:30', '12:00', '13:30', '15:00', '16:30', '18:00', '19:30']

function slotStates(screenId: string): { time: string; disabled: boolean; selected: boolean }[] {
  const seed = hashString(screenId)
  const disabledA = seed % TIME_SLOTS.length
  const disabledB = (seed + 3) % TIME_SLOTS.length
  const firstEnabled = TIME_SLOTS.findIndex((_, i) => i !== disabledA && i !== disabledB)
  return TIME_SLOTS.map((time, i) => ({
    time,
    disabled: i === disabledA || i === disabledB,
    selected: i === firstEnabled,
  }))
}

interface ExistingBooking {
  service: string
  duration: string
  provider: string
  time: string
  status: string
  day: number
  monthShort: string
  weekday: string
}

const PROVIDERS = ['Alex Morgan', 'Jordan Lee', 'Taylor Reed', 'Sam Carter', 'Jamie Fox']

function existingBookings(screenId: string): ExistingBooking[] {
  const seed = hashString(screenId)
  const monthIndex = (seed >> 2) % 12
  const statuses = ['Upcoming', 'Upcoming', 'Completed', 'Cancelled', 'Upcoming']
  const times = ['10:00', '13:30', '16:00', '11:30', '15:00']
  return Array.from({ length: 5 }, (_, i) => {
    const service = BOOKING_SERVICES[(seed + i) % BOOKING_SERVICES.length]!
    const day = 2 + ((seed + i * 7) % 26)
    return {
      service: service.name,
      duration: service.duration,
      provider: PROVIDERS[(seed + i) % PROVIDERS.length]!,
      time: times[i]!,
      status: statuses[i]!,
      day,
      monthShort: MONTHS_SHORT[monthIndex]!,
      weekday: WEEKDAYS[weekdayOf(2026, monthIndex, day)]!,
    }
  })
}

/* ------------------------------------------------------------------ */
/* Shared chrome helpers                                               */
/* ------------------------------------------------------------------ */

function brandNameOf(input: ScreenDocumentInput): string {
  const brand = input.brandName?.trim()
  return brand ? brand : input.screen.name
}

function navTitles(input: ScreenDocumentInput): string[] {
  const source =
    input.navigationTitles && input.navigationTitles.length > 0
      ? input.navigationTitles
      : input.featureTitles
  const seen = new Set<string>()
  const titles: string[] = []
  for (const raw of source) {
    const title = raw.trim()
    if (!title || seen.has(title)) continue
    seen.add(title)
    titles.push(title)
  }
  return titles.length > 0 ? titles.slice(0, 7) : [input.screen.name]
}

interface ScreenNavigationLink {
  label: string
  targetScreenId?: string
  active: boolean
}

/**
 * Canonical screen navigation (R38.43): feature titles are not destinations.
 * New generation supplies real screen IDs; legacy inputs fall back to a
 * non-navigating label list that is neutralised in HTML.
 */
function navigationLinks(input: ScreenDocumentInput): ScreenNavigationLink[] {
  const links: ScreenNavigationLink[] = []
  const seen = new Set<string>()
  for (const item of input.navigation ?? []) {
    const label = item.label.trim()
    const targetScreenId = item.targetScreenId.trim()
    if (!label || !targetScreenId || seen.has(targetScreenId)) continue
    seen.add(targetScreenId)
    links.push({ label, targetScreenId, active: targetScreenId === input.screen.id })
    if (links.length === 7) break
  }
  if (links.length > 0) return links
  return navTitles(input).map((label) => ({
    label,
    active: label === input.screen.name,
  }))
}

function navigationTarget(input: ScreenDocumentInput, pattern: RegExp): string | undefined {
  return (input.navigation ?? []).find((item) => pattern.test(item.label))?.targetScreenId
}

function navigationAttributes(link: ScreenNavigationLink): string {
  const target = link.targetScreenId
    ? ` href="#" data-prototype-target="${escapeHtml(link.targetScreenId)}"`
    : ' data-prototype-disabled="true"'
  return `${target}${link.active ? ' aria-current="page"' : ''}`
}

function sectionsOf(input: ScreenDocumentInput): ScreenSection[] {
  if (input.sections && input.sections.length > 0) {
    return input.sections.filter((section) => section.title.trim().length > 0)
  }
  return input.featureTitles
    .filter((title) => title.trim() && title !== input.screen.name)
    .map((title) => ({ title }))
}

function brandTile(name: string, size: number, radius = '30%'): string {
  const letter = name.trim().charAt(0).toUpperCase() || 'A'
  return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;flex:none;border-radius:${radius};background:var(--primary);color:var(--primary-ink);font-weight:800;font-size:${Math.round(size * 0.52)}px">${escapeHtml(letter)}</span>`
}

/** Storefront header for commerce/booking compositions (§3): real nav
 * from the project's canonical screens, search and cart where the
 * journey needs them — never a sidebar repeating the current feature. */
function storefrontHeader(
  input: ScreenDocumentInput,
  options?: { search?: boolean; cartCount?: number },
): string {
  const brand = brandNameOf(input)
  const items = navigationLinks(input)
    .filter((item) => item.label !== brand)
    .slice(0, 4)
  const fallbackItems: ScreenNavigationLink[] = ['Home', 'Shop', 'Booking', 'Orders'].map(
    (label) => ({ label, active: false }),
  )
  const links = (items.length > 0 ? items : fallbackItems)
    .map((item) => {
      return `<a${navigationAttributes(item)} style="padding:7px 11px;border-radius:var(--radius);text-decoration:none;font-weight:${item.active ? '700' : '500'};color:${item.active ? 'var(--primary)' : 'var(--ink)'};background:${item.active ? 'var(--primary-soft)' : 'transparent'}">${escapeHtml(truncate(item.label, 26))}</a>`
    })
    .join('')
  const search = options?.search
    ? `<div style="position:relative;flex:1;max-width:360px;min-width:160px"><span style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--muted)">${icon('search', 16)}</span><input type="search" placeholder="Search products…" style="padding-left:36px" aria-label="Search"></div>`
    : ''
  const cart =
    options?.cartCount && options.cartCount > 0
      ? `<button type="button" aria-label="Cart, ${options.cartCount} items" style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:var(--radius);border:1px solid var(--line);background:var(--surface);color:var(--ink)">${icon('cart', 19)}<span style="position:absolute;top:-7px;right:-7px;background:var(--primary);color:var(--primary-ink);border-radius:999px;font-size:.66em;font-weight:700;padding:1px 6px">${options.cartCount}</span></button>`
      : ''
  return `<header class="stack" style="display:flex;align-items:center;gap:16px;padding:14px 28px;border-bottom:1px solid var(--line);background:var(--surface);flex-wrap:wrap">
<div style="display:flex;align-items:center;gap:10px;flex:none">${brandTile(brand, 34)}<strong style="font-size:1.02em">${escapeHtml(truncate(brand, 28))}</strong></div>
<nav style="display:flex;gap:4px;align-items:center;flex-wrap:wrap">${links}</nav>
<div style="flex:1"></div>
${search}
<div style="display:flex;align-items:center;gap:8px;flex:none">${cart}<button type="button" aria-label="Account" style="display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:var(--radius);border:1px solid var(--line);background:var(--surface);color:var(--ink)">${icon('user', 19)}</button></div>
</header>`
}

/** App shell for workspace compositions: navigation is the project's
 * canonical screen list (not the current feature repeated, §2). */
function appShell(input: ScreenDocumentInput, mainHtml: string): string {
  const brand = brandNameOf(input)
  const items = navigationLinks(input)
    .map((item) => {
      return `<a${navigationAttributes(item)} style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:var(--radius);text-decoration:none;color:${item.active ? 'var(--primary)' : 'var(--ink)'};background:${item.active ? 'var(--primary-soft)' : 'transparent'};font-weight:${item.active ? '700' : '500'}"><span style="color:${item.active ? 'var(--primary)' : 'var(--muted)'}">${icon(navIconFor(item.label), 17)}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(truncate(item.label, 26))}</span></a>`
    })
    .join('')
  return `<div class="stack" style="display:flex;min-height:100vh"><aside style="width:240px;flex:none;border-right:1px solid var(--line);padding:18px 14px;background:var(--surface);display:flex;flex-direction:column">
<div style="display:flex;align-items:center;gap:10px;margin:2px 10px 18px">${brandTile(brand, 32)}<strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(truncate(brand, 24))}</strong></div>
<nav style="display:flex;flex-direction:column;gap:2px">${items}</nav>
<div style="margin-top:auto;padding-top:16px;border-top:1px solid var(--line);display:flex;align-items:center;gap:10px">
<span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;flex:none;border-radius:999px;background:var(--primary-soft);color:var(--primary);font-weight:800">A</span>
<span><span style="display:block;font-weight:600;font-size:.9em">Account</span><span class="muted" style="display:block;font-size:.8em">Signed in</span></span>
</div></aside><div style="flex:1;min-width:0">${mainHtml}</div></div>`
}

function statusChipStyle(status: string): string {
  if (status === 'Upcoming' || status === 'In stock' || status === 'Active') {
    return 'background:var(--primary-soft);color:var(--primary);border:1px solid transparent;font-weight:600'
  }
  if (status === 'Low stock' || status === 'Pending' || status === 'Processing') {
    return 'background:color-mix(in srgb, #d97706 14%, var(--surface));color:#92400e;border:1px solid transparent;font-weight:600'
  }
  return 'background:color-mix(in srgb, var(--ink) 7%, var(--surface));color:var(--muted);border:1px solid var(--line)'
}

function chip(status: string): string {
  return `<span class="chip" style="${statusChipStyle(status)}">${escapeHtml(status)}</span>`
}

function fieldHtml(id: string, label: string, placeholder: string, type = 'text'): string {
  return `<div class="field"><label for="${id}">${escapeHtml(truncate(label, 60))}</label><input id="${id}" type="${type}" autocomplete="off" placeholder="${escapeHtml(truncate(placeholder, 60))}"></div>`
}

/* ------------------------------------------------------------------ */
/* Body compositions                                                   */
/* ------------------------------------------------------------------ */

function catalogBody(input: ScreenDocumentInput): string {
  const { screen } = input
  const products = catalogProducts(screen.id)
  const seed = hashString(screen.id)
  const categories = ['All', ...new Set(products.map((p) => p.category))].slice(0, 6)
  const filterChips = categories
    .map((category, i) => {
      const active = i === 0
      return `<button type="button" class="btn sm ${active ? '' : 'secondary'}">${escapeHtml(category)}</button>`
    })
    .join('')
  const cards = products
    .map((product, i) => {
      const stars = ratingStars(product.rating)
      return `<article class="card" style="padding:0;overflow:hidden">
<div style="height:150px">${productArt(product.glyph, seed + i * 7)}</div>
<div style="padding:14px 16px 16px">
<p class="muted" style="font-size:.78em;font-weight:700;letter-spacing:.04em;text-transform:uppercase">${escapeHtml(product.category)}</p>
<h3 style="font-size:1em;margin-top:4px">${escapeHtml(product.name)}</h3>
<div style="display:flex;align-items:center;gap:3px;margin-top:8px">${stars}<strong style="font-size:.88em;margin-left:5px">${product.rating.toFixed(1)}</strong><span class="muted" style="font-size:.82em">(${product.reviews})</span></div>
<div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px"><strong style="font-size:1.1em">$${product.price}</strong><button type="button" class="btn sm">${icon('plus', 14)}Add</button></div>
</div></article>`
    })
    .join('')
  return `${storefrontHeader(input, { search: true, cartCount: 2 })}
<main style="padding:28px">
<p class="chip" style="margin-bottom:12px">${escapeHtml(truncate(brandNameOf(input), 32))}</p>
<h1 style="font-size:2em;line-height:1.2">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin-top:8px;max-width:640px">${escapeHtml(screen.description ?? 'Browse the range and pick what you need.')}</p>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:20px">${filterChips}</div>
<section class="grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:18px">${cards}</section>
<div style="display:flex;gap:8px;justify-content:center;align-items:center;margin-top:22px"><button type="button" class="btn sm secondary" style="opacity:.55">Previous</button><button type="button" class="btn sm">1</button><button type="button" class="btn sm secondary">2</button><button type="button" class="btn sm secondary">3</button><button type="button" class="btn sm secondary">Next</button></div>
</main>`
}

function bookingBody(input: ScreenDocumentInput): string {
  const { screen } = input
  const seed = hashString(screen.id)
  const services = bookingServiceOptions(screen.id)
  const calendar = bookingCalendar(screen.id)
  const slots = slotStates(screen.id)
  const selectedService = services[0]!
  const selectedSlot = slots.find((slot) => slot.selected) ?? slots[0]!

  const serviceRows = services
    .map((service, i) => {
      const selected = i === 0
      return `<div style="display:flex;align-items:center;gap:12px;padding:12px 2px;border-bottom:1px solid var(--line)">
<span style="width:19px;height:19px;flex:none;border-radius:999px;border:2px solid ${selected ? 'var(--primary)' : 'var(--line)'};display:inline-flex;align-items:center;justify-content:center">${selected ? '<span style="width:9px;height:9px;border-radius:999px;background:var(--primary)"></span>' : ''}</span>
<span style="flex:1;min-width:0"><span style="display:block;font-weight:600">${escapeHtml(service.name)}</span><span class="muted" style="font-size:.85em">${escapeHtml(service.duration)} with ${escapeHtml(PROVIDERS[(seed + i) % PROVIDERS.length]!)}</span></span>
<strong>$${service.price}</strong></div>`
    })
    .join('')

  const weekdayRow = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
    .map((day) => `<span class="wd">${day}</span>`)
    .join('')
  const blanks = Array.from({ length: calendar.offset }, () => '<span></span>').join('')
  const dayCells = Array.from({ length: calendar.daysInMonth }, (_, i) => {
    const day = i + 1
    const cls =
      day === calendar.selected
        ? 'day selected'
        : day === calendar.today
          ? 'day today'
          : day < calendar.today
            ? 'day past'
            : 'day'
    const disabled = day < calendar.today ? ' disabled' : ''
    return `<button type="button" class="${cls}"${disabled} aria-label="${day} ${MONTHS[calendar.monthIndex]}">${day}</button>`
  }).join('')

  const slotButtons = slots
    .map(
      (slot) =>
        `<button type="button" class="slot${slot.selected ? ' selected' : ''}"${slot.disabled ? ' disabled' : ''}>${slot.time}</button>`,
    )
    .join('')

  return `${storefrontHeader(input)}
<main style="padding:28px">
<h1 style="font-size:1.7em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin-top:6px;max-width:640px">${escapeHtml(screen.description ?? 'Pick a service, a day, and a time that works for you.')}</p>
<div class="stack" style="display:flex;gap:20px;margin-top:22px;align-items:flex-start">
<section style="flex:1;min-width:0">
<div class="card"><h2 style="font-size:1.05em;margin-bottom:6px">Choose a service</h2>${serviceRows}</div>
<div class="card" style="margin-top:16px"><h2 style="font-size:1.05em;margin-bottom:12px">${calendar.label}</h2><div class="daygrid" style="margin-bottom:6px">${weekdayRow}</div><div class="daygrid">${blanks}${dayCells}</div></div>
<div class="card" style="margin-top:16px"><h2 style="font-size:1.05em">Available times</h2><p class="muted" style="font-size:.88em;margin-top:4px">${escapeHtml(calendar.selectedLabel)}</p><div class="grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px">${slotButtons}</div></div>
</section>
<aside class="card" style="width:320px;flex:none">
<h2 style="font-size:1.05em;margin-bottom:14px">Booking summary</h2>
${[
  ['Service', truncate(selectedService.name, 30)],
  ['Date', calendar.selectedLabel],
  ['Time', selectedSlot.time],
  ['Duration', selectedService.duration],
]
  .map(
    ([label, value]) =>
      `<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--line)"><span class="muted">${escapeHtml(label!)}</span><strong style="text-align:right">${escapeHtml(value!)}</strong></div>`,
  )
  .join('')}
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px"><span style="font-weight:600">Total</span><strong style="font-size:1.3em">$${selectedService.price}</strong></div>
<div style="margin-top:16px">${fieldHtml('bk-name', 'Full name', 'Your name')}${fieldHtml('bk-contact', 'Phone or email', 'How should we reach you?')}</div>
<button type="button" class="btn" style="width:100%;justify-content:center;margin-top:4px">${icon('calendar', 17)}Confirm booking</button>
<p class="muted" style="text-align:center;margin-top:10px;font-size:.82em">Free rescheduling up to 24 hours before your appointment.</p>
</aside>
</div>
</main>`
}

function bookingsBody(input: ScreenDocumentInput): string {
  const { screen } = input
  const entries = existingBookings(screen.id)
  const filters = ['All', 'Upcoming', 'Completed', 'Cancelled']
    .map(
      (label, i) =>
        `<button type="button" class="btn sm ${i === 0 ? '' : 'secondary'}">${label}</button>`,
    )
    .join('')
  const rows = entries
    .map((entry) => {
      const actions =
        entry.status === 'Upcoming'
          ? `<div style="display:flex;gap:8px;margin-top:10px;justify-content:flex-end"><button type="button" class="btn sm secondary">Reschedule</button><button type="button" class="btn sm ghost">Cancel</button></div>`
          : ''
      return `<article class="card" style="display:flex;gap:18px;align-items:center;padding:18px 20px">
<div style="width:64px;flex:none;text-align:center;border-right:1px solid var(--line);padding-right:18px"><div style="font-size:1.5em;font-weight:800;line-height:1.1">${entry.day}</div><div class="muted" style="font-size:.78em;font-weight:700;text-transform:uppercase;letter-spacing:.05em">${entry.monthShort}</div></div>
<div style="flex:1;min-width:0"><div style="font-weight:700">${escapeHtml(entry.service)}</div>
<div class="muted" style="display:flex;align-items:center;gap:6px;font-size:.9em;margin-top:3px">${icon('clock', 14)}<span>${entry.weekday} · ${entry.time} · ${escapeHtml(entry.duration)}</span></div>
<div class="muted" style="font-size:.9em;margin-top:2px">with ${escapeHtml(entry.provider)}</div></div>
<div style="flex:none;text-align:right">${chip(entry.status)}${actions}</div></article>`
    })
    .join('')
  return `${storefrontHeader(input)}
<main style="padding:28px">
<h1 style="font-size:1.7em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin-top:6px;max-width:640px">${escapeHtml(screen.description ?? 'Your appointments, upcoming and past.')}</p>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:18px">${filters}</div>
<div style="display:flex;flex-direction:column;gap:12px;margin-top:16px">${rows}</div>
</main>`
}

type ManageKind = 'product' | 'orders' | 'generic'

function manageKind(input: ScreenDocumentInput): ManageKind {
  const hay = [input.screen.name, input.screen.description ?? '', ...input.featureTitles]
    .join(' ')
    .toLowerCase()
  if (/\b(products?|inventory|catalog|stock|items?)\b/.test(hay)) return 'product'
  if (/\borders?\b/.test(hay)) return 'orders'
  return 'generic'
}

function manageBody(input: ScreenDocumentInput): string {
  const { screen } = input
  const kind = manageKind(input)
  let head = ''
  let rows = ''
  let placeholder = 'Search…'
  let addLabel = 'Add item'
  let shownLabel = ''
  let chips: string[] = []

  if (kind === 'product') {
    const items = manageProducts(screen.id)
    placeholder = 'Search products…'
    addLabel = 'Add product'
    shownLabel = `Showing ${items.length} products`
    chips = ['All statuses', 'In stock', 'Low stock']
    head =
      '<tr><th style="width:64px"></th><th>Product</th><th>Price</th><th>Stock</th><th>Status</th><th style="text-align:right;width:130px">Actions</th></tr>'
    rows = items
      .map((row, i) => {
        const status = stockStatus(row.stock)
        return `<tr>
<td><div style="width:48px;height:38px;border-radius:8px;overflow:hidden;border:1px solid var(--line)">${productArt(row.product.glyph, hashString(screen.id) + i * 7)}</div></td>
<td><div style="font-weight:600">${escapeHtml(row.product.name)}</div><div class="muted" style="font-size:.85em">${escapeHtml(row.product.category)}</div></td>
<td>${money(row.product.price)}</td>
<td>${row.stock}</td>
<td>${chip(status)}</td>
<td style="text-align:right;white-space:nowrap"><button type="button" class="btn sm secondary">Edit</button> <button type="button" class="btn sm ghost" style="padding:7px 8px" aria-label="More actions">${icon('dots', 17)}</button></td></tr>`
      })
      .join('')
  } else if (kind === 'orders') {
    const items = manageOrders(screen.id)
    placeholder = 'Search orders…'
    addLabel = 'New order'
    shownLabel = `Showing ${items.length} orders`
    chips = ['All statuses', 'Preparing', 'On its way', 'Delivered']
    head =
      '<tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th style="text-align:right;width:130px">Actions</th></tr>'
    rows = items
      .map(
        (row) => `<tr>
<td><strong>${escapeHtml(row.id)}</strong></td>
<td>${escapeHtml(row.customer)}</td>
<td>${row.items}</td>
<td>${money(row.total)}</td>
<td>${chip(row.status)}</td>
<td style="text-align:right;white-space:nowrap"><button type="button" class="btn sm secondary">View</button> <button type="button" class="btn sm ghost" style="padding:7px 8px" aria-label="More actions">${icon('dots', 17)}</button></td></tr>`,
      )
      .join('')
  } else {
    const sections = sectionsOf(input)
    const entries = (
      sections.length > 0
        ? sections.map((s) => ({ title: s.title, detail: s.description ?? '' }))
        : input.criteriaTitles.map((c) => ({ title: c, detail: '' }))
    ).slice(0, 8)
    const list = entries.length > 0 ? entries : [{ title: screen.name, detail: '' }]
    const statuses = ['Active', 'Pending', 'Active', 'Completed']
    shownLabel = `Showing ${list.length} items`
    chips = sections.map((s) => s.title).slice(0, 3)
    head =
      '<tr><th>Item</th><th>Detail</th><th>Status</th><th style="text-align:right;width:130px">Actions</th></tr>'
    rows = list
      .map(
        (row, i) => `<tr>
<td><div style="font-weight:600">${escapeHtml(truncate(row.title, 52))}</div></td>
<td class="muted">${escapeHtml(truncate(row.detail || '—', 64))}</td>
<td>${chip(statuses[i % statuses.length]!)}</td>
<td style="text-align:right;white-space:nowrap"><button type="button" class="btn sm secondary">Edit</button> <button type="button" class="btn sm ghost" style="padding:7px 8px" aria-label="More actions">${icon('dots', 17)}</button></td></tr>`,
      )
      .join('')
  }

  const chipRow = chips
    .map(
      (label, i) =>
        `<span class="chip" style="${i === 0 ? 'background:var(--primary);color:var(--primary-ink);border:1px solid var(--primary);font-weight:600' : ''}">${escapeHtml(truncate(label, 28))}</span>`,
    )
    .join('')

  const main = `<main style="padding:28px">
<header style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
<div><h1 style="font-size:1.5em">${escapeHtml(screen.name)}</h1><p class="muted" style="margin-top:4px">${escapeHtml(screen.description ?? 'Everything in one place.')}</p></div>
<button type="button" class="btn">${icon('plus', 16)}${escapeHtml(addLabel)}</button></header>
<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:20px">
<div style="position:relative;flex:1;max-width:420px;min-width:180px"><span style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--muted)">${icon('search', 16)}</span><input type="search" placeholder="${escapeHtml(placeholder)}" style="padding-left:36px" aria-label="Search"></div>
<div style="display:flex;gap:8px;flex-wrap:wrap">${chipRow}</div></div>
<section class="card" style="margin-top:14px;padding:6px 8px 10px"><table><thead>${head}</thead><tbody>${rows}</tbody></table>
<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px 2px"><span class="muted" style="font-size:.88em">${escapeHtml(shownLabel)}</span><span style="display:flex;gap:6px"><button type="button" class="btn sm">1</button><button type="button" class="btn sm secondary">2</button><button type="button" class="btn sm secondary">3</button></span></div></section>
</main>`
  return appShell(input, main)
}

function checkoutBody(input: ScreenDocumentInput): string {
  const { screen } = input
  const lines = checkoutLines(screen.id)
  const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.qty, 0)
  const fee = subtotal >= 50 ? 0 : 4.9
  const total = subtotal + fee
  const lineRows = lines
    .map(
      (line) =>
        `<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--line)"><span><span style="display:block;font-weight:600;font-size:.92em">${escapeHtml(line.product.name)}</span><span class="muted" style="font-size:.82em">Qty ${line.qty}</span></span><strong>${money(line.product.price * line.qty)}</strong></div>`,
    )
    .join('')
  const main = `<main style="padding:28px">
<h1 style="font-size:1.7em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin-top:6px;max-width:640px">${escapeHtml(screen.description ?? 'Review your details and place your order.')}</p>
<div class="stack" style="display:flex;gap:20px;margin-top:22px;align-items:flex-start">
<div style="flex:1;min-width:0">
<section class="card"><h2 style="font-size:1.05em;margin-bottom:16px">Contact details</h2>
${fieldHtml('co-name', 'Full name', 'Your name')}
<div class="grid" style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${fieldHtml('co-email', 'Email', 'you@example.com', 'email')}${fieldHtml('co-phone', 'Phone', 'Your phone number')}</div></section>
<section class="card" style="margin-top:16px"><h2 style="font-size:1.05em;margin-bottom:16px">Delivery</h2>
${fieldHtml('co-street', 'Street address', 'Street and house number')}
<div class="grid" style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${fieldHtml('co-city', 'City', 'City')}${fieldHtml('co-postal', 'Postal code', 'Postal code')}</div>
<div class="field" style="margin-bottom:0"><label for="co-note">Delivery notes</label><textarea id="co-note" rows="2" placeholder="Anything the courier should know"></textarea></div></section>
<section class="card" style="margin-top:16px"><h2 style="font-size:1.05em;margin-bottom:16px">Payment</h2>
${fieldHtml('co-card', 'Card number', '1234 5678 9012 3456')}
<div class="grid" style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${fieldHtml('co-exp', 'Expiry', 'MM / YY')}${fieldHtml('co-cvc', 'CVC', '123')}</div>
<p class="muted" style="display:flex;align-items:center;gap:7px;font-size:.85em">${icon('shield', 15)}This is a demonstration checkout — no real payment is processed.</p></section>
</div>
<aside class="card" style="width:340px;flex:none"><h2 style="font-size:1.05em;margin-bottom:8px">Order summary</h2>${lineRows}
<div style="display:flex;justify-content:space-between;padding:9px 0"><span class="muted">Subtotal</span><span>${money(subtotal)}</span></div>
<div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--line)"><span class="muted">Delivery</span><span>${fee === 0 ? 'Free' : money(fee)}</span></div>
<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px"><span style="font-weight:700">Total</span><strong style="font-size:1.3em">${money(total)}</strong></div>
<button type="button" class="btn" style="width:100%;justify-content:center;margin-top:16px">Place order${icon('arrow', 16)}</button>
</aside>
</div>
</main>`
  return `${storefrontHeader(input)}\n${main}`
}

function orderStatusBody(input: ScreenDocumentInput): string {
  const { screen } = input
  const seed = hashString(screen.id)
  const steps = [
    { label: 'Order placed', icon: 'receipt' },
    { label: 'Preparing', icon: 'box' },
    { label: 'On its way', icon: 'truck' },
    { label: 'Delivered', icon: 'check' },
  ]
  const current = seed % 4
  const timelineParts: string[] = []
  steps.forEach((step, i) => {
    if (i > 0) {
      timelineParts.push(
        `<span style="flex:1;height:2px;margin-top:18px;background:${i - 1 < current ? 'var(--primary)' : 'var(--line)'}"></span>`,
      )
    }
    const done = i < current
    const active = i === current
    const circle = done
      ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:999px;background:var(--primary);color:var(--primary-ink)">${icon('check', 17)}</span>`
      : active
        ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:999px;border:2px solid var(--primary);color:var(--primary);background:var(--primary-soft)">${icon(step.icon, 17)}</span>`
        : `<span style="display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:999px;border:1px solid var(--line);color:var(--muted);background:var(--surface)">${icon(step.icon, 17)}</span>`
    timelineParts.push(
      `<div style="width:96px;flex:none;text-align:center"><div style="display:flex;justify-content:center">${circle}</div><div style="margin-top:8px;font-size:.85em;font-weight:${active || done ? '700' : '500'};color:${active || done ? 'var(--ink)' : 'var(--muted)'}">${step.label}</div></div>`,
    )
  })
  const timeline = timelineParts.join('')
  const monthIndex = (seed >> 3) % 12
  const placedDay = 1 + (seed % 24)
  const deliveryDay = Math.min(28, placedDay + 3)
  const items = checkoutLines(screen.id)
    .map(
      (line, i) =>
        `<div style="display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid var(--line)"><span style="width:48px;height:38px;flex:none;border-radius:8px;overflow:hidden;border:1px solid var(--line);display:block">${productArt(line.product.glyph, seed + i * 5)}</span><span style="flex:1;min-width:0"><span style="display:block;font-weight:600;font-size:.92em">${escapeHtml(line.product.name)}</span><span class="muted" style="font-size:.82em">Qty ${line.qty}</span></span><strong>${money(line.product.price * line.qty)}</strong></div>`,
    )
    .join('')
  const main = `<main style="padding:28px;max-width:880px">
<h1 style="font-size:1.7em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin-top:6px">${escapeHtml(screen.description ?? 'Follow your order from placement to delivery.')}</p>
<section class="card" style="margin-top:22px"><div style="display:flex">${timeline}</div></section>
<section class="card" style="margin-top:16px">
<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><strong style="font-size:1.08em">Order #CM-${2400 + (seed % 200)}</strong>${chip(steps[current]!.label)}</div>
<p class="muted" style="margin-top:4px;font-size:.9em">Placed ${placedDay} ${MONTHS[monthIndex]} 2026</p>
<div style="margin-top:10px">${items}</div>
<div class="grid" style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:16px">
<div><p class="muted" style="font-size:.8em;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin-bottom:5px">Delivery address</p><p style="font-size:.95em">24 Market Street<br>Springfield</p></div>
<div><p class="muted" style="font-size:.8em;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin-bottom:5px">Estimated delivery</p><p style="font-size:.95em">${deliveryDay} ${MONTHS[monthIndex]} · 9:00–13:00</p></div>
<div><p class="muted" style="font-size:.8em;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin-bottom:5px">Payment</p><p style="font-size:.95em">Card ending in 4242</p></div>
<div><p class="muted" style="font-size:.8em;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin-bottom:5px">Contact</p><p class="muted" style="font-size:.95em">you@example.com</p></div>
</div></section>
<div style="display:flex;gap:10px;margin-top:16px"><button type="button" class="btn secondary">View invoice</button><button type="button" class="btn ghost">Get help</button></div>
</main>`
  return `${storefrontHeader(input)}\n${main}`
}

function dashboardBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles } = input
  const sections = sectionsOf(input)
  const actions = (
    sections.length > 0
      ? sections.map((s) => s.title)
      : navTitles(input).filter((title) => title !== screen.name)
  ).slice(0, 3)
  const quickActions = actions
    .map(
      (title) =>
        `<button type="button" class="card" style="display:flex;align-items:center;gap:12px;text-align:left;padding:16px;color:var(--ink);width:100%"><span style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;flex:none;border-radius:var(--radius);background:var(--primary-soft);color:var(--primary)">${icon(navIconFor(title), 18)}</span><span style="flex:1;min-width:0;font-weight:600">${escapeHtml(truncate(title, 40))}</span><span class="muted">${icon('chevR', 16)}</span></button>`,
    )
    .join('')
  const recentSource =
    criteriaTitles.length > 0 ? criteriaTitles : actions.length > 0 ? actions : [screen.name]
  const statuses = ['Open', 'In progress', 'Done']
  const recent = recentSource
    .slice(0, 4)
    .map(
      (label, i) =>
        `<div style="display:flex;justify-content:space-between;align-items:center;gap:14px;padding:11px 0;border-bottom:1px solid var(--line)"><span>${escapeHtml(truncate(label, 64))}</span>${chip(statuses[i % statuses.length]!)}</div>`,
    )
    .join('')
  const main = `<main style="padding:28px">
<header style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
<div><h1 style="font-size:1.5em">${escapeHtml(screen.name)}</h1><p class="muted" style="margin-top:4px">${escapeHtml(screen.description ?? 'Your workspace at a glance.')}</p></div>
<div style="display:flex;gap:10px;align-items:center"><div style="position:relative;width:220px"><span style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--muted)">${icon('search', 16)}</span><input type="search" placeholder="Search" style="padding-left:36px" aria-label="Search"></div><button type="button" class="btn">${icon('plus', 16)}New</button></div></header>
${quickActions ? `<h2 style="font-size:1.05em;margin-top:26px">Quick actions</h2><section class="grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:12px">${quickActions}</section>` : ''}
<section class="card" style="margin-top:16px"><h2 style="font-size:1.05em;margin-bottom:6px">Recent activity</h2>${recent}</section>
</main>`
  return appShell(input, main)
}

function authBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles } = input
  const brand = brandNameOf(input)
  const isRegister = /register|sign[\s-]?up|create account/i.test(screen.name)
  const heading = isRegister ? 'Create your account' : screen.name
  const cta = isRegister ? 'Create account' : 'Sign in'
  const bullets = (
    sectionsOf(input).length > 0 ? sectionsOf(input).map((s) => s.title) : criteriaTitles
  ).slice(0, 3)
  const bulletHtml =
    bullets.length > 0
      ? `<ul style="list-style:none;margin-top:22px;display:flex;flex-direction:column;gap:10px">${bullets
          .map(
            (text) =>
              `<li style="display:flex;gap:10px;align-items:flex-start"><span style="color:#fff;flex:none;margin-top:1px">${icon('check', 16)}</span><span>${escapeHtml(truncate(text, 72))}</span></li>`,
          )
          .join('')}</ul>`
      : ''
  const nameField = isRegister
    ? `<div style="margin-bottom:16px"><label for="auth-name">Full name</label><input id="auth-name" type="text" autocomplete="off" placeholder="Your name"></div>`
    : ''
  const forgotTarget = navigationTarget(input, /forgot|reset.*password/i)
  const switchTarget = navigationTarget(
    input,
    isRegister ? /sign[\s-]?in|log[\s-]?in/i : /register|sign[\s-]?up|create account/i,
  )
  const forgot = isRegister
    ? ''
    : `<div style="text-align:right;margin-bottom:18px"><a${navigationAttributes({ label: 'Forgot password?', targetScreenId: forgotTarget, active: false })} style="color:var(--primary);text-decoration:none;font-size:.85em">Forgot password?</a></div>`
  return `<main class="stack" style="min-height:100vh;display:flex">
<section style="flex:1;display:flex;flex-direction:column;padding:40px;background:linear-gradient(135deg, var(--primary), color-mix(in srgb, var(--primary) 52%, var(--ink)));color:#fff">
<div style="display:flex;align-items:center;gap:10px"><span style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:30%;background:rgba(255,255,255,.18);font-weight:800;font-size:18px">${escapeHtml((brand.trim().charAt(0) || 'A').toUpperCase())}</span><strong style="font-size:1.05em">${escapeHtml(truncate(brand, 28))}</strong></div>
<div style="margin-top:auto;max-width:440px;padding-top:56px">
<h2 style="font-size:1.8em;line-height:1.25">${escapeHtml(screen.description ?? (isRegister ? `Join ${brand} today` : `Welcome back to ${brand}`))}</h2>
${bulletHtml}
</div></section>
<section style="width:480px;flex:none;display:flex;align-items:center;justify-content:center;padding:32px;background:var(--bg)">
<form style="width:min(400px,100%)" data-prototype-form>
<h1 style="font-size:1.5em">${escapeHtml(heading)}</h1>
<p class="muted" style="margin:8px 0 22px">${escapeHtml(isRegister ? 'Get started in a few steps.' : 'Sign in to continue.')}</p>
${nameField}
<div style="margin-bottom:16px"><label for="auth-email">Email</label><input id="auth-email" type="email" autocomplete="off" placeholder="you@example.com"></div>
<div style="margin-bottom:8px"><label for="auth-password">Password</label><input id="auth-password" type="password" autocomplete="off" placeholder="••••••••"></div>
${forgot}
<button type="button" class="btn" style="width:100%;justify-content:center">${cta}</button>
<p class="muted" style="text-align:center;margin-top:18px;font-size:.9em">${isRegister ? 'Already have an account?' : 'New here?'} <a${navigationAttributes({ label: isRegister ? 'Sign in' : 'Create account', targetScreenId: switchTarget, active: false })} style="color:var(--primary);text-decoration:none;font-weight:600">${isRegister ? 'Sign in' : 'Create account'}</a></p>
</form></section>
</main>`
}

function formLabels(input: ScreenDocumentInput): string[] {
  if (input.criteriaTitles.length > 0)
    return input.criteriaTitles.slice(0, 5).map((t) => truncate(t, 48))
  const sections = sectionsOf(input)
  if (sections.length > 0) return sections.slice(0, 5).map((s) => truncate(s.title, 48))
  return ['Name', 'Email', 'Notes']
}

function formBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles } = input
  const labels = formLabels(input)
  const fields = labels
    .map((label, i) => {
      const id = `field-${i}`
      const control =
        i === labels.length - 1 && labels.length > 2
          ? `<textarea id="${id}" rows="3" placeholder="${escapeHtml(label)}"></textarea>`
          : `<input id="${id}" type="text" placeholder="${escapeHtml(label)}">`
      return `<div class="field"><label for="${id}">${escapeHtml(label)}</label>${control}</div>`
    })
    .join('')
  const submit = /edit/i.test(screen.name)
    ? 'Save changes'
    : /create|add|new/i.test(screen.name)
      ? 'Create'
      : 'Submit'
  const checklist =
    criteriaTitles.length > 0
      ? `<ul style="list-style:none;margin-top:14px">${criteriaTitles
          .slice(0, 5)
          .map(
            (criterion) =>
              `<li style="display:flex;gap:9px;padding:7px 0;border-bottom:1px solid var(--line);font-size:.9em"><span style="color:var(--primary);flex:none;margin-top:1px">${icon('check', 15)}</span><span>${escapeHtml(truncate(criterion, 80))}</span></li>`,
          )
          .join('')}</ul>`
      : ''
  const main = `<main style="padding:28px"><div style="max-width:960px">
<p class="muted" style="font-size:.85em;margin-bottom:8px">${escapeHtml(truncate(brandNameOf(input), 32))} · ${escapeHtml(truncate(screen.name, 40))}</p>
<h1 style="font-size:1.5em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin-top:6px">${escapeHtml(screen.description ?? 'Fill in the details below.')}</p>
<div class="stack" style="display:flex;gap:16px;align-items:flex-start;margin-top:22px">
<form class="card" style="flex:1;min-width:0" data-prototype-form>${fields}
<div style="display:flex;gap:10px;margin-top:8px"><button type="button" class="btn">${submit}</button><button type="button" class="btn secondary">Cancel</button></div>
</form>
<aside class="card" style="width:300px;flex:none"><h2 style="font-size:1.02em">About this form</h2><p class="muted" style="font-size:.9em;margin-top:8px">${escapeHtml(screen.description ?? 'Everything you enter here is saved to your workspace.')}</p>${checklist}</aside>
</div></div></main>`
  return appShell(input, main)
}

function listEntries(input: ScreenDocumentInput): { title: string; detail: string }[] {
  const sections = sectionsOf(input)
  if (sections.length > 0) {
    return sections.slice(0, 8).map((s) => ({ title: s.title, detail: s.description ?? '' }))
  }
  if (input.criteriaTitles.length > 0) {
    return input.criteriaTitles.slice(0, 8).map((title) => ({ title, detail: '' }))
  }
  return [{ title: input.screen.name, detail: '' }]
}

function listBody(input: ScreenDocumentInput): string {
  const { screen } = input
  const entries = listEntries(input)
  const statuses = ['Active', 'Pending', 'Completed']
  const chips = sectionsOf(input)
    .map((s) => s.title)
    .slice(0, 3)
  const chipRow = chips
    .map(
      (label, i) =>
        `<span class="chip" style="${i === 0 ? 'background:var(--primary);color:var(--primary-ink);border:1px solid var(--primary);font-weight:600' : ''}">${escapeHtml(truncate(label, 28))}</span>`,
    )
    .join('')
  const rows = entries
    .map(
      (entry, i) =>
        `<tr><td><div style="font-weight:600">${escapeHtml(truncate(entry.title, 56))}</div></td><td class="muted">${escapeHtml(truncate(entry.detail || '—', 64))}</td><td>${chip(statuses[i % statuses.length]!)}</td><td class="muted" style="text-align:right">${icon('chevR', 16)}</td></tr>`,
    )
    .join('')
  const main = `<main style="padding:28px">
<header style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
<div><h1 style="font-size:1.5em">${escapeHtml(screen.name)}</h1><p class="muted" style="margin-top:4px">${escapeHtml(screen.description ?? 'All records in one place.')}</p></div>
<button type="button" class="btn">${icon('plus', 16)}Add</button></header>
<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:20px">
<div style="position:relative;flex:1;max-width:360px;min-width:180px"><span style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--muted)">${icon('search', 16)}</span><input type="search" placeholder="Search items…" style="padding-left:36px" aria-label="Search"></div>
${chipRow ? `<div style="display:flex;gap:8px;flex-wrap:wrap">${chipRow}</div>` : ''}
</div>
<section class="card" style="margin-top:14px;padding:6px 8px 10px"><table><thead><tr><th>Item</th><th>Detail</th><th>Status</th><th style="width:40px"></th></tr></thead><tbody>${rows}</tbody></table>
<div style="padding:10px 12px 2px"><span class="muted" style="font-size:.88em">Showing ${entries.length} items</span></div></section>
</main>`
  return appShell(input, main)
}

function detailEntries(
  input: ScreenDocumentInput,
): { label: string; value: string; included: boolean }[] {
  const sections = sectionsOf(input)
  const fromSections = sections.map((s) => ({
    label: s.title,
    value: s.description ?? '—',
    included: false,
  }))
  const fromCriteria = input.criteriaTitles.map((c) => ({
    label: truncate(c, 56),
    value: 'Included',
    included: true,
  }))
  const entries = [...fromSections, ...fromCriteria].slice(0, 6)
  return entries.length > 0
    ? entries
    : [{ label: input.screen.name, value: input.screen.description ?? '—', included: false }]
}

function detailBody(input: ScreenDocumentInput): string {
  const { screen, featureTitles } = input
  const seed = hashString(screen.id)
  const statuses = ['Active', 'In progress', 'Completed']
  const entries = detailEntries(input)
  const rows = entries
    .map((entry) => {
      const value = entry.included
        ? `<span class="chip" style="background:var(--primary-soft);color:var(--primary);border:1px solid transparent;font-weight:600">Included</span>`
        : `<span>${escapeHtml(truncate(entry.value, 90))}</span>`
      return `<div style="display:flex;gap:16px;padding:12px 0;border-bottom:1px solid var(--line)"><div style="width:200px;flex:none;font-weight:600">${escapeHtml(truncate(entry.label, 48))}</div><div style="flex:1;min-width:0">${value}</div></div>`
    })
    .join('')
  const sections = sectionsOf(input)
  const actionLabels = (
    sections.length > 0 ? sections.map((s) => s.title) : input.criteriaTitles
  ).slice(0, 3)
  const actions =
    actionLabels.length > 0
      ? actionLabels
          .map(
            (label, i) =>
              `<button type="button" class="btn ${i === 0 ? '' : 'secondary'}" style="width:100%;justify-content:flex-start;margin-bottom:8px">${escapeHtml(truncate(label, 34))}</button>`,
          )
          .join('')
      : `<button type="button" class="btn secondary" style="width:100%;justify-content:flex-start">Continue</button>`
  const relatedSource = featureTitles.filter((t) => t !== screen.name).slice(0, 4)
  const related =
    relatedSource.length > 0
      ? relatedSource
          .map(
            (title) =>
              `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line)"><span>${escapeHtml(truncate(title, 44))}</span><span class="muted">${icon('chevR', 15)}</span></div>`,
          )
          .join('')
      : input.criteriaTitles
          .slice(0, 3)
          .map(
            (criterion) =>
              `<div style="display:flex;gap:9px;padding:8px 0;border-bottom:1px solid var(--line);font-size:.9em"><span style="color:var(--primary);flex:none;margin-top:1px">${icon('check', 15)}</span><span>${escapeHtml(truncate(criterion, 64))}</span></div>`,
          )
          .join('')
  const main = `<main style="padding:28px">
<p class="muted" style="font-size:.85em;margin-bottom:8px">${escapeHtml(truncate(brandNameOf(input), 32))} · ${escapeHtml(truncate(screen.name, 40))}</p>
<header style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
<div><h1 style="font-size:1.6em">${escapeHtml(screen.name)}</h1><p class="muted" style="margin-top:6px;max-width:640px">${escapeHtml(screen.description ?? 'Everything about this item.')}</p></div>
${chip(statuses[seed % statuses.length]!)}
</header>
<div class="stack" style="display:flex;gap:16px;align-items:flex-start;margin-top:22px">
<section class="card" style="flex:1;min-width:0"><h2 style="font-size:1.05em;margin-bottom:6px">Details</h2>${rows}</section>
<div style="width:300px;flex:none">
<section class="card"><h2 style="font-size:1.05em;margin-bottom:12px">Actions</h2>${actions}</section>
${related ? `<section class="card" style="margin-top:16px"><h2 style="font-size:1.05em;margin-bottom:6px">Related</h2>${related}</section>` : ''}
</div></div>
</main>`
  return appShell(input, main)
}

interface SettingsGroup {
  title: string | null
  hint: string
  rows: string[]
}

function settingsGroups(input: ScreenDocumentInput): SettingsGroup[] {
  const sections = sectionsOf(input)
  const criteria = input.criteriaTitles
  if (sections.length > 0) {
    return sections.slice(0, 4).map((section, i) => ({
      title: section.title,
      hint: section.description ?? '',
      rows: [criteria[i] ?? section.title],
    }))
  }
  return [
    {
      title: null,
      hint: '',
      rows: criteria.length > 0 ? criteria.slice(0, 6) : [input.screen.name],
    },
  ]
}

function settingsBody(input: ScreenDocumentInput): string {
  const { screen } = input
  const groups = settingsGroups(input)
  let toggleIndex = 0
  const groupHtml = groups
    .map((group) => {
      const rows = group.rows
        .map((label) => {
          const on = toggleIndex % 2 === 0
          toggleIndex += 1
          return `<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;padding:14px 0;border-bottom:1px solid var(--line)">
<div><p style="font-weight:600">${escapeHtml(truncate(label, 60))}</p>${group.hint ? `<p class="muted" style="font-size:.85em;margin-top:2px">${escapeHtml(truncate(group.hint, 80))}</p>` : ''}</div>
<span role="switch" aria-checked="${on}" style="flex:none;width:44px;height:24px;border-radius:999px;background:${on ? 'var(--primary)' : 'var(--line)'};position:relative;display:inline-block"><span style="position:absolute;top:3px;${on ? 'right:3px' : 'left:3px'};width:18px;height:18px;border-radius:50%;background:#fff"></span></span></div>`
        })
        .join('')
      const head = group.title
        ? `<div style="padding-bottom:6px"><h2 style="font-size:1.02em">${escapeHtml(truncate(group.title, 52))}</h2></div>`
        : ''
      return `<section class="card" style="margin-bottom:16px">${head}${rows}</section>`
    })
    .join('')
  const main = `<main style="padding:28px"><div style="max-width:720px">
<h1 style="font-size:1.5em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin-top:6px;margin-bottom:24px">${escapeHtml(screen.description ?? 'Manage your preferences.')}</p>
${groupHtml}
<button type="button" class="btn">Save changes</button>
</div></main>`
  return appShell(input, main)
}

function landingBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles } = input
  const brand = brandNameOf(input)
  const sections = sectionsOf(input)
  const featureCards = sections
    .slice(0, 3)
    .map((section, i) => {
      const text = section.description || criteriaTitles[i] || ''
      return `<section class="card"><span style="display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:var(--radius);background:var(--primary-soft);color:var(--primary);margin-bottom:12px">${icon(navIconFor(section.title), 19)}</span><h3 style="margin-bottom:8px">${escapeHtml(truncate(section.title, 44))}</h3><p class="muted" style="font-size:.9em">${escapeHtml(truncate(text, 140))}</p></section>`
    })
    .join('')
  const seed = hashString(screen.id)
  const collage = catalogProducts(screen.id)
    .slice(0, 4)
    .map(
      (product, i) =>
        `<div style="height:150px;border-radius:var(--radius);overflow:hidden;border:1px solid var(--line)">${productArt(product.glyph, seed + i * 11)}</div>`,
    )
    .join('')
  const navLinks = navigationLinks(input)
    .filter((item) => item.label !== brand && item.targetScreenId !== screen.id)
    .slice(0, 3)
  const fallbackLinks: ScreenNavigationLink[] = ['Product', 'Pricing'].map((label) => ({
    label,
    active: false,
  }))
  const links = (navLinks.length > 0 ? navLinks : fallbackLinks)
    .map(
      (item) =>
        `<a${navigationAttributes(item)} style="color:var(--ink);text-decoration:none">${escapeHtml(truncate(item.label, 26))}</a>`,
    )
    .join('')
  return `<main>
<header style="display:flex;justify-content:space-between;align-items:center;padding:16px 32px;border-bottom:1px solid var(--line);background:var(--surface)">
<div style="display:flex;align-items:center;gap:10px">${brandTile(brand, 34)}<strong>${escapeHtml(truncate(brand, 28))}</strong></div>
<nav style="display:flex;gap:18px;align-items:center">${links}<button type="button" class="btn">Get started</button></nav></header>
<section class="stack" style="display:flex;gap:40px;align-items:center;padding:56px 32px;max-width:1120px;margin:0 auto">
<div style="flex:1;min-width:0">
<p class="chip" style="margin-bottom:16px">${escapeHtml(truncate(brand, 32))}</p>
<h1 style="font-size:2.6em;line-height:1.15">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin:16px 0 28px;max-width:520px">${escapeHtml(screen.description ?? 'A focused workspace for your team.')}</p>
<div style="display:flex;gap:12px;flex-wrap:wrap"><button type="button" class="btn">Get started${icon('arrow', 16)}</button><button type="button" class="btn secondary">View pricing</button></div>
</div>
<div class="grid" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;width:420px;flex:none">${collage}</div>
</section>
${featureCards ? `<section style="max-width:1120px;margin:0 auto;padding:0 32px 56px"><h2 style="font-size:1.4em;margin-bottom:18px">Features</h2><div class="grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px">${featureCards}</div></section>` : ''}
<section style="max-width:1120px;margin:0 auto;padding:0 32px 56px"><div style="background:var(--primary);color:var(--primary-ink);border-radius:var(--radius);padding:36px;text-align:center">
<h2 style="font-size:1.5em">Ready to get started?</h2>
<p style="opacity:.85;margin:10px auto 22px;max-width:480px">Create your account and explore ${escapeHtml(truncate(brand, 32))} today.</p>
<button type="button" class="btn" style="background:var(--surface);color:var(--primary)">Create account</button>
</div></section>
</main>`
}

function pricingBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles } = input
  const defaults = ['Starter', 'Professional', 'Team']
  const sectionTitles = sectionsOf(input).map((s) => s.title)
  const planNames = defaults.map((fallback, i) => sectionTitles[i] ?? fallback)
  const prices = [0, 12, 29]
  const taglines = [
    'For individuals getting started',
    'For growing teams',
    'For organizations at scale',
  ]
  const tierFeatures: string[][] = [
    ['1 project', 'Core screens', 'Community support'],
    ['Unlimited projects', 'Design system export', 'Version history', 'Priority support'],
    ['Everything in Professional', 'Team workspaces', 'Advanced controls', 'Dedicated support'],
  ]
  const tiers = planNames
    .map((name, i) => {
      const fromCriteria = criteriaTitles.slice(i * 2, i * 2 + 2)
      const features =
        fromCriteria.length > 0
          ? [...fromCriteria, ...tierFeatures[i]!.slice(0, Math.min(3, 5 - fromCriteria.length))]
          : tierFeatures[i]!
      const popular = i === 1
      const featureList = features
        .map(
          (feature) =>
            `<li style="display:flex;gap:9px;padding:6px 0;font-size:.92em"><span style="color:var(--primary);flex:none;margin-top:1px">${icon('check', 15)}</span><span>${escapeHtml(truncate(feature, 64))}</span></li>`,
        )
        .join('')
      return `<section class="card" style="position:relative;padding:24px;${popular ? 'border:2px solid var(--primary)' : ''}">
${popular ? '<span style="position:absolute;top:-13px;left:50%;transform:translateX(-50%);background:var(--primary);color:var(--primary-ink);border-radius:999px;font-size:.72em;font-weight:700;padding:3px 12px;white-space:nowrap">Most popular</span>' : ''}
<h3 style="font-size:1.05em">${escapeHtml(truncate(name, 36))}</h3>
<p class="muted" style="font-size:.9em;margin-top:6px">${taglines[i]}</p>
<div style="display:flex;align-items:baseline;gap:6px;margin-top:16px"><strong style="font-size:2em">$${prices[i]}</strong><span class="muted">/month</span></div>
<ul style="list-style:none;margin-top:16px;padding-top:12px;border-top:1px solid var(--line)">${featureList}</ul>
<button type="button" class="btn ${popular ? '' : 'secondary'}" style="width:100%;justify-content:center;margin-top:16px">Start ${escapeHtml(truncate(name, 20))}</button>
</section>`
    })
    .join('')
  return `${storefrontHeader(input)}
<main style="padding:28px">
<div style="text-align:center;max-width:640px;margin:0 auto">
<h1 style="font-size:2em;line-height:1.2">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin-top:10px">${escapeHtml(screen.description ?? 'Simple pricing that grows with you.')}</p>
</div>
<section class="grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;max-width:1000px;margin:34px auto 0">${tiers}</section>
<p class="muted" style="text-align:center;margin-top:20px;font-size:.88em">Prices in USD, billed monthly. Cancel anytime.</p>
</main>`
}

function contentBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles } = input
  const sections = sectionsOf(input).slice(0, 6)
  const cards = sections
    .map((section, i) => {
      const text = section.description || criteriaTitles[i] || ''
      return `<section class="card"><span style="display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:var(--radius);background:var(--primary-soft);color:var(--primary);margin-bottom:12px">${icon(navIconFor(section.title), 19)}</span><h3 style="margin-bottom:8px">${escapeHtml(truncate(section.title, 48))}</h3><p class="muted" style="font-size:.92em">${escapeHtml(truncate(text, 170))}</p></section>`
    })
    .join('')
  const checklist =
    sections.length === 0 && criteriaTitles.length > 0
      ? `<section class="card" style="margin-top:28px"><h2 style="font-size:1.05em;margin-bottom:8px">Included</h2><ul style="list-style:none">${criteriaTitles
          .slice(0, 6)
          .map(
            (criterion) =>
              `<li style="display:flex;gap:9px;padding:8px 0;border-bottom:1px solid var(--line)"><span style="color:var(--primary);flex:none;margin-top:1px">${icon('check', 15)}</span><span>${escapeHtml(truncate(criterion, 84))}</span></li>`,
          )
          .join('')}</ul></section>`
      : ''
  const body =
    sections.length > 0
      ? `<section class="grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:28px">${cards}</section>`
      : checklist
  const ctaLabel = sections[0] ? truncate(sections[0].title, 26) : 'Continue'
  return `${storefrontHeader(input)}
<main style="padding:28px;max-width:1000px">
<p class="chip" style="margin-bottom:12px">${escapeHtml(truncate(brandNameOf(input), 32))}</p>
<h1 style="font-size:2em;line-height:1.2">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin-top:10px;max-width:680px">${escapeHtml(screen.description ?? 'Everything on this screen, in one place.')}</p>
${body}
<div style="margin-top:24px"><button type="button" class="btn">${escapeHtml(ctaLabel)}${icon('arrow', 16)}</button></div>
</main>`
}

/**
 * Archetypes whose canvas frame shows the full document height instead
 * of the device viewport height (R38.35.1 §9). Dashboard and auth are
 * intentionally viewport-constrained app-shell screens and keep the
 * device viewport height.
 */
export const FULL_PAGE_ARCHETYPES: Record<ScreenArchetype, boolean> = {
  catalog: true,
  booking: true,
  bookings: true,
  manage: true,
  checkout: true,
  'order-status': true,
  pricing: true,
  landing: true,
  form: true,
  settings: true,
  detail: true,
  list: true,
  content: true,
  dashboard: false,
  auth: false,
}

const ARCHETYPE_BODY: Record<ScreenArchetype, (input: ScreenDocumentInput) => string> = {
  catalog: catalogBody,
  booking: bookingBody,
  bookings: bookingsBody,
  manage: manageBody,
  checkout: checkoutBody,
  'order-status': orderStatusBody,
  dashboard: dashboardBody,
  auth: authBody,
  landing: landingBody,
  pricing: pricingBody,
  settings: settingsBody,
  form: formBody,
  list: listBody,
  detail: detailBody,
  content: contentBody,
}

function documentFontPx(input: ScreenDocumentInput): number {
  const token = input.direction.tokens['font-size-base']
  const parsed = token ? Number.parseFloat(token) : Number.NaN
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 16
}

/** Estimated wrapped line count for `text` in `availableWidthPx`. */
function textLines(text: string, availableWidthPx: number, fontPx: number): number {
  const charsPerLine = Math.max(6, Math.floor(availableWidthPx / (fontPx * 0.52)))
  return Math.max(1, Math.ceil(Math.max(1, text.length) / charsPerLine))
}

function sidebarItemCount(input: ScreenDocumentInput): number {
  return Math.min(7, navTitles(input).length)
}

/** Sidebar block height when the shell stacks vertically (≤640px). */
function stackedSidebarHeight(input: ScreenDocumentInput): number {
  return 142 + sidebarItemCount(input) * 37
}

const STOREFRONT_HEADER_HEIGHT = 67
const STOREFRONT_HEADER_HEIGHT_STACKED = 168

/**
 * Trusted full-page height model (R38.35.1 §10): a deterministic block
 * layout estimate derived from the same structured input the builder
 * renders — NOT a measurement. It mirrors each composition's paddings,
 * rows, and the ≤640px stacking media query, so heights grow correctly
 * at narrow widths. The builder embeds the result per device as
 * `specenter-height-*` meta tags; the canvas never needs DOM access into
 * the sandboxed frame (scripts stay disabled, §8/§10).
 */
export function estimateDocumentHeight(
  archetype: ScreenArchetype,
  input: ScreenDocumentInput,
  width: number,
): number {
  const { screen, criteriaTitles } = input
  const fontPx = documentFontPx(input)
  const line = fontPx * 1.5
  const stacked = width <= 640
  const shellWidth = stacked ? width : width - 240
  const contentWidth = Math.max(120, shellWidth - 56)
  const sidebar = stacked ? stackedSidebarHeight(input) : 0
  const storeHeader = stacked ? STOREFRONT_HEADER_HEIGHT_STACKED : STOREFRONT_HEADER_HEIGHT
  const description = screen.description ?? ''

  let main = 0
  switch (archetype) {
    case 'catalog': {
      const products = catalogProducts(screen.id)
      const cardWidth = stacked ? contentWidth : Math.max(120, (contentWidth - 36) / 3)
      const nameLines = Math.max(
        ...products.map((p) => textLines(p.name, Math.max(80, cardWidth - 32), fontPx)),
      )
      const cardHeight = cardWidth * 0.75 + 14 + 19 + 4 + nameLines * line + 8 + 22 + 12 + 36 + 16
      const rows = Math.ceil(products.length / (stacked ? 1 : 3))
      main =
        storeHeader +
        28 +
        26 +
        12 +
        textLines(screen.name, contentWidth, fontPx * 2) * fontPx * 2 * 1.2 +
        8 +
        textLines(
          description || 'Browse the range and pick what you need.',
          Math.min(contentWidth, 640),
          fontPx,
        ) *
          line +
        20 +
        34 +
        18 +
        rows * cardHeight +
        (rows - 1) * 18 +
        22 +
        40 +
        28
      break
    }
    case 'booking': {
      const calendar = bookingCalendar(screen.id)
      const slotRows = stacked ? TIME_SLOTS.length : Math.ceil(TIME_SLOTS.length / 4)
      const servicesCard = 40 + 24 + 12 + 4 * 52
      const calendarCard = 40 + 24 + 12 + 36 + calendar.weeks * 46 + 16
      const slotsCard = 40 + 24 + 18 + 12 + slotRows * 42 + (slotRows - 1) * 8
      const left = servicesCard + 16 + calendarCard + 16 + slotsCard
      const right = 40 + 24 + 14 + 4 * 37 + 14 + 34 + 16 + 2 * 82 + 4 + 44 + 10 + 18
      main =
        storeHeader +
        28 +
        textLines(screen.name, contentWidth, fontPx * 1.7) * fontPx * 1.7 * 1.5 +
        6 +
        textLines(
          description || 'Pick a service, a day, and a time that works for you.',
          Math.min(contentWidth, 640),
          fontPx,
        ) *
          line +
        22 +
        (stacked ? left + 20 + right : Math.max(left, right)) +
        28
      break
    }
    case 'bookings': {
      const entries = existingBookings(screen.id)
      const entryHeight = stacked ? 150 : 108
      main =
        storeHeader +
        28 +
        textLines(screen.name, contentWidth, fontPx * 1.7) * fontPx * 1.7 * 1.5 +
        6 +
        textLines(
          description || 'Your appointments, upcoming and past.',
          Math.min(contentWidth, 640),
          fontPx,
        ) *
          line +
        18 +
        34 +
        16 +
        entries.length * entryHeight +
        (entries.length - 1) * 12 +
        28
      break
    }
    case 'manage': {
      const kind = manageKind(input)
      const rowCount =
        kind === 'product'
          ? manageProducts(screen.id).length
          : kind === 'orders'
            ? manageOrders(screen.id).length
            : Math.max(1, Math.min(8, listEntries(input).length))
      const titleBlock =
        textLines(screen.name, contentWidth, fontPx * 1.5) * fontPx * 1.5 * 1.5 +
        4 +
        textLines(description || 'Everything in one place.', contentWidth, fontPx) * line
      main = 56 + titleBlock + 20 + 44 + 14 + 12 + 41 + rowCount * 64 + 12 + 44 + 6
      break
    }
    case 'checkout': {
      const left = 252 + 16 + 352 + 16 + 268
      const right = 40 + 28 + 3 * 52 + 26 + 26 + 14 + 40 + 16 + 44
      main =
        storeHeader +
        28 +
        textLines(screen.name, contentWidth, fontPx * 1.7) * fontPx * 1.7 * 1.5 +
        6 +
        textLines(
          description || 'Review your details and place your order.',
          Math.min(contentWidth, 640),
          fontPx,
        ) *
          line +
        22 +
        (stacked ? left + 20 + right : Math.max(left, right)) +
        28
      break
    }
    case 'order-status': {
      const metaCard = 40 + 28 + 20 + 10 + 3 * 56 + 16 + (stacked ? 4 * 58 : 2 * 58)
      main =
        storeHeader +
        28 +
        textLines(screen.name, contentWidth, fontPx * 1.7) * fontPx * 1.7 * 1.5 +
        6 +
        textLines(
          description || 'Follow your order from placement to delivery.',
          contentWidth,
          fontPx,
        ) *
          line +
        22 +
        106 +
        16 +
        metaCard +
        16 +
        44 +
        28
      break
    }
    case 'pricing': {
      const tierHeight = 380
      const tiersHeight = stacked ? 3 * tierHeight + 2 * 16 : tierHeight
      main =
        storeHeader +
        28 +
        textLines(screen.name, Math.min(contentWidth, 640), fontPx * 2) * fontPx * 2 * 1.2 +
        10 +
        textLines(
          description || 'Simple pricing that grows with you.',
          Math.min(contentWidth, 640),
          fontPx,
        ) *
          line +
        34 +
        tiersHeight +
        20 +
        18 +
        28
      break
    }
    case 'landing': {
      const avail = Math.max(120, Math.min(width, 1120) - 64)
      const leftWidth = stacked ? avail : Math.max(160, avail - 40 - 420)
      const copyHeight =
        26 +
        16 +
        textLines(screen.name, leftWidth, fontPx * 2.6) * fontPx * 2.6 * 1.15 +
        16 +
        textLines(
          description || 'A focused workspace for your team.',
          Math.min(leftWidth, 520),
          fontPx,
        ) *
          line +
        28 +
        44
      const tileWidth = stacked ? Math.max(90, (avail - 12) / 2) : 204
      const collageHeight = 2 * (tileWidth * 0.75) + 12
      const hero =
        112 + (stacked ? copyHeight + 32 + collageHeight : Math.max(copyHeight, collageHeight))
      const sections = sectionsOf(input).slice(0, 3)
      let featuresHeight = 0
      if (sections.length > 0) {
        const cardWidth = stacked ? avail : Math.max(120, (avail - 32) / 3)
        const cardTexts = sections.map(
          (section, i) =>
            40 +
            38 +
            12 +
            textLines(truncate(section.title, 44), Math.max(80, cardWidth - 40), fontPx) * line +
            8 +
            textLines(
              truncate(section.description || criteriaTitles[i] || '', 140),
              Math.max(80, cardWidth - 40),
              fontPx * 0.9,
            ) *
              fontPx *
              0.9 *
              1.5,
        )
        const rows = stacked ? sections.length : Math.ceil(sections.length / 3)
        const rowHeight = stacked ? Math.max(...cardTexts) : Math.max(...cardTexts)
        featuresHeight = 36 + 18 + rows * rowHeight + (rows - 1) * 16 + 56
      }
      main = 74 + hero + featuresHeight + 56 + 36 + 36 + 10 + 20 + 18 + 44 + 36
      break
    }
    case 'settings': {
      const groups = settingsGroups(input)
      const header =
        56 +
        textLines(screen.name, Math.min(contentWidth, 720), fontPx * 1.5) * fontPx * 1.5 * 1.5 +
        6 +
        textLines(description || 'Manage your preferences.', Math.min(contentWidth, 720), fontPx) *
          line +
        24
      const groupsHeight = groups.reduce((sum, group) => {
        const head = group.title
          ? 24 +
            6 +
            textLines(group.hint, Math.max(120, contentWidth - 40), fontPx * 0.85) *
              fontPx *
              0.85 *
              1.5
          : 0
        const rows = group.rows.reduce((rowSum, label) => {
          return (
            rowSum +
            28 +
            textLines(truncate(label, 60), Math.max(120, contentWidth - 100), fontPx) * line +
            (group.hint
              ? textLines(
                  truncate(group.hint, 80),
                  Math.max(120, contentWidth - 100),
                  fontPx * 0.85,
                ) *
                  fontPx *
                  0.85 *
                  1.5 +
                2
              : 0)
          )
        }, 0)
        return sum + 40 + head + rows + 16
      }, 0)
      main = header + groupsHeight - 16 + 16 + 44
      break
    }
    case 'form': {
      const labels = formLabels(input)
      const fieldsHeight = labels.reduce((sum, _label, i) => {
        const control = i === labels.length - 1 && labels.length > 2 ? 76 : 42
        return sum + 26 + control + 14
      }, 0)
      const formCard = 40 + fieldsHeight + 8 + 44
      const asideWidth = Math.min(300, contentWidth)
      const aside =
        40 +
        24 +
        8 +
        textLines(
          description || 'Everything you enter here is saved to your workspace.',
          Math.max(80, asideWidth - 40),
          fontPx * 0.9,
        ) *
          fontPx *
          0.9 *
          1.5 +
        14 +
        criteriaTitles
          .slice(0, 5)
          .reduce(
            (sum, c) =>
              sum +
              14 +
              textLines(truncate(c, 80), Math.max(80, asideWidth - 64), fontPx * 0.9) *
                fontPx *
                0.9 *
                1.5,
            0,
          )
      const header =
        56 +
        18 +
        8 +
        textLines(screen.name, contentWidth, fontPx * 1.5) * fontPx * 1.5 * 1.5 +
        6 +
        textLines(description || 'Fill in the details below.', contentWidth, fontPx) * line +
        22
      main = header + (stacked ? formCard + 16 + aside : Math.max(formCard, aside))
      break
    }
    case 'list': {
      const entries = listEntries(input)
      const titleBlock =
        textLines(screen.name, contentWidth, fontPx * 1.5) * fontPx * 1.5 * 1.5 +
        4 +
        textLines(description || 'All records in one place.', contentWidth, fontPx) * line
      const rowsHeight = entries.reduce((sum, entry) => {
        const lines = Math.max(
          textLines(truncate(entry.title, 56), Math.max(100, contentWidth * 0.45), fontPx * 0.9),
          textLines(
            truncate(entry.detail || '—', 64),
            Math.max(100, contentWidth * 0.3),
            fontPx * 0.9,
          ),
          1,
        )
        return sum + 20 + lines * fontPx * 0.9 * 1.5
      }, 0)
      main = 56 + titleBlock + 20 + 42 + 14 + 12 + 41 + rowsHeight + 12 + 36
      break
    }
    case 'detail': {
      const entries = detailEntries(input)
      const rowsHeight = entries.reduce((sum, entry) => {
        if (stacked) {
          return (
            sum +
            24 +
            textLines(truncate(entry.label, 48), Math.max(100, contentWidth - 40), fontPx) * line +
            textLines(truncate(entry.value, 90), Math.max(100, contentWidth - 40), fontPx) * line
          )
        }
        const lines = Math.max(
          textLines(truncate(entry.label, 48), 200, fontPx),
          textLines(truncate(entry.value, 90), Math.max(120, contentWidth - 216), fontPx),
        )
        return sum + 24 + lines * line
      }, 0)
      const left = 40 + 24 + 12 + rowsHeight
      const relatedRows = Math.min(4, input.featureTitles.filter((t) => t !== screen.name).length)
      const rightActions =
        40 +
        24 +
        12 +
        Math.min(3, Math.max(1, sectionsOf(input).length || input.criteriaTitles.length)) * 52
      const right = rightActions + (relatedRows > 0 ? 16 + 40 + 24 + 12 + relatedRows * 38 : 0)
      const header =
        56 +
        18 +
        8 +
        textLines(screen.name, contentWidth, fontPx * 1.6) * fontPx * 1.6 * 1.5 +
        6 +
        textLines(
          description || 'Everything about this item.',
          Math.min(contentWidth, 640),
          fontPx,
        ) *
          line +
        22
      main = header + (stacked ? left + 16 + right : Math.max(left, right))
      break
    }
    case 'content': {
      const sections = sectionsOf(input).slice(0, 6)
      const avail = Math.max(120, Math.min(width, 1000) - 56)
      let bodyHeight = 0
      if (sections.length > 0) {
        const cardWidth = stacked ? avail : Math.max(120, (avail - 32) / 3)
        const cardHeights = sections.map(
          (section, i) =>
            40 +
            38 +
            12 +
            textLines(truncate(section.title, 48), Math.max(80, cardWidth - 40), fontPx) * line +
            8 +
            textLines(
              truncate(section.description || criteriaTitles[i] || '', 170),
              Math.max(80, cardWidth - 40),
              fontPx * 0.92,
            ) *
              fontPx *
              0.92 *
              1.5,
        )
        const rows = stacked ? sections.length : Math.ceil(sections.length / 3)
        bodyHeight = rows * Math.max(...cardHeights) + (rows - 1) * 16 + 28
      } else if (criteriaTitles.length > 0) {
        bodyHeight =
          28 +
          40 +
          24 +
          8 +
          criteriaTitles
            .slice(0, 6)
            .reduce(
              (sum, c) =>
                sum + 16 + textLines(truncate(c, 84), Math.max(100, avail - 64), fontPx) * line,
              0,
            )
      }
      main =
        storeHeader +
        28 +
        26 +
        12 +
        textLines(screen.name, avail, fontPx * 2) * fontPx * 2 * 1.2 +
        10 +
        textLines(
          description || 'Everything on this screen, in one place.',
          Math.min(avail, 680),
          fontPx,
        ) *
          line +
        bodyHeight +
        24 +
        44 +
        28
      break
    }
    default:
      // App-shell archetypes (dashboard/auth) are viewport-constrained;
      // their meta height is never used for display (see policy below).
      return DESIGN_DEVICE_VIEWPORTS[deviceForViewport({ width, height: 0 })].height
  }

  const usesSidebar =
    archetype === 'manage' ||
    archetype === 'form' ||
    archetype === 'list' ||
    archetype === 'detail' ||
    archetype === 'settings'
  // 6% headroom: slight extra background at the frame bottom is safer
  // than clipped content when text wraps differently than estimated.
  return Math.ceil((main + (usesSidebar ? sidebar : 0)) * 1.06 + 16)
}

/** Archetype marker emitted by the builder on `<body>`; null for foreign HTML. */
export function parseScreenArchetype(html: string): ScreenArchetype | null {
  const match = /data-screen-archetype="([a-z-]+)"/.exec(html)
  if (!match) return null
  const archetype = match[1] as ScreenArchetype
  return archetype in FULL_PAGE_ARCHETYPES ? archetype : null
}

/** Trusted per-device document height meta emitted by the builder. */
export function parseDocumentHeightMeta(html: string, device: DesignDevice): number | null {
  const pattern = new RegExp(`<meta name="specenter-height-${device}" content="(\\d+)">`)
  const match = pattern.exec(html)
  if (!match) return null
  const rawHeight = match[1]
  if (!rawHeight) return null
  const height = Number.parseInt(rawHeight, 10)
  return Number.isFinite(height) && height > 0 ? height : null
}

/**
 * Actual canvas display size for a frame (R38.35.1 Part B, invariant
 * enforced in R38.36.3 §1): the frame width is always the device
 * viewport width, and the frame height is
 * `max(deviceViewport.height, trustedDocumentContentHeight)` — a sparse
 * trusted estimate (e.g. a short details page estimating ~335px on
 * desktop) must never shrink the frame below the device viewport,
 * while genuinely long documents keep their full trusted height.
 * Viewport-constrained app-shell screens (dashboard/auth) keep the
 * device height. Missing/invalid meta normalises to the device height.
 * This is a pure display-time correction: stored screen data and its
 * version history are never rewritten by rendering (§8).
 */
export function resolveFrameDisplaySize(
  screen: DesignScreen,
  html: string,
): { width: number; height: number } {
  const viewport = resolveScreenViewport(screen)
  const device = screen.device ?? deviceForViewport(viewport)
  const deviceViewport = DESIGN_DEVICE_VIEWPORTS[device]
  const width =
    Number.isFinite(viewport.width) && viewport.width > 0 ? viewport.width : deviceViewport.width
  const viewportHeight =
    Number.isFinite(viewport.height) && viewport.height > 0
      ? viewport.height
      : deviceViewport.height
  const archetype = html ? parseScreenArchetype(html) : null
  const metaHeight =
    archetype && FULL_PAGE_ARCHETYPES[archetype] ? parseDocumentHeightMeta(html, device) : null
  return { width, height: Math.max(viewportHeight, metaHeight ?? viewportHeight) }
}

/**
 * Builds the complete, self-contained HTML document for one screen from
 * its metadata and the committed Design Direction. Deterministic: the same
 * input always yields the same document.
 */
export function buildScreenHtml(input: ScreenDocumentInput): string {
  const archetype = detectScreenArchetype({
    name: input.screen.name,
    description: input.screen.description,
    featureTitles: input.featureTitles,
    criteriaTitles: input.criteriaTitles,
  })
  const documentHeights: Record<DesignDevice, number> = {
    desktop: estimateDocumentHeight(archetype, input, DESIGN_DEVICE_VIEWPORTS.desktop.width),
    tablet: estimateDocumentHeight(archetype, input, DESIGN_DEVICE_VIEWPORTS.tablet.width),
    mobile: estimateDocumentHeight(archetype, input, DESIGN_DEVICE_VIEWPORTS.mobile.width),
  }
  return pageShell(
    input.screen,
    input.direction,
    archetype,
    ARCHETYPE_BODY[archetype](input),
    documentHeights,
  )
}

/**
 * Normalises a stored document into a renderable full document without
 * changing its content: fragments gain a shell with the viewport meta;
 * documents missing the meta get one injected. Scripts are left in place
 * but stay inert inside the sandbox (§8) — Code inspection shows the
 * stored source honestly.
 */
export function finalizeFrameDocument(html: string): string {
  const trimmed = html.trim()
  if (!trimmed) return trimmed
  const hasHtmlTag = /<html[\s>]/i.test(trimmed)
  const hasViewportMeta = /<meta[^>]+name=["']viewport["']/i.test(trimmed)
  if (!hasHtmlTag) {
    return `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n</head>\n<body>\n${trimmed}\n</body>\n</html>`
  }
  if (hasViewportMeta) return trimmed
  const meta = '<meta name="viewport" content="width=device-width, initial-scale=1">'
  if (/<head(\s[^>]*)?>/.test(trimmed)) {
    return trimmed.replace(/<head(\s[^>]*)?>/i, `$&${meta}`)
  }
  return trimmed.replace(/<html(\s[^>]*)?>/i, `$&<head>${meta}</head>`)
}

/**
 * The ONE canonical document for a frame (§7/§22): stored HTML when
 * present, otherwise the deterministic Direction-driven build. Preview,
 * canvas, and Code all render exactly this string.
 */
export function resolveScreenHtml(input: ScreenDocumentInput): string {
  const stored = input.screen.html?.trim()
  if (stored) return finalizeFrameDocument(stored)
  return buildScreenHtml(input)
}

/** Marker on the display-only chrome style injected below. */
export const FRAME_DISPLAY_CHROME_MARKER = 'data-specenter-frame-chrome'

/**
 * Presentation-only copy of a canonical frame document for iframe
 * display (R38.36.3 §6/§7): hides scrollbars and reserves no scrollbar
 * gutter inside the isolated design surface, and ensures the document
 * background fills the corrected frame height. This NEVER mutates
 * canonical stored HTML — Code inspection and export keep rendering
 * `resolveScreenHtml` untouched — and it deliberately does not use
 * `overflow: hidden`: content stays fully rendered and preview
 * scrolling remains functional, only the scrollbar chrome is removed.
 * Idempotent: a document already carrying the marker is returned as-is.
 */
export function prepareFrameHtmlForDisplay(html: string): string {
  const trimmed = html.trim()
  if (!trimmed || trimmed.includes(FRAME_DISPLAY_CHROME_MARKER)) return html
  const style =
    `<style ${FRAME_DISPLAY_CHROME_MARKER}>` +
    'html,body{min-height:100%;scrollbar-width:none;scrollbar-gutter:auto}' +
    '*,*::before,*::after{scrollbar-width:none}' +
    '::-webkit-scrollbar{display:none;width:0;height:0}' +
    '::-webkit-scrollbar-thumb,::-webkit-scrollbar-track{background:transparent}' +
    '</style>'
  if (/<\/head\s*>/i.test(trimmed)) {
    return trimmed.replace(/<\/head\s*>/i, `${style}</head>`)
  }
  if (/<html(\s[^>]*)?>/i.test(trimmed)) {
    return trimmed.replace(/<html(\s[^>]*)?>/i, `$1<head>${style}</head>`)
  }
  return `<!DOCTYPE html>\n<html lang="en">\n<head>${style}</head>\n<body>\n${trimmed}\n</body>\n</html>`
}
