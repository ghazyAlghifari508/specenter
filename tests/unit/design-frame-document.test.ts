import { describe, expect, it } from 'vitest'
import {
  buildScreenHtml,
  detectScreenArchetype,
  escapeHtml,
  estimateDocumentHeight,
  finalizeFrameDocument,
  parseDocumentHeightMeta,
  prepareFrameHtmlForDisplay,
  parseScreenArchetype,
  resolveFrameDisplaySize,
  resolveScreenHtml,
  type ScreenDocumentInput,
} from '@/features/design/domain/frame-document'
import type { DesignScreen, ProjectDesignDirection } from '@/schemas/design'

const NOW = '2026-12-12T10:00:00.000Z'

const direction: ProjectDesignDirection = {
  id: 'direction_test',
  source: 'deterministic-default',
  designSystemPreset: 'web-app-default',
  websiteTemplate: null,
  typography: { primary: 'Fraunces', fallback: 'Georgia, serif' },
  colorPalette: {
    primary: '#7c3aed',
    background: '#fdfbf7',
    surface: '#ffffff',
    onSurface: '#201a17',
  },
  tokens: { radius: '14px', 'font-size-base': '15px' },
  guidelines: [],
}

function screen(overrides: Partial<DesignScreen> = {}): DesignScreen {
  return {
    id: 'screen_test',
    name: 'Dashboard overview',
    featureIds: [],
    acceptanceCriterionIds: [],
    screenType: 'application',
    viewport: { width: 1440, height: 900 },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

function input(overrides: Partial<ScreenDocumentInput> = {}): ScreenDocumentInput {
  return {
    screen: screen(),
    direction,
    featureTitles: [],
    criteriaTitles: [],
    ...overrides,
  }
}
describe('archetype detection', () => {
  const cases: Array<[string, string]> = [
    ['Dashboard overview', 'dashboard'],
    ['Sign in', 'auth'],
    ['Register account', 'auth'],
    ['Add transaction', 'form'],
    ['Transaction history', 'list'],
    ['Account settings', 'settings'],
    ['Landing page', 'landing'],
    ['Profile detail', 'detail'],
    // R38.36.1: the generic `custom` archetype is gone; unmatched
    // structures fall back to the honest `content` composition.
    ['Weekly review board', 'content'],
    ['Product catalog', 'catalog'],
    ['Appointment booking', 'booking'],
    ['My bookings', 'bookings'],
    ['Product management', 'manage'],
    ['Checkout', 'checkout'],
    // R38.36.3 §2: purchase phrasing is a checkout job, not sparse content.
    ['Complete a purchase', 'checkout'],
    ['Purchase history', 'order-status'],
    ['Edit product', 'form'],
  ]

  for (const [name, expected] of cases) {
    it(`classifies "${name}" as ${expected}`, () => {
      expect(detectScreenArchetype({ name })).toBe(expected)
    })
  }
})

describe('buildScreenHtml', () => {
  it('builds a complete document driven by the Design Direction', () => {
    const html = buildScreenHtml(input())
    expect(html).toContain('<!DOCTYPE html>')
    expect(html).toContain('data-screen-archetype="dashboard"')
    expect(html).toContain(direction.colorPalette.primary)
    expect(html).toContain(direction.colorPalette.background)
    expect(html).toContain('Fraunces')
    expect(html).toContain('14px')
    expect(html).toContain('Dashboard overview')
    expect(html).not.toContain('<script')
  })

  it('renders archetype-specific markup', () => {
    const dashboard = buildScreenHtml(input())
    // R38.36.1 §5: the dashboard no longer invents a statistics table;
    // it shows quick actions and recent activity rows instead.
    expect(dashboard).toContain('Recent activity')
    expect(dashboard).not.toContain('<table')

    const auth = buildScreenHtml(input({ screen: screen({ name: 'Sign in' }) }))
    expect(auth).toContain('data-screen-archetype="auth"')
    expect(auth).toContain('type="password"')

    const form = buildScreenHtml(
      input({
        screen: screen({ name: 'Add transaction' }),
        criteriaTitles: ['Amount is required'],
      }),
    )
    expect(form).toContain('data-screen-archetype="form"')
    expect(form).toContain('<form')
    expect(form).toContain('Amount is required')

    const list = buildScreenHtml(input({ screen: screen({ name: 'Transaction history' }) }))
    expect(list).toContain('data-screen-archetype="list"')
    expect(list).toContain('<table')

    const catalog = buildScreenHtml(input({ screen: screen({ name: 'Product catalog' }) }))
    expect(catalog).toContain('data-screen-archetype="catalog"')
    expect(catalog).toContain('Add</button>')
    expect(catalog).not.toContain('Highlights')

    const manage = buildScreenHtml(input({ screen: screen({ name: 'Product management' }) }))
    expect(manage).toContain('data-screen-archetype="manage"')
    expect(manage).toContain('<table')
    expect(manage).not.toContain('>Share<')
    expect(manage).not.toContain('>Archive<')

    // R38.36.3 §2: purchase/checkout, booking, and settings screens must
    // compose their real job content, not a sparse heading + button.
    const purchase = buildScreenHtml(input({ screen: screen({ name: 'Complete a purchase' }) }))
    expect(purchase).toContain('data-screen-archetype="checkout"')
    expect(purchase).toContain('Order summary')
    expect(purchase).toContain('Place order')

    const booking = buildScreenHtml(input({ screen: screen({ name: 'Appointment booking' }) }))
    expect(booking).toContain('data-screen-archetype="booking"')
    expect(booking).toContain('Confirm booking')

    const settings = buildScreenHtml(
      input({
        screen: screen({ name: 'Account settings' }),
        criteriaTitles: ['Email notifications', 'Dark mode'],
      }),
    )
    expect(settings).toContain('data-screen-archetype="settings"')
    expect(settings).toContain('role="switch"')
    expect(settings).toContain('Email notifications')
    expect(settings).toContain('Save changes')
  })

  it('builds canonical screen navigation with stable destination IDs', () => {
    const html = buildScreenHtml(
      input({
        screen: screen({ id: 'screen_overview', name: 'Overview' }),
        navigation: [
          { label: 'Overview', targetScreenId: 'screen_overview' },
          { label: 'Monthly budget', targetScreenId: 'screen_budget' },
        ],
      }),
    )
    expect(html).toContain('href="#" data-prototype-target="screen_overview"')
    expect(html).toContain('href="#" data-prototype-target="screen_budget"')
    expect(html).toContain('aria-current="page"')
    expect(html).not.toContain('onclick=')
    expect(html).not.toContain('<script')
  })

  it('does not fabricate destinations for legacy label-only input', () => {
    const html = buildScreenHtml(
      input({
        screen: screen({ id: 'screen_overview', name: 'Overview' }),
        navigationTitles: ['Overview', 'Legacy action'],
      }),
    )
    expect(html).toContain('data-prototype-disabled="true"')
    expect(html).not.toContain('data-prototype-target=')
    expect(html).not.toContain('onclick=')
  })

  it('links contextual auth screens only when destinations exist', () => {
    const html = buildScreenHtml(
      input({
        screen: screen({ id: 'screen_signin', name: 'Sign in' }),
        navigation: [
          { label: 'Sign in', targetScreenId: 'screen_signin' },
          { label: 'Register', targetScreenId: 'screen_register' },
          { label: 'Forgot password', targetScreenId: 'screen_forgot' },
        ],
      }),
    )
    expect(html).toContain('data-prototype-target="screen_register"')
    expect(html).toContain('data-prototype-target="screen_forgot"')
    expect(html).not.toContain('onsubmit=')
  })

  it('is deterministic for identical input', () => {
    expect(buildScreenHtml(input())).toBe(buildScreenHtml(input()))
  })

  it('escapes interpolated screen metadata', () => {
    const hostile = screen({ id: 'screen_hostile', name: '<script>alert(1)</script>' })
    const html = buildScreenHtml(input({ screen: hostile }))
    expect(html).not.toContain('<script>alert')
    expect(html).toContain('&lt;script&gt;')
    expect(escapeHtml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;')
  })
})

describe('finalizeFrameDocument and resolveScreenHtml', () => {
  it('wraps fragments in a shell with a viewport meta', () => {
    const finalized = finalizeFrameDocument('<main>Hello</main>')
    expect(finalized).toContain('<!DOCTYPE html>')
    expect(finalized).toContain('name="viewport"')
    expect(finalized).toContain('<main>Hello</main>')
  })

  it('injects the viewport meta into full documents that lack one, content verbatim', () => {
    const doc =
      '<!DOCTYPE html>\n<html><head><title>Kept</title></head><body><p>Body kept</p></body></html>'
    const finalized = finalizeFrameDocument(doc)
    expect(finalized).toContain('<title>Kept</title>')
    expect(finalized).toContain('name="viewport"')
    expect(finalized).toContain('<p>Body kept</p>')
  })

  it('returns documents that already have a viewport meta unchanged', () => {
    const doc =
      '<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><p>Same</p></body></html>'
    expect(finalizeFrameDocument(doc)).toBe(doc)
  })

  it('prefers stored html and falls back to the builder only when absent', () => {
    const stored =
      '<!DOCTYPE html>\n<html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main>Stored screen</main></body></html>'
    expect(resolveScreenHtml(input({ screen: screen({ html: stored }) }))).toBe(stored)
    expect(resolveScreenHtml(input())).toBe(buildScreenHtml(input()))
    // A stored fragment still wins over the builder (shell-normalised only).
    const fragment = resolveScreenHtml(input({ screen: screen({ html: '<main>Fragment</main>' }) }))
    expect(fragment).toContain('<main>Fragment</main>')
    expect(fragment).toContain('<!DOCTYPE html>')
  })
})

describe('document height metadata and display size (R38.35.1 Part B)', () => {
  function landingInput(): ScreenDocumentInput {
    return input({
      screen: screen({
        name: 'Acme landing page',
        description: 'Grow faster with calm, focused tooling for every team.',
      }),
      featureTitles: ['Acme landing page', 'Analytics', 'Reports'],
      criteriaTitles: [],
    })
  }

  it('embeds trusted per-device height metas and the archetype marker', () => {
    const html = buildScreenHtml(landingInput())
    expect(parseScreenArchetype(html)).toBe('landing')
    for (const device of ['desktop', 'tablet', 'mobile'] as const) {
      expect(parseDocumentHeightMeta(html, device)).toBeGreaterThan(0)
    }
  })

  it('estimates a taller document at mobile width than at desktop width', () => {
    const doc = landingInput()
    expect(estimateDocumentHeight('landing', doc, 390)).toBeGreaterThan(
      estimateDocumentHeight('landing', doc, 1440),
    )
  })

  it('shows full-page height for document screens and viewport height for app shells', () => {
    const landing = landingInput()
    const landingHtml = buildScreenHtml(landing)
    const landingSize = resolveFrameDisplaySize(landing.screen, landingHtml)
    expect(landingSize.width).toBe(1440)
    expect(landingSize.height).toBe(
      Math.max(900, parseDocumentHeightMeta(landingHtml, 'desktop') ?? 0),
    )

    // Dashboard is an app-shell archetype: viewport height stands even
    // though its document carries height metas too.
    const dashboardHtml = buildScreenHtml(input())
    expect(parseScreenArchetype(dashboardHtml)).toBe('dashboard')
    expect(resolveFrameDisplaySize(screen(), dashboardHtml).height).toBe(900)
  })

  it('device switch updates the actual size without changing the document', () => {
    const landing = landingInput()
    const html = buildScreenHtml(landing)
    const desktop = resolveFrameDisplaySize(screen({ name: 'Acme landing page' }), html)
    const mobile = resolveFrameDisplaySize(
      screen({ name: 'Acme landing page', device: 'mobile' }),
      html,
    )
    expect(mobile.width).toBe(390)
    expect(mobile.height).toBe(Math.max(844, parseDocumentHeightMeta(html, 'mobile') ?? 0))
    expect(mobile.height).not.toBe(desktop.height)
  })

  it('falls back to viewport height for foreign html without trusted meta', () => {
    expect(
      resolveFrameDisplaySize(screen(), '<html><body><p>Foreign</p></body></html>').height,
    ).toBe(900)
    expect(resolveFrameDisplaySize(screen(), '').height).toBe(900)
  })
})

describe('device viewport floor (R38.36.3 §1) and display preparation (§6)', () => {
  function withMetaHeight(html: string, device: string, height: number): string {
    return html.replace(
      new RegExp(`specenter-height-${device}" content="\\d+"`),
      `specenter-height-${device}" content="${height}"`,
    )
  }

  it('never shrinks a desktop frame below the 900px device viewport', () => {
    const html = withMetaHeight(
      buildScreenHtml(input({ screen: screen({ name: 'Landing page' }) })),
      'desktop',
      335,
    )
    expect(parseDocumentHeightMeta(html, 'desktop')).toBe(335)
    expect(resolveFrameDisplaySize(screen({ name: 'Landing page' }), html)).toEqual({
      width: 1440,
      height: 900,
    })
  })

  it('keeps the full trusted height for genuinely long desktop documents', () => {
    const html = withMetaHeight(
      buildScreenHtml(input({ screen: screen({ name: 'Landing page' }) })),
      'desktop',
      1206,
    )
    expect(resolveFrameDisplaySize(screen({ name: 'Landing page' }), html).height).toBe(1206)
  })

  it('floors mobile and tablet frames at their device viewports', () => {
    const built = buildScreenHtml(input({ screen: screen({ name: 'Landing page' }) }))
    const mobile = resolveFrameDisplaySize(
      screen({ name: 'Landing page', device: 'mobile', viewport: { width: 390, height: 844 } }),
      withMetaHeight(built, 'mobile', 300),
    )
    expect(mobile).toEqual({ width: 390, height: 844 })
    const tablet = resolveFrameDisplaySize(
      screen({ name: 'Landing page', device: 'tablet', viewport: { width: 768, height: 1024 } }),
      withMetaHeight(built, 'tablet', 300),
    )
    expect(tablet).toEqual({ width: 768, height: 1024 })
  })

  it('hides scrollbar chrome for display without touching the canonical document', () => {
    const canonical = buildScreenHtml(input({ screen: screen({ name: 'Landing page' }) }))
    // Canonical stored/built HTML carries no display chrome (§6/§8).
    expect(canonical).not.toContain('data-specenter-frame-chrome')

    const prepared = prepareFrameHtmlForDisplay(canonical)
    expect(prepared).toContain('scrollbar-width:none')
    expect(prepared).toContain('::-webkit-scrollbar')
    expect(prepared).toContain('scrollbar-gutter:auto')
    // Only the injected display block is constrained: canonical content
    // CSS elsewhere may legitimately clip illustrations.
    const injectedStyle = prepared.slice(prepared.indexOf('data-specenter-frame-chrome'))
    expect(injectedStyle.slice(0, injectedStyle.indexOf('</style>'))).not.toContain('overflow')
    // Original content preserved verbatim; style injected into <head>.
    expect(prepared).toContain('Landing page')
    expect(prepared.indexOf('data-specenter-frame-chrome')).toBeLessThan(
      prepared.indexOf('</head>'),
    )
    // Idempotent and pure: input string unchanged, re-preparing is a no-op.
    expect(canonical).not.toContain('data-specenter-frame-chrome')
    expect(prepareFrameHtmlForDisplay(prepared)).toBe(prepared)
  })

  it('wraps fragments with the display chrome instead of dropping them', () => {
    const prepared = prepareFrameHtmlForDisplay('<main>Fragment</main>')
    expect(prepared).toContain('<main>Fragment</main>')
    expect(prepared).toContain('scrollbar-width:none')
    expect(prepareFrameHtmlForDisplay('')).toBe('')
  })
})
