export async function sanitizeMermaidSvg(
  svg: string,
  decodeStructuredLabels = false,
): Promise<string> {
  const { default: DOMPurify } = await import('dompurify')
  const sanitizedSvg = String(
    DOMPurify.sanitize(svg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ['foreignObject', 'script', 'image', 'feImage', 'a', 'use'],
      FORBID_ATTR: ['href', 'xlink:href', 'src'],
    }),
  )
  // Preserve Mermaid marker references while rejecting remote CSS resources.
  if (
    /@import/i.test(sanitizedSvg) ||
    [...sanitizedSvg.matchAll(/url\s*\(([^)]*)\)/gi)].some(
      (match) =>
        !(match[1] ?? '')
          .trim()
          .replace(/^['"]|['"]$/g, '')
          .startsWith('#'),
    )
  )
    throw new Error('Mermaid returned external SVG resources.')
  if (!sanitizedSvg.includes('<svg')) throw new Error('Mermaid returned an empty SVG.')
  if (!decodeStructuredLabels) return sanitizedSvg
  // Mermaid's ER renderer can leave decimal entities escaped twice in SVG
  // text. Decode only inert text nodes after sanitization, once. Never
  // reinterpret the decoded text as markup or touch CSS/attributes.
  const template = document.createElement('template')
  template.innerHTML = sanitizedSvg
  const root = template.content.querySelector('svg')
  if (!root) throw new Error('Mermaid returned an empty SVG.')
  for (const label of root.querySelectorAll('text')) {
    const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      node.textContent = (node.textContent ?? '').replace(
        /&#(\d{1,7});/g,
        (entity, digits: string) => {
          const code = Number(digits)
          return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
            ? String.fromCodePoint(code)
            : entity
        },
      )
    }
  }
  return root.outerHTML
}
