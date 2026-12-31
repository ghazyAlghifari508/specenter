import { z } from 'zod'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectDesignDirection } from '@/schemas/design'

/**
 * S03 — Shared Design Contract.
 *
 * One canonical, project-specific contract resolved **before** any individual
 * screen is generated. Every screen request consumes the same accepted
 * contract, so branding, navigation labels/destinations, the application shell
 * and shared components cannot drift between screens.
 *
 * Why this exists: measuring a real accepted artifact (StudentPocket) showed
 * screens generated independently contradicted each other — one used a
 * sidebar, another a horizontal navbar, another no shell at all, and brands and
 * period labels changed per screen. No amount of per-screen prompt tuning fixes
 * that: the contradiction is *between* calls, not inside one.
 *
 * Design decisions:
 * - The contract is derived deterministically from canonical planning state
 *   (Design Direction + Features Map + AC + platform), never from a free-form
 *   model response, so it is reproducible and revision-stable.
 * - Layout groups (authentication / application / public / mobile) assign each
 *   screen to a shell. Shells are deterministic composition, not per-screen
 *   reinvention.
 * - Screen identities stay stable (slug of the logical key), so a targeted
 *   regeneration keeps its frame and its assigned layout group.
 */

/** One navigation destination every screen in a layout group must agree on. */
export const DesignNavigationItemSchema = z.object({
  /** Stable logical key used for the active state. */
  key: z.string().min(1),
  /** Exact visible label, identical on every screen of the group. */
  label: z.string().min(1),
  /** Logical destination key; `null` is the item's own screen. */
  screenKey: z.string().nullable(),
})
export type DesignNavigationItem = z.infer<typeof DesignNavigationItemSchema>

/**
 * A reusable application shell for a group of screens.
 *
 * `kind` selects the deterministic composition used for the group; screens in
 * one group can never pick a different shell for themselves.
 */
export const DesignLayoutGroupSchema = z.object({
  id: z.string().min(1),
  /** Which deterministic shell this group renders. */
  kind: z.enum(['auth', 'application', 'public', 'mobile-app']),
  /** Human label shown in the manifest/canvas. */
  label: z.string().min(1),
  /** Fixed navigation for every screen in the group. */
  navigation: z.array(DesignNavigationItemSchema),
  /** True when the shell shows the signed-in identity + brand block. */
  hasSidebar: z.boolean(),
  /** True when the shell renders the brand lockup in its own region. */
  hasBrandBlock: z.boolean(),
})
export type DesignLayoutGroup = z.infer<typeof DesignLayoutGroupSchema>

export const DesignContractSchema = z.object({
  /** Stable identity of the contract for one project. */
  projectId: z.string().min(1),
  /** Digest of every meaningful input; a change means the contract must be re-resolved. */
  revision: z.string().min(1),
  brand: z.object({
    name: z.string().min(1),
    /** Short mark glyph rendered inside the brand block. */
    mark: z.string().min(1),
  }),
  colorTokens: z.record(z.string(), z.string()),
  typography: z.object({
    family: z.string().min(1),
    fallback: z.string(),
  }),
  /** Device the product primarily targets. */
  platform: z.enum(['desktop', 'tablet', 'mobile']),
  /** Exactly the icon family every screen may use. */
  iconSystem: z.literal('inline-svg-24-stroke'),
  /** The one shell assigned to each screen, by stable screen key. */
  screenLayouts: z.record(z.string(), z.string()),
  layoutGroups: z.array(DesignLayoutGroupSchema).min(1),
  /** Sample identity and period reused verbatim on every screen that needs them. */
  sampleData: z.object({
    userName: z.string().min(1),
    userRole: z.string().min(1),
    displayPeriod: z.string().min(1),
    currency: z.string().min(1),
  }),
  /** Navigation labels that must never be renamed per screen. */
  navigationVocabulary: z.array(z.string().min(1)),
})
export type DesignContract = z.infer<typeof DesignContractSchema>

/**
 * A screen gets the sign-in or public shell only when the screen itself is one.
 * Criteria are not evidence: "works without sign-up" or "warn about duplicates"
 * would strip the navigation from ordinary application screens.
 */
const AUTH_SCREEN_PATTERN =
  /\b(?:sign[\s-]?(?:in|up)|log[\s-]?in|registration|(?:forgot|reset) password|create (?:an )?account|verify (?:your )?(?:email|account))\b|^register$/i
const AUTH_SCREEN_TYPE_PATTERN = /\b(?:auth|authentication|login|sign[\s-]?(?:in|up))\b/i
const PUBLIC_SCREEN_PATTERN =
  /\b(?:landing|marketing)\b|^(?:home\s*page|pricing|about(?: us)?|contact(?: us)?|faq|blog)$/i

/** Screens reached from another screen, so they are not tab bar destinations. */
const NESTED_SCREEN_TYPE_PATTERN = /\b(?:form|detail|editor|wizard|modal|dialog)\b/i
/** A phone tab bar stays readable up to five destinations. */
const MAX_TAB_DESTINATIONS = 5

export interface ResolveDesignContractInput {
  projectId: string
  projectName: string
  direction: ProjectDesignDirection
  canvas: ProjectFeatureCanvasState
  platform: 'desktop' | 'tablet' | 'mobile'
  /** Planned screens in manifest order. */
  screens: readonly { key: string; name: string; screenType: string }[]
}

function brandMark(name: string): string {
  const word = name.trim().split(/\s+/)[0] ?? ''
  const letter = word.replace(/[^A-Za-z0-9]/g, '').charAt(0)
  return (letter || 'S').toUpperCase()
}

/** Deterministic, bounded sample identity; never a per-screen invention. */
function sampleIdentity(direction: ProjectDesignDirection) {
  return {
    userName: 'Alex Morgan',
    userRole: 'Account owner',
    displayPeriod: 'March 2026',
    currency: direction.colorPalette.primary ? '$' : '$',
  }
}

function screenKind(screen: {
  name: string
  screenType: string
}): 'auth' | 'public' | 'application' {
  if (AUTH_SCREEN_PATTERN.test(screen.name) || AUTH_SCREEN_TYPE_PATTERN.test(screen.screenType)) {
    return 'auth'
  }
  if (PUBLIC_SCREEN_PATTERN.test(screen.name)) return 'public'
  return 'application'
}

/**
 * Resolves the canonical contract for a project.
 *
 * Called once per generation (and once per targeted regeneration) from the same
 * canonical sources, so two screens generated in different calls receive
 * byte-identical shared context.
 */
export function resolveDesignContract(input: ResolveDesignContractInput): DesignContract {
  const screenMeta = input.screens.map((screen) => ({ ...screen, kind: screenKind(screen) }))

  const hasAuth = screenMeta.some((screen) => screen.kind === 'auth')
  const applicationScreens = screenMeta.filter((screen) => screen.kind === 'application')
  const mobile = input.platform === 'mobile'

  const groups: DesignLayoutGroup[] = []
  const screenLayouts: Record<string, string> = {}

  if (hasAuth) {
    groups.push({
      id: 'layout-auth',
      kind: 'auth',
      label: 'Authentication',
      navigation: [],
      hasSidebar: false,
      hasBrandBlock: true,
    })
    for (const screen of screenMeta.filter((item) => item.kind === 'auth')) {
      screenLayouts[screen.key] = 'layout-auth'
    }
  }

  if (applicationScreens.length > 0) {
    const id = mobile ? 'layout-mobile-app' : 'layout-application'
    // One navigation list for the whole group: identical labels, ordering and
    // destinations on every screen. Previously each screen invented its own.
    const topLevel = applicationScreens.filter(
      (screen) => !NESTED_SCREEN_TYPE_PATTERN.test(screen.screenType),
    )
    const destinations = mobile
      ? (topLevel.length > 0 ? topLevel : applicationScreens).slice(0, MAX_TAB_DESTINATIONS)
      : applicationScreens
    const navigation: DesignNavigationItem[] = destinations.map((screen) => ({
      key: screen.key,
      label: screen.name,
      screenKey: screen.key,
    }))
    groups.push({
      id,
      kind: mobile ? 'mobile-app' : 'application',
      label: mobile ? 'Mobile application' : 'Application',
      navigation,
      hasSidebar: !mobile,
      hasBrandBlock: true,
    })
    for (const screen of applicationScreens) {
      screenLayouts[screen.key] = id
    }
  }

  const publicScreens = screenMeta.filter((screen) => screen.kind === 'public')
  if (publicScreens.length > 0) {
    groups.push({
      id: 'layout-public',
      kind: 'public',
      label: 'Public website',
      navigation: publicScreens.map((screen) => ({
        key: screen.key,
        label: screen.name,
        screenKey: screen.key,
      })),
      hasSidebar: false,
      hasBrandBlock: true,
    })
    for (const screen of publicScreens) {
      screenLayouts[screen.key] = 'layout-public'
    }
  }

  // A manifest with only classification fallbacks still needs one group.
  if (groups.length === 0) {
    groups.push({
      id: 'layout-application',
      kind: 'application',
      label: 'Application',
      navigation: [],
      hasSidebar: true,
      hasBrandBlock: true,
    })
    for (const screen of screenMeta) {
      screenLayouts[screen.key] = 'layout-application'
    }
  }

  const navigationVocabulary = [
    ...new Set(groups.flatMap((group) => group.navigation.map((item) => item.label))),
  ]

  return DesignContractSchema.parse({
    projectId: input.projectId,
    revision: designContractRevision({
      projectId: input.projectId,
      projectName: input.projectName,
      direction: input.direction,
      screens: screenMeta.map((screen) => ({
        key: screen.key,
        name: screen.name,
        kind: screen.kind,
      })),
      platform: input.platform,
    }),
    brand: {
      name: input.projectName.trim() || 'Product',
      mark: brandMark(input.projectName),
    },
    colorTokens: {
      primary: input.direction.colorPalette.primary,
      background: input.direction.colorPalette.background,
      surface: input.direction.colorPalette.surface,
      onSurface: input.direction.colorPalette.onSurface,
      ...input.direction.tokens,
    },
    typography: {
      family: input.direction.typography.primary,
      fallback: input.direction.typography.fallback,
    },
    platform: input.platform,
    iconSystem: 'inline-svg-24-stroke',
    screenLayouts,
    layoutGroups: groups,
    sampleData: sampleIdentity(input.direction),
    navigationVocabulary,
  })
}

/** Stable digest of the meaningful contract inputs (no timestamps). */
export function designContractRevision(input: {
  projectId: string
  projectName: string
  direction: ProjectDesignDirection
  screens: readonly { key: string; name: string; kind: string }[]
  platform: string
}): string {
  const meaningful = JSON.stringify({
    projectId: input.projectId,
    projectName: input.projectName,
    directionId: input.direction.id,
    preset: input.direction.designSystemPreset,
    typography: input.direction.typography,
    palette: input.direction.colorPalette,
    tokens: input.direction.tokens,
    tokensOrder: Object.keys(input.direction.tokens).sort(),
    screens: input.screens,
    platform: input.platform,
  })
  // FNV-1a 32-bit: small, deterministic, dependency-free, revision-comparable.
  let hash = 0x811c9dc5
  for (let index = 0; index < meaningful.length; index += 1) {
    hash ^= meaningful.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return `dc_${hash.toString(16).padStart(8, '0')}`
}

/** Resolves the layout group assigned to a screen key, or the first group. */
export function layoutGroupForScreen(
  contract: DesignContract,
  screenKey: string,
): DesignLayoutGroup {
  const id = contract.screenLayouts[screenKey]
  const found = contract.layoutGroups.find((group) => group.id === id)
  if (found) return found
  const fallback = contract.layoutGroups[0]
  if (!fallback) {
    throw new Error('Design contract has no layout group')
  }
  return fallback
}

/**
 * Deterministic shell chrome rendered for a layout group.
 *
 * Individual screens receive this markup as fixed furniture and generate only
 * their own content region, so the shell can never diverge between screens.
 * The markup deliberately contains no per-screen text besides the shared
 * contract values.
 */
export function layoutShellMarkup(options: {
  contract: DesignContract
  group: DesignLayoutGroup
  activeScreenKey: string
}): {
  /** Shell markup preceding the screen's own content region. */
  before: string
  /** Shell markup following it. */
  after: string
} {
  const { contract, group, activeScreenKey } = options
  const brand = `<div class="sp-shell-brand"><span class="sp-shell-mark" aria-hidden="true">${contract.brand.mark}</span><span class="sp-shell-name">${escapeHtml(contract.brand.name)}</span></div>`
  const navItems = group.navigation
    .map((item) => {
      const active = item.key === activeScreenKey ? ' aria-current="page"' : ''
      return `<a href="#"${active}>${escapeHtml(item.label)}</a>`
    })
    .join('')

  if (group.kind === 'auth') {
    return {
      before: `<main class="sp-shell-auth">${brand}`,
      after: `</main>`,
    }
  }
  if (group.kind === 'public') {
    return {
      before: `<header class="sp-shell-public-header">${brand}</header><main class="sp-shell-public">`,
      after: `</main>`,
    }
  }
  if (group.kind === 'mobile-app') {
    return {
      before: `<main class="sp-shell-mobile"><header class="sp-shell-mobile-header">${brand}</header><div class="sp-shell-content">`,
      after: `</div><nav class="sp-shell-tabbar" aria-label="Main navigation">${navItems}</nav></main>`,
    }
  }
  return {
    before: `<div class="sp-shell"><aside class="sp-shell-sidebar">${brand}<nav aria-label="Main navigation">${navItems}</nav><div class="sp-shell-user">${escapeHtml(contract.sampleData.userName)}</div></aside><main class="sp-shell-main">`,
    after: `</main></div>`,
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
}

/**
 * CSS for the deterministic shell. Screens may add their own content styles but
 * cannot restyle the shell geometry, so grouping stays visually consistent.
 */
export function layoutShellCss(contract: DesignContract, group: DesignLayoutGroup): string {
  const base = `
    :root{--sp-primary:${contract.colorTokens.primary ?? '#2563eb'};--sp-bg:${contract.colorTokens.background ?? '#ffffff'};--sp-surface:${contract.colorTokens.surface ?? '#ffffff'};--sp-on-surface:${contract.colorTokens.onSurface ?? '#111827'};}
    body{font-family:'${contract.typography.family}',${contract.typography.fallback || 'system-ui'};background:var(--sp-bg);color:var(--sp-on-surface);margin:0;}
    .sp-shell-brand{display:flex;align-items:center;gap:.6rem;font-weight:600}
    .sp-shell-mark{display:inline-flex;align-items:center;justify-content:center;width:2rem;height:2rem;border-radius:.5rem;background:var(--sp-primary);color:#fff;font-size:.9rem}
  `
  if (group.kind === 'auth') {
    return `${base}
      .sp-shell-auth{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.5rem;padding:2rem}
      .sp-shell-auth-inner{width:100%;max-width:26rem;background:var(--sp-surface);border-radius:.75rem;padding:2rem}
    `
  }
  if (group.kind === 'public') {
    return `${base}
      .sp-shell-public-header{display:flex;align-items:center;height:4rem;padding:0 2rem;border-bottom:1px solid rgba(0,0,0,.08)}
      .sp-shell-public{max-width:72rem;margin:0 auto;padding:2rem}
    `
  }
  if (group.kind === 'mobile-app') {
    return `${base}
      .sp-shell-mobile{min-height:100vh;display:flex;flex-direction:column}
      .sp-shell-mobile-header{display:flex;align-items:center;height:3.5rem;padding:0 1rem;border-bottom:1px solid rgba(0,0,0,.08)}
      .sp-shell-content{flex:1;padding:1rem}
      .sp-shell-tabbar{position:sticky;bottom:0;z-index:10;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);background:var(--sp-surface);border-top:1px solid rgba(0,0,0,.08)}
      .sp-shell-tabbar a{padding:.75rem .5rem;text-align:center;font-size:.75rem;color:inherit;text-decoration:none}
      .sp-shell-tabbar a[aria-current="page"]{color:var(--sp-primary);font-weight:600}
    `
  }
  return `${base}
    .sp-shell{display:grid;grid-template-columns:16rem minmax(0,1fr);min-height:100vh}
    .sp-shell-sidebar{display:flex;flex-direction:column;gap:1.5rem;padding:1.25rem;background:var(--sp-surface);border-right:1px solid rgba(0,0,0,.08)}
    .sp-shell-sidebar nav{display:flex;flex-direction:column;gap:.25rem}
    .sp-shell-sidebar nav a{padding:.5rem .75rem;border-radius:.5rem;color:inherit;text-decoration:none;font-size:.875rem}
    .sp-shell-sidebar nav a[aria-current="page"]{background:color-mix(in srgb,var(--sp-primary) 12%,transparent);color:var(--sp-primary);font-weight:600}
    .sp-shell-user{margin-top:auto;font-size:.8125rem;opacity:.75}
    .sp-shell-main{padding:2rem;min-width:0}
    @media (max-width:48rem){
      .sp-shell{grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr}
      .sp-shell-sidebar{flex-direction:row;align-items:center;gap:.75rem;padding:.75rem 1rem;border-right:0;border-bottom:1px solid rgba(0,0,0,.08);overflow-x:auto}
      .sp-shell-sidebar nav{flex-direction:row;gap:.25rem}
      .sp-shell-sidebar nav a{padding:.4rem .6rem;white-space:nowrap}
      .sp-shell-user{display:none}
      .sp-shell-main{padding:1rem}
    }
  `
}
