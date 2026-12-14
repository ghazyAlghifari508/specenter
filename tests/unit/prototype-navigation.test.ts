// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  buildScreenNavigation,
  normalizeScreenLabel,
  preparePrototypePreviewHtml,
  resolveLegacyScreenTarget,
  validatePrototypeNavigationMessage,
} from '@/features/design/domain/prototype-navigation'

const screens = [
  { id: 'screen_a', name: 'Overview', featureIds: [] },
  { id: 'screen_b', name: 'Financial overview', featureIds: [] },
  { id: 'screen_c', name: 'Sign in', featureIds: [] },
]

const previewHtml = `<!DOCTYPE html>
<html>
<head>
  <title>Legacy</title>
  <meta http-equiv="Content-Security-Policy" content="default-src *">
  <meta http-equiv="refresh" content="0;url=https://evil.example">
  <link rel="stylesheet" href="https://evil.example/style.css">
  <script>window.parent.pwned = true</script>
</head>
<body onload="window.parent.pwned = true">
  <a id="legacy" href="#" onclick="return false">Financial overview</a>
  <a id="known" href="/projects/1" data-prototype-target="screen_a">Overview</a>
  <a id="invalid" href="#" data-prototype-target="missing">Missing</a>
  <a id="local" href="#section">Local section</a>
  <a id="external" href="https://example.com">External</a>
  <button id="bad-button" data-prototype-target="missing">Bad action</button>
  <form action="https://evil.example/submit" method="post">
    <input id="email" name="email">
    <button formaction="https://evil.example/submit">Submit</button>
  </form>
  <img id="remote-image" src="https://evil.example/a.png" srcset="https://evil.example/a-2.png 2x">
  <img id="inline-image" src="data:image/png;base64,AA">
  <iframe src="https://evil.example"></iframe>
</body>
</html>`

describe('prototype navigation model (R38.43)', () => {
  it('maps canonical screen IDs, dedupes, and trims labels', () => {
    expect(normalizeScreenLabel('  Financial   overview ')).toBe('financial overview')
    expect(
      buildScreenNavigation([
        { id: 'screen_b', name: ' Financial overview ' },
        { id: 'screen_a', name: 'Overview' },
        { id: 'screen_a', name: 'Duplicate' },
        { id: 'screen_empty', name: ' ' },
      ]),
    ).toEqual([
      { label: 'Financial overview', targetScreenId: 'screen_b' },
      { label: 'Overview', targetScreenId: 'screen_a' },
    ])
  })

  it('resolves only unambiguous complete legacy screen names', () => {
    expect(resolveLegacyScreenTarget(screens, 'financial overview')).toBe('screen_b')
    expect(resolveLegacyScreenTarget(screens, '  Financial   overview  ')).toBe('screen_b')
    expect(resolveLegacyScreenTarget(screens, 'Financial')).toBeNull()
    expect(resolveLegacyScreenTarget(screens, 'Sign in now')).toBeNull()
    expect(
      resolveLegacyScreenTarget(
        [
          { id: 'one', name: 'Overview', featureIds: [] },
          { id: 'two', name: 'Overview', featureIds: [] },
        ],
        'Overview',
      ),
    ).toBeNull()
    const grouped = [
      { id: 'screen_tx', name: 'Transaction history', featureIds: ['f1', 'f2'] },
      { id: 'screen_budget', name: 'Monthly budget', featureIds: ['f3'] },
    ]
    const featureTitles = new Map<string, string>()
    featureTitles.set('f1', 'View transaction history')
    featureTitles.set('f2', 'Filter transactions')
    featureTitles.set('f3', 'Monthly budget')
    expect(resolveLegacyScreenTarget(grouped, 'Filter transactions', featureTitles)).toBe(
      'screen_tx',
    )
    expect(resolveLegacyScreenTarget(grouped, 'View transaction history', featureTitles)).toBe(
      'screen_tx',
    )
    expect(resolveLegacyScreenTarget(grouped, 'Filter transactions')).toBeNull()
  })

  it('validates message source schema, session, document, and destination allowlist', () => {
    const allowedScreenIds = new Set(screens.map((screen) => screen.id))
    const valid = {
      type: 'specenter:prototype:navigate',
      sessionId: 'session-1',
      documentId: 'screen_a',
      targetScreenId: 'screen_b',
    }
    expect(
      validatePrototypeNavigationMessage({
        data: valid,
        sessionId: 'session-1',
        activeScreenId: 'screen_a',
        allowedScreenIds,
      }),
    ).toBe('screen_b')
    for (const data of [
      { ...valid, sessionId: 'session-2' },
      { ...valid, documentId: 'screen_b' },
      { ...valid, targetScreenId: 'screen_missing' },
      { ...valid, extra: true },
      { ...valid, type: 'other' },
      null,
      'not-an-object',
    ]) {
      expect(
        validatePrototypeNavigationMessage({
          data,
          sessionId: 'session-1',
          activeScreenId: 'screen_a',
          allowedScreenIds,
        }),
      ).toBeNull()
    }
  })

  it('prepares an isolated preview document without mutating canonical HTML', () => {
    const prepared = preparePrototypePreviewHtml({
      html: previewHtml,
      screens,
      sessionId: 'session-1',
      activeScreenId: 'screen_a',
    })
    expect(previewHtml).toContain('<script>window.parent.pwned')
    expect(prepared).toContain('Content-Security-Policy')
    expect(prepared).toContain("script-src 'nonce-")
    expect(prepared).toContain("form-action 'none'")
    expect(prepared).toContain('specenter:prototype:navigate')
    expect(prepared).toContain('session-1')
    expect(prepared).toContain('data-prototype-target="screen_b"')
    expect(prepared).toContain('data-prototype-target="screen_a"')
    expect(prepared).not.toContain('window.parent.pwned')
    expect(prepared).not.toContain('onclick=')
    expect(prepared).not.toContain('onload=')
    expect(prepared).not.toContain('default-src *')
    expect(prepared).not.toContain('http-equiv="refresh"')
    expect(prepared).not.toContain('<link')
    expect(prepared).not.toContain('<iframe')
    expect(prepared).not.toContain('https://evil.example')
    expect(prepared).toContain('href="#" data-prototype-fragment="section"')
    expect(prepared).not.toContain('href="#section"')
    expect(prepared).toContain('data-prototype-disabled="true"')
    expect(prepared).toContain('src="data:image/png;base64,AA"')
    expect(prepared).not.toContain('src="https://evil.example/a.png"')
  })
})
