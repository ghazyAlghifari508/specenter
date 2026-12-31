// @vitest-environment node
/**
 * S03 — Shared design contract, layout shells and layered screen completeness.
 *
 * The accepted StudentPocket artifact proved that screens generated
 * independently contradicted each other: one used a sidebar, another a
 * horizontal navbar, another no shell, and brand/navigation labels changed per
 * screen. These tests protect the contract that prevents that drift and the
 * completeness rule that rejects a shell-only screen.
 */
import { describe, expect, it } from 'vitest'
import {
  designContractRevision,
  layoutGroupForScreen,
  layoutShellCss,
  layoutShellMarkup,
  resolveDesignContract,
  type DesignContract,
} from '@/features/design/domain/design-contract'
import type { ProjectFeatureCanvasState } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectDesignDirection } from '@/schemas/design'
import {
  repairGeneratedApplicationScreenHtml,
  validateScreenCompleteness,
} from '@/server/ai/design-generation'
import type { DesignLayoutGroup } from '@/features/design/domain/design-contract'

const direction: ProjectDesignDirection = {
  id: 'direction_1',
  source: 'deterministic-default',
  designSystemPreset: 'product-default',
  websiteTemplate: null,
  typography: { primary: 'Inter', fallback: 'sans-serif' },
  colorPalette: {
    primary: '#0f766e',
    background: '#f8fafc',
    surface: '#ffffff',
    onSurface: '#17302b',
  },
  tokens: { radius: '8px' },
  guidelines: [],
}

function canvas(): ProjectFeatureCanvasState {
  return {
    projectId: 'proj_studentpocket',
    nodes: [],
    positions: {},
    scopeExclusions: [],
    collapsedIds: [],
    hasInitialLayout: true,
    layoutVersion: 1,
    hierarchyRevision: 'hier_1',
    discoveryRevision: 'disc_1',
    stackRevision: 'stack_1',
    updatedAt: '2026-01-01T00:00:00.000Z',
  } as ProjectFeatureCanvasState
}

const studentPocketScreens = [
  { key: 'sign-in', name: 'Sign In', screenType: 'form' },
  { key: 'financial-summary', name: 'Financial Summary', screenType: 'dashboard' },
  { key: 'transaction-history', name: 'Transaction History', screenType: 'list' },
  { key: 'spending-report', name: 'Spending Report & Export', screenType: 'report' },
]

function contractFor(): DesignContract {
  return resolveDesignContract({
    projectId: 'proj_studentpocket',
    projectName: 'StudentPocket',
    direction,
    canvas: canvas(),
    platform: 'desktop',
    screens: studentPocketScreens,
  })
}

describe('shared design contract', () => {
  it('assigns every application screen to the same layout group with one navigation list', () => {
    const contract = contractFor()

    const appGroup = contract.layoutGroups.find((group) => group.kind === 'application')!
    expect(appGroup).toBeDefined()
    for (const key of ['financial-summary', 'transaction-history', 'spending-report']) {
      expect(layoutGroupForScreen(contract, key).id).toBe(appGroup.id)
    }

    // The one navigation list every application screen must use verbatim.
    expect(appGroup.navigation.map((item) => item.label)).toEqual([
      'Financial Summary',
      'Transaction History',
      'Spending Report & Export',
    ])
    expect(contract.navigationVocabulary).toEqual([
      'Financial Summary',
      'Transaction History',
      'Spending Report & Export',
    ])
  })

  it('separates authentication screens into their own shell group', () => {
    const contract = contractFor()
    const authGroup = contract.layoutGroups.find((group) => group.kind === 'auth')!
    expect(authGroup.hasSidebar).toBe(false)
    expect(authGroup.navigation).toEqual([])
    expect(layoutGroupForScreen(contract, 'sign-in').id).toBe(authGroup.id)
  })

  it('renders the same deterministic shell markup for two screens in one group', () => {
    const contract = contractFor()
    const group = layoutGroupForScreen(contract, 'financial-summary')

    const first = layoutShellMarkup({
      contract,
      group,
      activeScreenKey: 'financial-summary',
    })
    const second = layoutShellMarkup({
      contract,
      group,
      activeScreenKey: 'transaction-history',
    })

    // Same brand, same sidebar, same navigation labels/order in both.
    expect(first.before).toContain(contract.brand.name)
    expect(second.before).toContain(contract.brand.name)
    expect(first.before).toContain('<nav aria-label="Main navigation">')
    expect(second.before).toContain('<nav aria-label="Main navigation">')
    // Labels are HTML-escaped in markup; the same three destinations appear in
    // the same order on both screens.
    for (const label of [
      'Financial Summary',
      'Transaction History',
      'Spending Report &amp; Export',
    ]) {
      expect(first.before).toContain(label)
      expect(second.before).toContain(label)
    }
    // The active navigation state is the only per-screen difference.
    expect(first.before).toContain('Financial Summary</a>')
    expect(second.before).not.toBe(first.before)
    expect(first.after).toBe(second.after)
  })

  it('carries one sample identity and period shared by every screen', () => {
    const contract = contractFor()
    expect(contract.sampleData.userName.length).toBeGreaterThan(0)
    expect(contract.sampleData.displayPeriod).toMatch(/2026/)
    // Every screen prompt reads the same contract object, so identity cannot drift.
    expect(contract.sampleData).toEqual(contractFor().sampleData)
  })

  it('keeps the contract revision stable for the same inputs and changes when they change', () => {
    const first = contractFor()
    const second = contractFor()
    expect(first.revision).toBe(second.revision)
    expect(first.revision).toBe(
      designContractRevision({
        projectId: 'proj_studentpocket',
        projectName: 'StudentPocket',
        direction,
        screens: [
          { key: 'sign-in', name: 'Sign In', kind: 'auth' },
          { key: 'financial-summary', name: 'Financial Summary', kind: 'application' },
          { key: 'transaction-history', name: 'Transaction History', kind: 'application' },
          { key: 'spending-report', name: 'Spending Report & Export', kind: 'application' },
        ],
        platform: 'desktop',
      }),
    )

    // Changing the design direction changes the contract revision.
    const changedDirection = resolveDesignContract({
      projectId: 'proj_studentpocket',
      projectName: 'StudentPocket',
      direction: {
        ...direction,
        colorPalette: { ...direction.colorPalette, primary: '#1d4ed8' },
      },
      canvas: canvas(),
      platform: 'desktop',
      screens: studentPocketScreens,
    })
    expect(changedDirection.revision).not.toBe(first.revision)

    // Changing the target platform changes the contract revision too.
    const mobile = resolveDesignContract({
      projectId: 'proj_studentpocket',
      projectName: 'StudentPocket',
      direction,
      canvas: canvas(),
      platform: 'mobile',
      screens: studentPocketScreens,
    })
    expect(mobile.revision).not.toBe(first.revision)
  })

  it('uses a mobile shell when the product targets mobile', () => {
    const contract = resolveDesignContract({
      projectId: 'proj_mobile',
      projectName: 'Habit Loop',
      direction,
      canvas: canvas(),
      platform: 'mobile',
      screens: [
        { key: 'today', name: 'Today', screenType: 'list' },
        { key: 'settings', name: 'Settings', screenType: 'settings' },
      ],
    })
    const group = contract.layoutGroups[0]!
    expect(group.kind).toBe('mobile-app')
    expect(group.hasSidebar).toBe(false)
    expect(layoutShellMarkup({ contract, group, activeScreenKey: 'today' }).after).toContain(
      'sp-shell-tabbar',
    )
  })
})

describe('mobile navigation', () => {
  const contract = resolveDesignContract({
    projectId: 'proj_ledger',
    projectName: 'Pocket Ledger',
    direction,
    canvas: canvas(),
    platform: 'mobile',
    screens: [
      { key: 'transactions', name: 'Transactions', screenType: 'list' },
      { key: 'record', name: 'Record Transaction', screenType: 'form' },
      { key: 'detail', name: 'Transaction Details', screenType: 'detail' },
      { key: 'budgets', name: 'Budgets', screenType: 'dashboard' },
      { key: 'summary', name: 'Monthly Summary', screenType: 'report' },
      { key: 'settings', name: 'Settings & Backup', screenType: 'settings' },
      { key: 'categories', name: 'Contact Details and Public Categories', screenType: 'list' },
      { key: 'rules', name: 'Rules', screenType: 'list' },
    ],
  })

  it('keeps every application screen in the app shell', () => {
    expect(contract.layoutGroups.map((group) => group.kind)).toEqual(['mobile-app'])
  })

  it('offers at most five top-level destinations', () => {
    expect(contract.layoutGroups[0]!.navigation.map((item) => item.label)).toEqual([
      'Transactions',
      'Budgets',
      'Monthly Summary',
      'Settings & Backup',
      'Contact Details and Public Categories',
    ])
  })

  it('keeps the tab bar on screen while the content scrolls', () => {
    expect(layoutShellCss(contract, contract.layoutGroups[0]!)).toMatch(
      /\.sp-shell-tabbar\{[^}]*position:sticky;bottom:0/,
    )
  })
})

describe('layered screen completeness', () => {
  const application: DesignLayoutGroup = {
    id: 'layout-application',
    kind: 'application',
    label: 'Application',
    navigation: [],
    hasSidebar: true,
    hasBrandBlock: true,
  }

  function documentWith(body: string): string {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Screen</title><style>body{margin:0}</style></head><body>${body}</body></html>`
  }

  it('rejects a syntactically valid document that is only a shell with an empty content region', () => {
    const shellOnly = documentWith(
      `<div class="sp-shell"><aside><div class="sp-shell-brand"><span>S</span>StudentPocket</div><nav aria-label="Main navigation"><a href="#">Financial Summary</a><a href="#">Transaction History</a></nav></aside><main></main></div>`,
    )
    const result = validateScreenCompleteness(shellOnly, application)
    expect(result.ok).toBe(false)
  })

  it('rejects empty content containers without readable content even when no navigation is present', () => {
    // A <main> or <section> element alone is not content: an accidental blank
    // screen must fail regardless of the layout group's navigation rule.
    const emptyContainers = documentWith(
      `<div class="sp-shell"><aside><div class="sp-shell-brand">StudentPocket</div></aside><main><section></section><article></article></main></div>`,
    )
    const result = validateScreenCompleteness(emptyContainers, {
      ...application,
      kind: 'public',
      hasSidebar: false,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toMatch(/no content region/i)
  })

  it('accepts a screen with a real content region', () => {
    // The screen owns only its content; the shell (brand, sidebar, navigation)
    // is composed afterwards by the contract, never by the model.
    const screen = documentWith(
      `<main><section aria-label="Summary"><h2>March overview</h2><p>Income and spending for the current period.</p><table><tr><td>Rent</td><td>$420</td></tr></table></section></main>`,
    )
    expect(validateScreenCompleteness(screen, application).ok).toBe(true)
  })

  it('rejects a screen that re-invents the shell instead of emitting its own content', () => {
    const screenWithOwnShell = documentWith(
      `<div class="sp-shell"><aside><div class="sp-shell-brand">StudentPocket</div><nav aria-label="Main navigation"><a href="#">Financial Summary</a><a href="#">Transaction History</a></nav></aside><main></main></div>`,
    )
    expect(validateScreenCompleteness(screenWithOwnShell, application).ok).toBe(false)
  })

  it('accepts a deliberate empty-state screen that still has real guidance and an action', () => {
    const emptyState = documentWith(
      `<main><section><h2>No transactions yet</h2><p>Record your first expense to see it here.</p><button type="button">Add transaction</button></section></main>`,
    )
    expect(validateScreenCompleteness(emptyState, application).ok).toBe(true)
  })

  it('rejects a screen that invents its own application navigation inside the content region', () => {
    const duplicatedNav = documentWith(
      `<main><nav aria-label="Secondary navigation"><a href="#">Settings</a></nav><section><h2>Summary</h2><p>Income and spending for the period.</p></section></main>`,
    )
    const result = validateScreenCompleteness(duplicatedNav, application)
    expect(result.ok).toBe(false)
  })

  it('extracts the content region when generated HTML re-creates the application shell', () => {
    const generatedShell = documentWith(
      `<div class="sp-shell sp-shell-with-sidebar"><aside class="sp-shell-sidebar"><div class="sp-shell-brand">Support Desk</div><nav aria-label="Main navigation"><a href="#">Tickets</a><a href="#">Customers</a></nav></aside><main class="sp-shell-content"><section><h2>Ticket queue</h2><p>Open support tickets waiting for assignment and first response.</p><table><tr><td>Reset password</td><td>High</td></tr></table></section></main></div>`,
    )
    const repaired = repairGeneratedApplicationScreenHtml(generatedShell)
    expect(repaired).not.toMatch(/<nav\b|<aside\b|class\s*=\s*["'][^"']*sp-shell/i)
    expect(repaired).toContain('Ticket queue')
    expect(repaired).toContain('Reset password')
    expect(validateScreenCompleteness(repaired, application).ok).toBe(true)
  })

  it('preserves content-level navigation and supporting panels as inert containers', () => {
    const contentRegions = documentWith(
      `<main><nav aria-label="Queue views"><a href="#">Open tickets</a><a href="#">Closed tickets</a></nav><aside aria-label="Filters"><h2>Filters</h2><p>Filter by priority and assigned agent.</p></aside><section><h2>Ticket queue</h2><p>Open support tickets waiting for assignment and first response.</p></section></main>`,
    )
    const repaired = repairGeneratedApplicationScreenHtml(contentRegions)
    expect(repaired).not.toMatch(/<nav\b|<aside\b/)
    expect(repaired).toContain('Open tickets')
    expect(repaired).toContain('Filter by priority')
    expect(repaired).toContain('Ticket queue')
    expect(validateScreenCompleteness(repaired, application).ok).toBe(true)
  })
})

describe('layout shell CSS', () => {
  it('keeps the shell geometry and tokens shared by every screen in a group', () => {
    const contract = contractFor()
    const group = layoutGroupForScreen(contract, 'financial-summary')
    const css = layoutShellCss(contract, group)
    expect(css).toContain('--sp-primary:#0f766e')
    expect(css).toContain('.sp-shell-sidebar')
    expect(css).toContain('grid-template-columns:16rem minmax(0,1fr)')
  })

  it('collapses the application sidebar into a scrollable top bar on narrow viewports', () => {
    const css = layoutShellCss(
      contractFor(),
      layoutGroupForScreen(contractFor(), 'financial-summary'),
    )
    expect(css).toContain('@media (max-width:48rem)')
    expect(css).toContain('grid-template-columns:minmax(0,1fr)')
    expect(css).toContain('.sp-shell-sidebar nav{flex-direction:row')
    expect(css).toContain('white-space:nowrap')
  })
})
