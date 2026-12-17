export interface ImplementationPromptContext {
  stackLabels?: string[]
  hasDesign?: boolean
  designChanged?: boolean
  /** Actual package-relative files included in the export, when known. */
  files?: string[]
}

export function buildImplementationPrompt(
  projectName: string,
  context?: ImplementationPromptContext,
): string {
  const name = projectName.trim() || 'this project'
  const lines = [
    `Implement the ${name} project using its approved Specenter planning artifacts.`,
    '',
    'Retrieve the current Spec, acceptance criteria, and structured implementation tasks through the configured Specenter CLI, if available. Otherwise, use the exported planning files provided with this instruction.',
    '',
    'Read and understand the project requirements, selected technology stack, scope boundaries, and task dependencies before beginning implementation.',
    '',
    'Inspect the existing implementation and task statuses. Avoid repeating completed work unnecessarily. Follow a valid dependency-respecting implementation order and confirm required prerequisites before starting each task.',
    '',
    'Verify the relevant acceptance criteria using checks appropriate to the task. Do not mark a task done if its required verification has failed or remains incomplete.',
    '',
    'Synchronize task progress through the configured CLI when available. Otherwise, report status updates using the stable task identifiers for manual tracking.',
  ]
  const stackLabels = context?.stackLabels ?? []
  const files = context?.files ?? []
  if (
    stackLabels.length === 0 &&
    files.length === 0 &&
    !context?.hasDesign &&
    !context?.designChanged
  ) {
    return lines.join('\n')
  }
  const extra: string[] = []
  if (stackLabels.length > 0) {
    extra.push(`Selected technology stack: ${stackLabels.join(', ')}.`, '')
  }
  if (files.length > 0) {
    extra.push('The exported package provided with this instruction contains:', '')
    for (const file of files) {
      extra.push(`- ${file}`)
    }
    extra.push('')
  }
  if (context?.hasDesign) {
    extra.push(
      'Treat the committed Design artifact as the approved visual source: `design.md` describes the resolved direction, `design/design-tokens.json` holds the tokens, `design/screen-manifest.json` inventories the screens, and `design/screens/` contains the canonical HTML for each approved screen. Implement those screens preserving their layout, palette, and typography instead of inventing new styling; the HTML files are design references, not a complete working application.',
      '',
    )
  }
  if (context?.designChanged) {
    extra.push(
      'Note: the task plan was generated against an earlier Design version. The Design artifact in this package is the current approved visual source; flag resulting differences instead of silently redesigning.',
      '',
    )
  }
  return [...lines.slice(0, 9), '', ...extra, lines[10]].join('\n')
}
