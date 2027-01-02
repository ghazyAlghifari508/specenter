export async function sanitizeMermaidSvg(svg: string): Promise<string> {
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
  return sanitizedSvg
}
