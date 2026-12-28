import { describe, expect, it } from 'vitest'
import {
  computeDesignContentRevision,
  computeDesignDirectionRevision,
} from '@/features/design/domain/content-revision'
import { validateDesignScreenHtml } from '@/features/design/domain/html-safety'
import { buildScreenHtml } from '@/features/design/domain/frame-document'
import {
  DesignScreenManifestSchema,
  extractDesignScreenHtml,
  hasSubstantialGeneratedContent,
  normalizeDesignScreenManifestCandidate,
  normalizeGeneratedDesignHtml,
} from '@/features/design/domain/generation/model-screens'
import type { DesignScreen, ProjectDesignDirection } from '@/schemas/design'

const direction: ProjectDesignDirection = {
  id: 'direction_proj_demo_default',
  source: 'deterministic-default',
  designSystemPreset: 'web-app-default',
  websiteTemplate: null,
  typography: { primary: 'Inter', fallback: 'system-ui, sans-serif' },
  colorPalette: {
    primary: '#4f46e5',
    background: '#ffffff',
    surface: '#f8fafc',
    onSurface: '#0f172a',
  },
  tokens: { radius: '10px', spacing: '16px' },
  guidelines: ['Keep the primary action visible.'],
}

function screen(id: string, overrides: Partial<DesignScreen> = {}): DesignScreen {
  return {
    id,
    name: 'Dashboard',
    featureIds: ['feat_a'],
    acceptanceCriterionIds: ['ac_a'],
    screenType: 'application',
    viewport: { width: 1440, height: 900 },
    html: '<!DOCTYPE html><html><head><title>Dashboard</title></head><body><main><h1>Dashboard</h1><p>Welcome back.</p></main></body></html>',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('P09 Design semantic revisions', () => {
  it('keeps direction revision stable and changes it with visual content', () => {
    const first = computeDesignDirectionRevision(direction)
    const second = computeDesignDirectionRevision({ ...direction, guidelines: ['Keep it.'] })
    expect(first).toBe(computeDesignDirectionRevision({ ...direction }))
    expect(first).not.toBe(second)
  })

  it('excludes layout and timestamps from the content revision', () => {
    const base = screen('screen_a')
    const moved = {
      ...base,
      position: { x: 120, y: 40 },
      device: 'mobile' as const,
      updatedAt: '2026-02-02T00:00:00.000Z',
    }
    expect(computeDesignContentRevision([moved])).toBe(computeDesignContentRevision([base]))
    expect(
      computeDesignContentRevision([{ ...base, html: base.html!.replace('Welcome', 'Hello') }]),
    ).not.toBe(computeDesignContentRevision([base]))
  })
})

describe('P09 Design HTML safety boundary', () => {
  it('accepts a canonical deterministic frame document', () => {
    const built = buildScreenHtml({
      screen: screen('screen_built'),
      direction,
      featureTitles: ['Dashboard'],
      criteriaTitles: ['Shows the dashboard'],
      navigation: [],
    })
    expect(validateDesignScreenHtml(built)).toMatchObject({ ok: true })
  })

  it('accepts responsive CSS, inline SVG and data images', () => {
    const html = `<!DOCTYPE html><html><head><style>
      :root { --ink: #0f172a; }
      .grid { display: grid; grid-template-columns: repeat(2, 1fr); }
      @media (max-width: 640px) { .grid { grid-template-columns: 1fr; } }
    </style></head><body>
      <main class="grid"><h1 style="color: var(--ink)">Hello</h1>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor"/></svg>
      <img src="data:image/png;base64,iVBORw0KGgo=" alt="Pixel"></main>
    </body></html>`
    expect(validateDesignScreenHtml(html)).toMatchObject({ ok: true })
  })

  it.each([
    ['script element', '<script>alert(1)</script>'],
    ['inline handler', '<button onclick="alert(1)">Go</button>'],
    ['javascript link', '<a href="javascript:alert(1)">Go</a>'],
    ['non-fragment email link', '<a href="mailto:artist@example.com">Contact</a>'],
    ['external image', '<img src="https://example.com/tracker.png" alt="">'],
    ['iframe embed', '<iframe src="https://example.com"></iframe>'],
    ['meta refresh', '<meta http-equiv="refresh" content="0;url=https://example.com">'],
    ['css import', '<style>@import url("https://example.com/x.css");</style>'],
    ['css external url', '<div style="background-image:url(https://example.com/x.png)">x</div>'],
    ['form action', '<form action="https://example.com"><button type="button">Go</button></form>'],
    ['submit button', '<button type="submit">Send</button>'],
  ])('rejects %s', (_label, fragment) => {
    const html = `<!DOCTYPE html><html><head><title>Test</title></head><body>${fragment}<p>Visible content</p></body></html>`
    const result = validateDesignScreenHtml(html)
    expect(result.ok).toBe(false)
  })

  it('rejects empty or meaningless documents', () => {
    expect(validateDesignScreenHtml('').ok).toBe(false)
    expect(
      validateDesignScreenHtml(
        '<!DOCTYPE html><html><head><title>Empty</title></head><body><div></div></body></html>',
      ).ok,
    ).toBe(false)
  })

  it('rejects excessive DOM nesting', () => {
    let inner = '<p>Content</p>'
    for (let index = 0; index < 60; index += 1) inner = `<div>${inner}</div>`
    const html = `<!DOCTYPE html><html><head><title>Deep</title></head><body>${inner}</body></html>`
    expect(validateDesignScreenHtml(html).ok).toBe(false)
  })
})

describe('Design screen manifest model tolerance', () => {
  it('fills omitted empty manifest fields with safe defaults', () => {
    const parsed = DesignScreenManifestSchema.parse({
      screens: [{ key: 'catalog', name: 'Catalog', purpose: 'Browse products' }],
    })
    expect(parsed.screens[0]).toMatchObject({
      key: 'catalog',
      screenType: 'page',
      featureIds: [],
      acceptanceCriterionIds: [],
      device: 'desktop',
      interactions: [],
    })
    expect(
      DesignScreenManifestSchema.safeParse({
        screens: Array.from({ length: 9 }, (_, index) => ({
          key: `screen-${index}`,
          name: `Screen ${index}`,
        })),
      }).success,
    ).toBe(false)
    const withoutPurpose = DesignScreenManifestSchema.parse({
      screens: [{ key: 'cart', name: 'Shopping Cart' }],
    })
    expect(withoutPurpose.screens[0]?.purpose).toBe('')
  })

  it('extracts one HTML document from an object, one-item array, or bare string', () => {
    const html = '<!DOCTYPE html><html><body>Screen</body></html>'
    expect(extractDesignScreenHtml({ html })).toBe(html)
    expect(extractDesignScreenHtml([{ html }])).toBe(html)
    expect(extractDesignScreenHtml([html])).toBe(html)
    expect(extractDesignScreenHtml(html)).toBe(html)
    expect(extractDesignScreenHtml([])).toBeNull()
    expect(extractDesignScreenHtml([{ html }, { html }])).toBe(html)
    expect(extractDesignScreenHtml({ html: '' })).toBeNull()
    expect(extractDesignScreenHtml({ title: 'Missing html' })).toBeNull()
    expect(extractDesignScreenHtml({ document: html })).toBe(html)
    expect(extractDesignScreenHtml({ screens: [{ html }] })).toBe(html)
    expect(extractDesignScreenHtml([{ html }, { html: `${html} ` }])).toBe(html)
    expect(extractDesignScreenHtml({ screenHtml: html })).toBe(html)
  })

  it('normalizes string list fields and device casing in a provider manifest', () => {
    const normalized = DesignScreenManifestSchema.parse(
      normalizeDesignScreenManifestCandidate({
        screens: [
          {
            key: 'catalog',
            name: 'Catalog',
            purpose: 'Browse products',
            interactions: 'Open product, Filter by room; Search',
            featureIds: 'feat_a, feat_b',
            device: 'Desktop',
          },
          {
            key: 'responsive',
            name: 'Responsive',
            purpose: 'Any viewport',
            device: 'Responsive',
          },
          {
            key: 'Screen Detail!',
            device: { kind: 'desktop' },
            interactions: null,
          },
        ],
      }),
    )
    expect(normalized.screens[0]).toMatchObject({
      interactions: ['Open product', 'Filter by room', 'Search'],
      featureIds: ['feat_a', 'feat_b'],
      device: 'desktop',
    })
    expect(normalized.screens[1]?.device).toBe('desktop')
    expect(normalized.screens[2]).toMatchObject({
      key: 'screen-detail',
      name: 'Screen Detail!',
      device: 'desktop',
      interactions: [],
    })
  })

  it('repairs fragments, unclosed tags, and submit buttons into valid HTML', () => {
    const fragment = normalizeGeneratedDesignHtml(
      '<div><h1>Projects</h1><button type="submit">Create</button>',
    )
    expect(validateDesignScreenHtml(fragment).ok).toBe(true)
    expect(fragment).toContain('type="button"')
    expect(fragment).toContain('</div>')

    const unclosed = normalizeGeneratedDesignHtml(
      '<!DOCTYPE html><html><head><title>Tasks</title></head><body><main><section><h1>Tasks</h1><p>Board view with owners, priorities, and due dates',
    )
    expect(validateDesignScreenHtml(unclosed).ok).toBe(true)
    expect(unclosed.endsWith('</body></html>')).toBe(true)

    const stray = normalizeGeneratedDesignHtml(
      '<!DOCTYPE html><html><head><title>Detail</title></head><body><p>This project has fewer than 5 open tasks and 3 completed tasks</p><!-- unfinished',
    )
    expect(validateDesignScreenHtml(stray).ok).toBe(true)

    const placeholder = normalizeGeneratedDesignHtml(
      '<!DOCTYPE html><html><head><title>Placeholder</title></head><body>...</body></html>',
    )
    expect(hasSubstantialGeneratedContent(placeholder)).toBe(false)
    const stub = normalizeGeneratedDesignHtml(
      '<!DOCTYPE html><html><head><title>Stub</title></head><body>Projects</body></html>',
    )
    expect(hasSubstantialGeneratedContent(stub)).toBe(false)
    expect(hasSubstantialGeneratedContent(unclosed)).toBe(true)

    const externalCss = normalizeGeneratedDesignHtml(
      '<!DOCTYPE html><html><head><title>Styled</title><style>@import url("https://fonts.example/a.css"); .hero { background-image: url("https://cdn.example/bg.png"); }</style></head><body><main><h1>Monthly spending report</h1><p>Review every category and budget limit for this month</p></main></body></html>',
    )
    expect(validateDesignScreenHtml(externalCss).ok).toBe(true)
    expect(externalCss).not.toContain('@import')
    expect(externalCss).not.toContain('cdn.example')

    const unclosedQuote = normalizeGeneratedDesignHtml(
      '<!DOCTYPE html><html><head><title>Quoted</title></head><body><div class="card><h1>Budget overview</h1><p>Track income, expenses, and recurring payments</p></div></body></html>',
    )
    expect(validateDesignScreenHtml(unclosedQuote).ok).toBe(true)

    const contactLinks = normalizeGeneratedDesignHtml(
      '<!DOCTYPE html><html><head><title>Illustrator</title></head><body><main><h1>Selected work</h1><p>Illustration portfolio for editorial and book projects.</p><a class="mail" href="mailto:artist@example.com">Email the illustrator</a><a href=\'https://example.com/social\'>Social profile</a><a href="#work">Work</a><a href=mailto:second@example.com>Second contact</a><svg viewBox="0 0 24 24" aria-hidden="true"><desc>Mail icon</desc><path d="M2 4h20v16H2z"></path></svg></main></body></html>',
    )
    expect(validateDesignScreenHtml(contactLinks).ok).toBe(true)
    expect(contactLinks).toContain('Email the illustrator')
    expect(contactLinks).toContain('href="#work"')
    expect(contactLinks).toContain('href="#"')
    expect(contactLinks).not.toContain('mailto:')
    expect(contactLinks).not.toContain('https://example.com')
    expect(contactLinks).not.toContain('<desc')
  })
})
