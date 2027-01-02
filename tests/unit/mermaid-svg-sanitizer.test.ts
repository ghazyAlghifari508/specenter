// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { sanitizeMermaidSvg } from '@/features/prd/editor/mermaid-svg-sanitizer'

describe('Mermaid SVG sanitization', () => {
  it('keeps SVG markup and removes executable or embedded HTML content', async () => {
    const svg = await sanitizeMermaidSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><foreignObject><div>unsafe html</div></foreignObject><a href="javascript:alert(3)" onclick="alert(4)"><text>safe label</text></a></svg>',
    )

    expect(svg).toContain('<svg')
    expect(svg).toContain('safe label')
    expect(svg).not.toMatch(/<script|foreignObject|onload=|onclick=|javascript:/i)
  })
  it('decodes double-escaped structured labels only as inert SVG text', async () => {
    const svg = await sanitizeMermaidSvg(
      '<svg xmlns="http://www.w3.org/2000/svg"><text>Field&amp;#58; PK &amp;#60;script&amp;#62;</text></svg>',
      true,
    )
    const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(parsed.querySelector('text')?.textContent).toBe('Field: PK <script>')
    expect(parsed.querySelector('script')).toBeNull()
  })
})
