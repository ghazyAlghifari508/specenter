export async function sanitizeMermaidSvg(svg: string): Promise<string> {
  const { default: DOMPurify } = await import('dompurify')
  const sanitizedSvg = String(
    DOMPurify.sanitize(svg, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ['foreignObject', 'script'],
    }),
  )
  if (!sanitizedSvg.includes('<svg')) throw new Error('Mermaid returned an empty SVG.')
  return sanitizedSvg
}
