import { describe, expect, it } from 'vitest'
import {
  buildScreenHtml,
  detectScreenArchetype,
  escapeHtml,
  finalizeFrameDocument,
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
    ['Weekly review board', 'custom'],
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
    expect(dashboard).toContain('<table')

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
