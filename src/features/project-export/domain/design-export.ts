import type { ProjectRecord } from '@/schemas/project'
import type { DesignScreen, ProjectDesignArtifact } from '@/schemas/design'
import { resolveScreenHtml } from '@/features/design/domain/frame-document'
import { buildScreenNavigation } from '@/features/design/domain/prototype-navigation'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import { sanitizeProjectSlug } from './filenames'

/**
 * R38.36 design handoff (§20–§29): serializes the committed Design artifact
 * into export-package files. Every value comes from the artifact itself —
 * no example values, no invented identifiers. Screen HTML is the canonical
 * document the Design canvas renders (`resolveScreenHtml`); export only ever
 * reads copies and never mutates the stored artifact.
 */

export interface DesignScreenFile {
  screen: DesignScreen
  slug: string
  /** Basename inside the `design/screens/` directory, e.g. `dashboard.html`. */
  fileName: string
  /** Package-root-relative path, e.g. `design/screens/dashboard.html`. */
  path: string
  html: string
}

function dedupedSlugBase(name: string, used: Set<string>): string {
  const base = sanitizeProjectSlug(name)
  if (!used.has(base)) {
    used.add(base)
    return base
  }
  let suffix = 2
  while (used.has(`${base}-${suffix}`)) {
    suffix += 1
  }
  const slug = `${base}-${suffix}`
  used.add(slug)
  return slug
}

/** Stable screen slug map in artifact order; identical for manifest, ZIP, and tasks.md. */
export function buildDesignScreenSlugs(
  artifact: ProjectDesignArtifact,
): Array<{ screenId: string; slug: string }> {
  const used = new Set<string>()
  return artifact.screens.map((screen) => ({
    screenId: screen.id,
    slug: dedupedSlugBase(screen.name, used),
  }))
}

export function buildDesignScreenFiles(artifact: ProjectDesignArtifact): DesignScreenFile[] {
  const slugs = buildDesignScreenSlugs(artifact)
  const fileNameById = new Map(
    slugs.map(({ screenId, slug }) => [screenId, `${slug}.html`] as const),
  )
  const navigation = buildScreenNavigation(artifact.screens)
  return artifact.screens.map((screen, index) => {
    const slug = slugs[index]!.slug
    const fileName = `${slug}.html`
    const canonical = resolveScreenHtml({
      screen,
      direction: artifact.designDirection,
      featureTitles: [screen.name],
      criteriaTitles: [],
      navigation,
    })
    return {
      screen,
      slug,
      fileName,
      path: `design/screens/${fileName}`,
      html: applyExportNavigation(canonical, screen.id, fileNameById),
    }
  })
}

/**
 * Exported files sit beside each other, so validated prototype targets can
 * use real relative filenames without a runtime bridge. The active screen
 * keeps a harmless hash link; unknown targets are left untouched for the
 * existing placeholder policy.
 */
function applyExportNavigation(
  html: string,
  activeScreenId: string,
  fileNameById: ReadonlyMap<string, string>,
): string {
  return html.replace(
    /href="#"(\s+data-prototype-target="([^"]+)")/g,
    (match, spacing: string, targetScreenId: string) => {
      if (targetScreenId === activeScreenId) return match
      const fileName = fileNameById.get(targetScreenId)
      return fileName ? `href="${fileName}"${spacing}` : match
    },
  )
}

/** screenId → package-root-relative HTML path, for task references. */
export function designScreenPathMap(
  screenFiles: readonly DesignScreenFile[],
): ReadonlyMap<string, string> {
  return new Map(screenFiles.map((file) => [file.screen.id, file.path]))
}

export function screenHtmlHasExternalReferences(html: string): boolean {
  return (
    /\b(?:src|href)\s*=\s*["'](?:https?:\/\/|blob:)/i.test(html) ||
    /url\(\s*["']?(?:https?:\/\/|blob:)/i.test(html)
  )
}

export function designLimitedScreenNames(screenFiles: readonly DesignScreenFile[]): string[] {
  return screenFiles
    .filter((file) => screenHtmlHasExternalReferences(file.html))
    .map((file) => file.screen.name)
}

function provenanceLabel(artifact: ProjectDesignArtifact): string {
  return artifact.designDirection.source === 'selected'
    ? 'Recorded design-system selection'
    : 'Deterministic default (no recorded selection)'
}

export function serializeDesignToMarkdown(
  projectName: string,
  artifact: ProjectDesignArtifact,
  screenFiles: readonly DesignScreenFile[],
): string {
  const name = projectName.trim() || 'Project'
  const direction = artifact.designDirection
  const lines: string[] = [`# ${name} - Design`, '']
  lines.push(`Design version: ${artifact.versionId}`)
  lines.push(`Direction provenance: ${provenanceLabel(artifact)}`)
  lines.push(`Design-system preset: ${direction.designSystemPreset}`)
  if (direction.websiteTemplate) {
    lines.push(`Website template: ${direction.websiteTemplate}`)
  }
  lines.push(
    `Typography: ${direction.typography.primary}${
      direction.typography.fallback ? ` (fallback: ${direction.typography.fallback})` : ''
    }`,
  )
  const palette = [
    { label: 'Primary', value: direction.colorPalette.primary },
    { label: 'Background', value: direction.colorPalette.background },
    { label: 'Surface', value: direction.colorPalette.surface },
    { label: 'On surface', value: direction.colorPalette.onSurface },
  ].filter((entry) => entry.value.trim().length > 0)
  if (palette.length > 0) {
    lines.push('', '## Color palette', '')
    for (const entry of palette) {
      lines.push(`- ${entry.label}: ${entry.value}`)
    }
  }
  const tokenEntries = Object.entries(direction.tokens).filter(
    ([key, value]) => key.trim().length > 0 && value.trim().length > 0,
  )
  if (tokenEntries.length > 0) {
    lines.push('', '## Design tokens', '')
    for (const [key, value] of tokenEntries) {
      lines.push(`- ${key}: ${value}`)
    }
  }
  if (direction.guidelines.length > 0) {
    lines.push('', '## Guidelines', '')
    for (const guideline of direction.guidelines) {
      lines.push(`- ${guideline}`)
    }
  }

  lines.push('', '## Screens', '')
  lines.push(
    '| Screen | File | Type | Device | Viewport | Features | Acceptance criteria |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  )
  for (const file of screenFiles) {
    const { screen } = file
    lines.push(
      `| ${screen.name} | ${file.path} | ${screen.screenType} | ${screen.device ?? ''} | ${screen.viewport.width}x${screen.viewport.height} | ${screen.featureIds.join(', ')} | ${screen.acceptanceCriterionIds.join(', ')} |`,
    )
  }

  const described = screenFiles.filter((file) => file.screen.description?.trim())
  if (described.length > 0) {
    lines.push('', '## Screen descriptions', '')
    for (const file of described) {
      lines.push(`- ${file.screen.name} (${file.path}): ${file.screen.description!.trim()}`)
    }
  }

  lines.push(
    '',
    '## Usage',
    '',
    'Implement each approved screen from its HTML reference in `design/screens/` using the resolved tokens in `design/design-tokens.json`. Preserve the approved layout, palette, and typography; do not redesign these screens.',
  )

  const limited = designLimitedScreenNames(screenFiles)
  if (limited.length > 0) {
    const limitedFiles = screenFiles.filter((file) => limited.includes(file.screen.name))
    lines.push('', '## Portability limitations', '')
    lines.push(
      'The following screen references reference external resources (absolute URLs, blob URLs, or external assets) that will not resolve offline. They are exported as recorded; no asset backend is included:',
    )
    for (const file of limitedFiles) {
      lines.push(`- ${file.screen.name} (${file.path})`)
    }
  }

  return `${lines.join('\n').trimEnd()}\n`
}

export function buildDesignTokensJson(artifact: ProjectDesignArtifact): string {
  const direction = artifact.designDirection
  const colors: Record<string, string> = {}
  if (direction.colorPalette.primary) colors.primary = direction.colorPalette.primary
  if (direction.colorPalette.background) colors.background = direction.colorPalette.background
  if (direction.colorPalette.surface) colors.surface = direction.colorPalette.surface
  if (direction.colorPalette.onSurface) colors.foreground = direction.colorPalette.onSurface
  const tokens: Record<string, string> = {}
  for (const [key, value] of Object.entries(direction.tokens)) {
    if (key.trim().length > 0 && value.trim().length > 0) {
      tokens[key] = value
    }
  }
  const typography: Record<string, string> = {
    heading: direction.typography.primary,
    body: direction.typography.primary,
  }
  if (direction.typography.fallback) {
    typography.fallback = direction.typography.fallback
  }
  return `${JSON.stringify(
    {
      designVersionId: artifact.versionId,
      source: {
        designDirectionId: direction.id,
        provenance: direction.source,
        designSystemPreset: direction.designSystemPreset,
        websiteTemplate: direction.websiteTemplate,
      },
      typography,
      colors,
      tokens,
    },
    null,
    2,
  )}\n`
}

export function buildScreenManifestJson(
  artifact: ProjectDesignArtifact,
  screenFiles: readonly DesignScreenFile[],
): string {
  return `${JSON.stringify(
    {
      designVersionId: artifact.versionId,
      screens: screenFiles.map((file) => {
        const { screen } = file
        return {
          id: screen.id,
          name: screen.name,
          file: `screens/${file.fileName}`,
          screenType: screen.screenType,
          viewport: { width: screen.viewport.width, height: screen.viewport.height },
          ...(screen.device ? { device: screen.device } : {}),
          featureIds: screen.featureIds,
          acceptanceCriterionIds: screen.acceptanceCriterionIds,
          ...(screen.description?.trim() ? { description: screen.description.trim() } : {}),
        }
      }),
    },
    null,
    2,
  )}\n`
}

/** Selected technology labels for instructions, mirroring task generation. */
export function stackLabelsFor(project: ProjectRecord): string[] {
  const draft = project.techStackDraft
  if (!draft) {
    return []
  }
  return draft.selections
    .filter((selection) => selection.technologyId)
    .map((selection) => {
      const resolved = resolveTechnology(selection.technologyId, draft.customTechnologies)
      return resolved?.name ?? selection.technologyId ?? ''
    })
    .filter((label) => label.length > 0)
}

export interface ImplementationGuideInput {
  projectName: string
  includedKinds: readonly string[]
  /** Actual files in this package (manifest paths, package-root-relative). */
  paths: readonly string[]
  stackLabels: readonly string[]
  artifactRevisions: Readonly<Partial<Record<string, string | null>>>
  designVersionId?: string
  designChanged?: boolean
  limitedScreenNames?: readonly string[]
}

/**
 * `implementation.md` — the actionable coding-agent handoff inside the ZIP
 * (§18/§19). References only files actually present in the package.
 */
export function buildImplementationMarkdown(input: ImplementationGuideInput): string {
  const name = input.projectName.trim() || 'Project'
  const lines: string[] = [
    `# ${name} - Implementation Guide`,
    '',
    'Implement this project from the committed Specenter artifacts in this package, in dependency-respecting task order.',
    '',
    '## Package contents',
    '',
  ]
  for (const path of input.paths) {
    lines.push(`- ${path}`)
  }

  lines.push('', '## Artifact authority', '')
  const authority: Array<[string, string]> = []
  if (input.includedKinds.includes('prd')) {
    authority.push(['Spec (`spec.md`)', 'Requirements and scope'])
  }
  if (input.includedKinds.includes('ac')) {
    authority.push([
      'Acceptance criteria (`acceptance-criteria.md`)',
      'Expected behaviour and rules',
    ])
  }
  if (input.includedKinds.includes('design')) {
    authority.push(['Design (`design.md`)', 'Approved visuals, screens, and tokens'])
  }
  if (input.includedKinds.includes('tasks')) {
    authority.push(['Tasks (`tasks.md`)', 'Breakdown, order, and references'])
  }
  for (const [artifact, role] of authority) {
    lines.push(`- ${artifact}: ${role}`)
  }
  lines.push(
    '',
    'Tasks never override requirements. If artifacts conflict, stop and report the conflict instead of silently choosing a behaviour.',
  )

  const revisions = [
    ['Spec', input.artifactRevisions.prd],
    ['Acceptance criteria', input.artifactRevisions.ac],
    ['Design', input.designVersionId ?? input.artifactRevisions.design],
    ['Tasks', input.artifactRevisions.tasks],
  ].filter(([, value]) => typeof value === 'string' && value.length > 0)
  if (revisions.length > 0) {
    lines.push('', '## Source versions', '')
    for (const [label, value] of revisions) {
      lines.push(`- ${label}: ${value}`)
    }
    if (input.designChanged) {
      lines.push(
        '',
        'Note: the task plan in this package was generated against an earlier Design version. Both versions are recorded honestly here; treat the current Design artifact as the approved visual source and flag resulting task differences rather than silently redesigning.',
      )
    }
  }

  if (input.includedKinds.includes('design')) {
    lines.push(
      '',
      '## Design usage',
      '',
      'The approved screens live under `design/screens/` with machine-readable tokens in `design/design-tokens.json` and the screen inventory in `design/screen-manifest.json`. Implement each task’s referenced screens from those files, preserving layout, palette, and typography. The HTML files are design references, not a complete working application.',
    )
    if (input.limitedScreenNames && input.limitedScreenNames.length > 0) {
      lines.push(
        '',
        `Portability limitation: ${input.limitedScreenNames.join(', ')} reference external resources that are not included in this package and will not resolve offline. See \`design.md\` for details.`,
      )
    }
  }

  lines.push('', '## Instructions', '')
  if (input.stackLabels.length > 0) {
    lines.push(`Selected technology stack: ${input.stackLabels.join(', ')}.`, '')
  }
  lines.push(
    'Read the Spec and acceptance criteria first, then implement tasks in the recommended order from `tasks.md`, verifying each task against its acceptance criteria before marking it done.',
    '',
    'Inspect the existing implementation before starting each task and avoid repeating completed work. Report progress using the stable task identifiers from `tasks.md`.',
  )
  return `${lines.join('\n').trimEnd()}\n`
}
