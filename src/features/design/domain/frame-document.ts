import type { DesignDevice, DesignScreen, ProjectDesignDirection } from '@/schemas/design'
import { DESIGN_DEVICE_VIEWPORTS, deviceForViewport, resolveScreenViewport } from './canvas-layout'

/**
 * Deterministic local HTML-document builder for Design frames (R38.34,
 * p3 §9/§10). Pure and framework-free so generation, canvas rendering,
 * Preview, and Code inspection all share ONE document (§7/§22):
 *
 * - stored `screen.html` is used verbatim (only shell-normalised);
 * - otherwise the same builder produces the document from the screen's
 *   metadata and the committed Design Direction (palette, typography,
 *   radius/spacing tokens) — never a single fixed palette, never the
 *   Specenter chrome colors.
 *
 * Documents are self-contained (inline CSS, no scripts, no external
 * resources), so they render inside a fully sandboxed iframe (§8).
 */

export type ScreenArchetype =
  | 'dashboard'
  | 'auth'
  | 'form'
  | 'list'
  | 'detail'
  | 'settings'
  | 'landing'
  | 'custom'

const ARCHETYPE_RULES: readonly { archetype: ScreenArchetype; pattern: RegExp }[] = [
  { archetype: 'settings', pattern: /\b(settings|preferences|configur\w*)\b/ },
  {
    archetype: 'auth',
    pattern: /\b(sign[\s-]?in|log[\s-]?in|sign[\s-]?up|register|auth\w*|password|forgot)\b/,
  },
  { archetype: 'landing', pattern: /\b(landing|marketing|hero|pricing page)\b/ },
  { archetype: 'dashboard', pattern: /\b(dashboard|overview|summary|home|analytics|reports?)\b/ },
  { archetype: 'detail', pattern: /\b(detail|details|profile|view item|item view)\b/ },
  { archetype: 'form', pattern: /\b(create|add|new|edit|form|checkout|input|register)\b/ },
  {
    archetype: 'list',
    pattern: /\b(list|history|transactions|items|catalog|inbox|records?|collection)\b/,
  },
]

export function detectScreenArchetype(input: {
  name: string
  description?: string
  featureTitles?: readonly string[]
}): ScreenArchetype {
  const haystack = [input.name, input.description ?? '', ...(input.featureTitles ?? [])]
    .join(' ')
    .toLowerCase()
  for (const rule of ARCHETYPE_RULES) {
    if (rule.pattern.test(haystack)) return rule.archetype
  }
  return 'custom'
}

export interface ScreenDocumentInput {
  screen: DesignScreen
  direction: ProjectDesignDirection
  featureTitles: readonly string[]
  criteriaTitles: readonly string[]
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
  const fontFamily = typography.fallback
    ? `'${typography.primary}', ${typography.fallback}`
    : `'${typography.primary}', sans-serif`
  return `:root{
  --bg:${colorPalette.background};--surface:${colorPalette.surface};
  --ink:${colorPalette.onSurface};--primary:${colorPalette.primary};
  --primary-ink:#ffffff;--radius:${radius};
  --muted:color-mix(in srgb, var(--ink) 62%, var(--surface));
  --line:color-mix(in srgb, var(--ink) 14%, var(--surface));
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{font-family:${fontFamily};font-size:${baseSize};background:var(--bg);color:var(--ink);line-height:1.5}
button{font:inherit;cursor:pointer}
.btn{display:inline-flex;align-items:center;gap:8px;border:0;border-radius:var(--radius);padding:10px 18px;font-weight:600;background:var(--primary);color:var(--primary-ink)}
.btn.secondary{background:var(--surface);color:var(--ink);border:1px solid var(--line)}
.btn.ghost{background:transparent;color:var(--primary)}
input,select,textarea{font:inherit;width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface);color:var(--ink)}
label{display:block;font-size:.85em;font-weight:600;margin-bottom:6px;color:var(--muted)}
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:20px}
.muted{color:var(--muted)}
.chip{display:inline-block;padding:2px 10px;border:1px solid var(--line);border-radius:999px;background:var(--surface);font-size:.8em}
table{width:100%;border-collapse:collapse}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);font-size:.9em}
th{color:var(--muted);font-weight:600}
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

function sidebarHtml(screen: DesignScreen, featureTitles: readonly string[]): string {
  const items = [screen.name, ...featureTitles.filter((t) => t !== screen.name)]
    .slice(0, 6)
    .map(
      (title, index) =>
        `<a href="#" onclick="return false" style="display:block;padding:8px 12px;border-radius:var(--radius);text-decoration:none;color:${index === 0 ? 'var(--primary)' : 'var(--ink)'};font-weight:${index === 0 ? '700' : '500'}">${escapeHtml(truncate(title, 32))}</a>`,
    )
    .join('')
  return `<aside style="width:240px;flex:none;border-right:1px solid var(--line);padding:20px 14px;background:var(--surface)"><div style="font-weight:800;font-size:1.05em;margin:2px 12px 18px">${escapeHtml(truncate(screen.name, 28))}</div><nav>${items}</nav></aside>`
}

function dashboardBody(input: ScreenDocumentInput): string {
  const { screen, featureTitles, criteriaTitles } = input
  const features = featureTitles.length > 0 ? featureTitles : [screen.name]
  const criteria = criteriaTitles.slice(0, 5)
  const seed = hashString(screen.id)
  const bars = Array.from({ length: 7 }, (_, i) => {
    const h = 34 + ((seed >> (i * 3)) % 60)
    return `<div style="flex:1;display:flex;align-items:flex-end;height:120px"><div style="width:100%;height:${h}%;background:var(--primary);border-radius:6px 6px 0 0;opacity:${0.55 + i * 0.07}"></div></div>`
  }).join('')
  const rows = (criteria.length > 0 ? criteria : features)
    .map(
      (label) =>
        `<tr><td>${escapeHtml(truncate(label, 64))}</td><td class="muted">—</td><td><span class="chip">Open</span></td></tr>`,
    )
    .join('')
  const stats = features
    .slice(0, 3)
    .map(
      (title, i) =>
        `<section class="card"><p class="muted" style="font-size:.85em">${escapeHtml(truncate(title, 36))}</p><p style="font-size:1.6em;font-weight:800;margin-top:6px">${(seed % 40) + 12 + i * 7}</p></section>`,
    )
    .join('')
  return `<div class="stack" style="display:flex;min-height:100vh">${sidebarHtml(screen, features)}
<main style="flex:1;padding:28px;min-width:0">
<header style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
<div><h1 style="font-size:1.5em">${escapeHtml(screen.name)}</h1><p class="muted" style="margin-top:4px">${escapeHtml(screen.description ?? 'Overview of your workspace activity.')}</p></div>
<button type="button" class="btn">+ New</button></header>
<section class="grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin:24px 0">${stats}</section>
<section class="card"><h2 style="font-size:1.05em;margin-bottom:14px">Activity</h2><div style="display:flex;gap:10px;align-items:flex-end">${bars}</div></section>
<section class="card" style="margin-top:16px"><h2 style="font-size:1.05em;margin-bottom:8px">Recent</h2><table><thead><tr><th>Item</th><th class="muted">Detail</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></section>
</main></div>`
}

function authBody(input: ScreenDocumentInput): string {
  const { screen } = input
  const isRegister = /register|sign[\s-]?up|create account/i.test(screen.name)
  const heading = isRegister ? 'Create your account' : screen.name
  const cta = isRegister ? 'Create account' : 'Sign in'
  return `<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--surface)">
<form class="card" style="width:min(420px,100%);padding:32px" onsubmit="return false">
<h1 style="font-size:1.4em">${escapeHtml(heading)}</h1>
<p class="muted" style="margin:8px 0 22px">${escapeHtml(screen.description ?? (isRegister ? 'Get started in a few steps.' : 'Welcome back. Sign in to continue.'))}</p>
<div style="margin-bottom:16px"><label for="email">Email</label><input id="email" type="email" autocomplete="off" placeholder="you@example.com"></div>
<div style="margin-bottom:8px"><label for="password">Password</label><input id="password" type="password" autocomplete="off" placeholder="••••••••"></div>
<div style="text-align:right;margin-bottom:18px"><a href="#" onclick="return false" style="color:var(--primary);text-decoration:none;font-size:.85em">Forgot password?</a></div>
<button type="button" class="btn" style="width:100%;justify-content:center">${cta}</button>
<p class="muted" style="text-align:center;margin-top:18px;font-size:.9em">${isRegister ? 'Already have an account?' : 'New here?'} <a href="#" onclick="return false" style="color:var(--primary);text-decoration:none;font-weight:600">${isRegister ? 'Sign in' : 'Create account'}</a></p>
</form></main>`
}

function formBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles, featureTitles } = input
  const labels = (criteriaTitles.length > 0 ? criteriaTitles : featureTitles)
    .slice(0, 5)
    .map((t) => truncate(t, 48))
  const fields = (labels.length > 0 ? labels : ['Name', 'Email', 'Notes'])
    .map((label, i) => {
      const id = `field-${i}`
      const control =
        i === labels.length - 1 && labels.length > 2
          ? `<textarea id="${id}" rows="3" placeholder="${escapeHtml(label)}"></textarea>`
          : `<input id="${id}" type="text" placeholder="${escapeHtml(label)}">`
      return `<div style="margin-bottom:16px"><label for="${id}">${escapeHtml(label)}</label>${control}</div>`
    })
    .join('')
  const submit = /edit/i.test(screen.name)
    ? 'Save changes'
    : /create|add|new/i.test(screen.name)
      ? 'Create'
      : 'Submit'
  return `<div class="stack" style="display:flex;min-height:100vh">${sidebarHtml(screen, featureTitles)}
<main style="flex:1;padding:28px;min-width:0"><div style="max-width:640px">
<h1 style="font-size:1.5em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin:6px 0 24px">${escapeHtml(screen.description ?? 'Fill in the details below.')}</p>
<form class="card" onsubmit="return false">${fields}
<div style="display:flex;gap:10px;margin-top:8px"><button type="button" class="btn">${submit}</button><button type="button" class="btn secondary">Cancel</button></div>
</form></div></main></div>`
}

function listBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles, featureTitles } = input
  const labels = (criteriaTitles.length > 0 ? criteriaTitles : featureTitles).slice(0, 8)
  const items = (labels.length > 0 ? labels : [screen.name])
    .map(
      (label, i) =>
        `<tr><td><input type="checkbox" style="width:auto" aria-label="Select item"></td><td>${escapeHtml(truncate(label, 60))}</td><td class="muted">${escapeHtml(screen.name)}</td><td><span class="chip">${i % 2 === 0 ? 'Active' : 'Pending'}</span></td></tr>`,
    )
    .join('')
  return `<div class="stack" style="display:flex;min-height:100vh">${sidebarHtml(screen, featureTitles)}
<main style="flex:1;padding:28px;min-width:0">
<header style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
<div><h1 style="font-size:1.5em">${escapeHtml(screen.name)}</h1><p class="muted" style="margin-top:4px">${escapeHtml(screen.description ?? 'All records in one place.')}</p></div>
<button type="button" class="btn">+ Add</button></header>
<section class="card" style="margin-top:22px;padding:8px 4px"><table>
<thead><tr><th style="width:40px"></th><th>Item</th><th>Collection</th><th>Status</th></tr></thead>
<tbody>${items}</tbody></table></section>
</main></div>`
}

function detailBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles, featureTitles } = input
  const facts = criteriaTitles.slice(0, 6)
  const factsHtml =
    facts.length > 0
      ? facts
          .map(
            (fact) =>
              `<li style="display:flex;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)"><span style="color:var(--primary);font-weight:800">✓</span><span>${escapeHtml(truncate(fact, 80))}</span></li>`,
          )
          .join('')
      : `<li style="padding:10px 0" class="muted">${escapeHtml(screen.description ?? 'Details for this item.')}</li>`
  return `<div class="stack" style="display:flex;min-height:100vh">${sidebarHtml(screen, featureTitles)}
<main style="flex:1;padding:28px;min-width:0">
<p class="muted" style="font-size:.85em;margin-bottom:8px">← Back</p>
<h1 style="font-size:1.6em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin:8px 0 22px;max-width:640px">${escapeHtml(screen.description ?? 'Everything about this item.')}</p>
<div style="display:flex;gap:10px;margin-bottom:26px;flex-wrap:wrap"><button type="button" class="btn">Edit</button><button type="button" class="btn secondary">Share</button><button type="button" class="btn ghost">Archive</button></div>
<section class="card" style="max-width:760px"><h2 style="font-size:1.05em;margin-bottom:6px">Highlights</h2><ul style="list-style:none">${factsHtml}</ul></section>
${
  featureTitles.length > 1
    ? `<div style="display:flex;gap:8px;margin-top:18px;flex-wrap:wrap">${featureTitles
        .slice(0, 5)
        .map((t) => `<span class="chip">${escapeHtml(truncate(t, 32))}</span>`)
        .join('')}</div>`
    : ''
}
</main></div>`
}

function settingsBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles, featureTitles } = input
  const labels = [...featureTitles.filter((t) => t !== screen.name), ...criteriaTitles].slice(0, 6)
  const rows = (labels.length > 0 ? labels : [screen.name])
    .map(
      (
        label,
        i,
      ) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;padding:14px 0;border-bottom:1px solid var(--line)">
<div><p style="font-weight:600">${escapeHtml(truncate(label, 56))}</p><p class="muted" style="font-size:.85em">Control this preference</p></div>
<span role="switch" aria-checked="${i % 2 === 0}" style="flex:none;width:44px;height:24px;border-radius:999px;background:${i % 2 === 0 ? 'var(--primary)' : 'var(--line)'};position:relative;display:inline-block"><span style="position:absolute;top:3px;${i % 2 === 0 ? 'right:3px' : 'left:3px'};width:18px;height:18px;border-radius:50%;background:#fff"></span></span></div>`,
    )
    .join('')
  return `<div class="stack" style="display:flex;min-height:100vh">${sidebarHtml(screen, featureTitles)}
<main style="flex:1;padding:28px;min-width:0"><div style="max-width:680px">
<h1 style="font-size:1.5em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin:6px 0 24px">${escapeHtml(screen.description ?? 'Manage your preferences.')}</p>
<section class="card">${rows}<div style="padding-top:18px"><button type="button" class="btn">Save changes</button></div></section>
</div></main></div>`
}

function landingBody(input: ScreenDocumentInput): string {
  const { screen, featureTitles } = input
  const cards = featureTitles
    .slice(0, 3)
    .map(
      (title) =>
        `<section class="card"><h3 style="margin-bottom:8px">${escapeHtml(truncate(title, 40))}</h3><p class="muted" style="font-size:.9em">Built for ${escapeHtml(truncate(screen.name.toLowerCase(), 32))} workflows.</p></section>`,
    )
    .join('')
  return `<main>
<header style="display:flex;justify-content:space-between;align-items:center;padding:18px 32px;border-bottom:1px solid var(--line)">
<strong>${escapeHtml(truncate(screen.name, 32))}</strong>
<nav style="display:flex;gap:18px;align-items:center"><a href="#" onclick="return false" style="color:var(--ink);text-decoration:none">Product</a><a href="#" onclick="return false" style="color:var(--ink);text-decoration:none">Pricing</a><button type="button" class="btn">Get started</button></nav></header>
<section style="text-align:center;padding:72px 24px 48px;max-width:760px;margin:0 auto">
<p class="chip" style="margin-bottom:18px">${escapeHtml(screen.screenType)}</p>
<h1 style="font-size:2.4em;line-height:1.15">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin:16px auto 28px;max-width:560px">${escapeHtml(screen.description ?? 'A focused workspace for your team.')}</p>
<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap"><button type="button" class="btn">Get started</button><button type="button" class="btn secondary">Learn more</button></div>
</section>
${cards ? `<section class="grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;max-width:1000px;margin:0 auto;padding:0 24px 64px">${cards}</section>` : ''}
</main>`
}

function customBody(input: ScreenDocumentInput): string {
  const { screen, criteriaTitles, featureTitles } = input
  const items = criteriaTitles.slice(0, 6)
  const list =
    items.length > 0
      ? `<ul style="list-style:none">${items.map((c) => `<li style="padding:8px 0;border-bottom:1px solid var(--line)">✓&nbsp; ${escapeHtml(truncate(c, 80))}</li>`).join('')}</ul>`
      : `<p class="muted">${escapeHtml(screen.description ?? 'Content for this screen.')}</p>`
  return `<main style="padding:36px;max-width:820px">
<h1 style="font-size:1.7em">${escapeHtml(screen.name)}</h1>
<p class="muted" style="margin:10px 0 24px">${escapeHtml(screen.description ?? 'Application screen.')}</p>
${featureTitles.length > 1 ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:22px">${featureTitles.map((t) => `<span class="chip">${escapeHtml(truncate(t, 34))}</span>`).join('')}</div>` : ''}
<section class="card">${list}</section>
<div style="margin-top:22px"><button type="button" class="btn">Continue</button></div>
</main>`
}

/**
 * Archetypes whose canvas frame shows the full document height instead
 * of the device viewport height (R38.35.1 §9). Dashboard and auth are
 * intentionally viewport-constrained app-shell screens and keep the
 * device viewport height.
 */
export const FULL_PAGE_ARCHETYPES: Record<ScreenArchetype, boolean> = {
  landing: true,
  list: true,
  detail: true,
  form: true,
  settings: true,
  custom: true,
  dashboard: false,
  auth: false,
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
  const titles = [input.screen.name, ...input.featureTitles.filter((t) => t !== input.screen.name)]
  return Math.min(6, titles.length)
}

/** Sidebar block height when the shell stacks vertically (≤640px). */
function stackedSidebarHeight(input: ScreenDocumentInput): number {
  return 40 + 42 + sidebarItemCount(input) * 37
}

/**
 * Trusted full-page height model (R38.35.1 §10): a deterministic block
 * layout estimate derived from the same structured input the builder
 * renders — NOT a measurement. It mirrors each body builder's paddings,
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
  const { screen, featureTitles, criteriaTitles } = input
  const fontPx = documentFontPx(input)
  const line = fontPx * 1.5
  const stacked = width <= 640
  const mainWidth = stacked ? width : width - 240
  const contentWidth = Math.max(120, mainWidth - 56)
  const sidebar = stacked ? stackedSidebarHeight(input) : 0
  let main = 0

  switch (archetype) {
    case 'form': {
      const labels = (criteriaTitles.length > 0 ? criteriaTitles : featureTitles)
        .slice(0, 5)
        .map((t) => truncate(t, 48))
      const fields = labels.length > 0 ? labels : ['Name', 'Email', 'Notes']
      const description = screen.description ?? 'Fill in the details below.'
      const header =
        36 + 6 + textLines(description, Math.min(contentWidth, 640), fontPx) * line + 24
      const fieldsHeight = fields.reduce((sum, _label, i) => {
        const control = i === fields.length - 1 && fields.length > 2 ? 94 : 46
        return sum + 27 + control + 16
      }, 0)
      main = 56 + header + 40 + fieldsHeight + 52
      break
    }
    case 'list': {
      const labels = (criteriaTitles.length > 0 ? criteriaTitles : featureTitles).slice(0, 8)
      const items = labels.length > 0 ? labels : [screen.name]
      const description = screen.description ?? 'All records in one place.'
      const header = 36 + 4 + textLines(description, contentWidth, fontPx) * line
      const tableWidth = Math.max(120, contentWidth - 8)
      const itemCol = (tableWidth - 40) * 0.45
      const collectionCol = (tableWidth - 40) * 0.3
      const rowsHeight = items.reduce((sum, label) => {
        const lines = Math.max(
          textLines(truncate(label, 60), itemCol, fontPx * 0.9),
          textLines(screen.name, collectionCol, fontPx * 0.9),
          1,
        )
        return sum + 20 + lines * fontPx * 0.9 * 1.5
      }, 0)
      main = 56 + header + 22 + 16 + 41 + rowsHeight
      break
    }
    case 'detail': {
      const facts = criteriaTitles.slice(0, 6)
      const factLines = (text: string) => textLines(text, Math.max(120, contentWidth - 70), fontPx)
      const factsHeight =
        facts.length > 0
          ? facts.reduce((sum, fact) => sum + 16 + factLines(truncate(fact, 80)) * line, 0)
          : 16 + factLines(screen.description ?? 'Details for this item.') * line
      const chipText = featureTitles
        .slice(0, 5)
        .map((t) => truncate(t, 32).length + 4)
        .reduce((a, b) => a + b, 0)
      const chipsHeight =
        featureTitles.length > 1
          ? 18 + Math.max(1, Math.ceil(chipText / Math.max(6, contentWidth / (fontPx * 0.52)))) * 30
          : 0
      const description = screen.description ?? 'Everything about this item.'
      main =
        56 +
        29 +
        textLines(screen.name, contentWidth, fontPx * 1.6) * fontPx * 1.6 * 1.5 +
        8 +
        textLines(description, Math.min(contentWidth, 640), fontPx) * line +
        22 +
        68 +
        40 +
        31 +
        factsHeight +
        chipsHeight
      break
    }
    case 'settings': {
      const labels = [...featureTitles.filter((t) => t !== screen.name), ...criteriaTitles].slice(
        0,
        6,
      )
      const rows = labels.length > 0 ? labels : [screen.name]
      const description = screen.description ?? 'Manage your preferences.'
      const header =
        36 + 6 + textLines(description, Math.min(contentWidth, 680), fontPx) * line + 24
      const rowsHeight = rows.reduce(
        (sum, label) =>
          sum +
          28 +
          textLines(truncate(label, 56), Math.max(120, contentWidth - 100), fontPx) * line +
          21,
        0,
      )
      main = 56 + header + 40 + rowsHeight + 62
      break
    }
    case 'landing': {
      const cards = featureTitles.slice(0, 3)
      const description = screen.description ?? 'A focused workspace for your team.'
      const hero =
        120 +
        46 +
        textLines(screen.name, Math.min(Math.max(120, width - 48), 760), fontPx * 2.4) *
          fontPx *
          2.4 *
          1.15 +
        16 +
        textLines(description, Math.min(Math.max(120, width - 48), 560), fontPx) * line +
        28 +
        44
      let cardsHeight = 0
      if (cards.length > 0) {
        const cardWidth = stacked
          ? Math.max(120, width - 48)
          : Math.max(120, (Math.min(width, 1000) - 48 - 32) / 3)
        const cardTexts = cards.map(
          (title) =>
            40 +
            32 +
            textLines(truncate(title, 40), Math.max(80, cardWidth - 40), fontPx) * line +
            8 +
            textLines(
              `Built for ${truncate(screen.name.toLowerCase(), 32)} workflows.`,
              Math.max(80, cardWidth - 40),
              fontPx * 0.9,
            ) *
              fontPx *
              0.9 *
              1.5,
        )
        const cardHeight = Math.max(...cardTexts)
        const rows = stacked ? cards.length : 1
        cardsHeight = rows * cardHeight + (rows - 1) * 16 + 64
      }
      main = 74 + hero + cardsHeight
      break
    }
    case 'custom': {
      const items = criteriaTitles.slice(0, 6)
      const avail = Math.max(120, Math.min(width, 820) - 72)
      const description = screen.description ?? 'Application screen.'
      const chipText = featureTitles
        .map((t) => truncate(t, 34).length + 4)
        .reduce((a, b) => a + b, 0)
      const chipsHeight =
        featureTitles.length > 1
          ? Math.max(1, Math.ceil(chipText / Math.max(6, avail / (fontPx * 0.52)))) * 30 + 22
          : 0
      const listHeight =
        items.length > 0
          ? items.reduce(
              (sum, item) => sum + 16 + textLines(truncate(item, 80), avail - 40, fontPx) * line,
              0,
            )
          : textLines(description, avail - 40, fontPx) * line
      main =
        72 +
        textLines(screen.name, avail, fontPx * 1.7) * fontPx * 1.7 * 1.5 +
        10 +
        textLines(description, avail, fontPx) * line +
        24 +
        chipsHeight +
        40 +
        listHeight +
        66
      break
    }
    default:
      // App-shell archetypes (dashboard/auth) are viewport-constrained;
      // their meta height is never used for display (see policy below).
      return DESIGN_DEVICE_VIEWPORTS[deviceForViewport({ width, height: 0 })].height
  }

  return Math.ceil(main + (archetype === 'landing' ? 0 : sidebar) + 16)
}

/** Archetype marker emitted by the builder on `<body>`; null for foreign HTML. */
export function parseScreenArchetype(html: string): ScreenArchetype | null {
  const match = /data-screen-archetype="([a-z]+)"/.exec(html)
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
 * Actual canvas display size for a frame (R38.35.1 Part B): responsive
 * device width always; document-style screens show their trusted
 * full-page height for that device, app-shell screens keep the device
 * viewport height. Foreign/legacy HTML without trusted meta falls back
 * to the viewport height — never a fabricated measurement.
 */
export function resolveFrameDisplaySize(
  screen: DesignScreen,
  html: string,
): { width: number; height: number } {
  const viewport = resolveScreenViewport(screen)
  const device = screen.device ?? deviceForViewport(viewport)
  const archetype = html ? parseScreenArchetype(html) : null
  const metaHeight =
    archetype && FULL_PAGE_ARCHETYPES[archetype] ? parseDocumentHeightMeta(html, device) : null
  return { width: viewport.width, height: metaHeight ?? viewport.height }
}

const ARCHETYPE_BODY: Record<ScreenArchetype, (input: ScreenDocumentInput) => string> = {
  dashboard: dashboardBody,
  auth: authBody,
  form: formBody,
  list: listBody,
  detail: detailBody,
  settings: settingsBody,
  landing: landingBody,
  custom: customBody,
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
  if (/<head(\s[^>]*)?>/i.test(trimmed)) {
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
