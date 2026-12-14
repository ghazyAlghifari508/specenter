import { buildPhaseImplementationPrompt } from '@/features/project-handoff/domain/implementation-prompt'
import {
  buildDesignScreenFiles,
  buildDesignTokensJson,
  buildScreenManifestJson,
  designLimitedScreenNames,
  designScreenPathMap,
  serializeDesignToMarkdown,
} from './design-export'
import { createZipBytes } from './file-generation'
import { sanitizeProjectSlug } from './filenames'
import { serializeTasksToMarkdown } from './tasks-markdown'
import { buildPhaseContext, type PhaseContextPackage } from '@/features/tasks/domain/phase-context'
import { getTaskStatusLabel } from '@/features/tasks/domain/task-selectors'
import {
  resolveConfirmedCapabilities,
  resolveConfirmedTechnologySelections,
} from '@/features/tech-stack/domain/stack-capabilities'
import type { ProjectRecord } from '@/schemas/project'
import type { TaskWorkspaceState } from '@/schemas/task'

/**
 * R39.5 (§23–§24) — single-phase export package.
 *
 * Builds a coherent ZIP snapshot from one committed project + task workspace
 * pair: the phase prompt, project context, and only the Spec / Acceptance
 * Criteria / Design / task content the phase actually references. The
 * full-project export contract (tasks.md selection semantics, preferences,
 * filenames) is untouched. Pure derivation — no cache, so packages for
 * different phases can never leak into each other.
 */

export interface PhaseExportFile {
  name: string
  /** Archive entry path, including the package root directory. */
  path: string
  content: string
}

export interface PhaseExportManifest {
  projectId: string
  projectName: string
  phaseId: string
  phaseTitle: string
  phaseOrder: number
  planRevision: string | null
  revisions: {
    spec: string | null
    meaningfulSpec: string | null
    ac: string | null
    design: string | null
  }
  includedTaskIds: string[]
  externalPrerequisiteTaskIds: string[]
  /** Package-relative paths; must match the archive entries exactly. */
  files: string[]
  unresolvedReferences: string[]
  fallbacks: string[]
  designBundle: 'subset' | 'complete' | null
  limitations: string[]
}

export interface PhaseExportSnapshot {
  projectId: string
  projectName: string
  phaseId: string
  phaseTitle: string
  phaseOrder: number
  filename: string
  rootDirectory: string
  files: PhaseExportFile[]
  manifest: PhaseExportManifest
}

export interface PreparedPhaseArchive {
  snapshot: PhaseExportSnapshot
  zipBytes: Uint8Array
}

function phasePackageRoot(projectName: string, phaseOrder: number, phaseTitle: string): string {
  const slug = sanitizeProjectSlug(projectName)
  const phaseSlug = sanitizeProjectSlug(phaseTitle)
  return `${slug}-phase-${String(phaseOrder).padStart(2, '0')}-${phaseSlug}`
}

function serializeProjectContext(
  project: ProjectRecord,
  context: PhaseContextPackage,
  includedFiles: readonly string[],
): string {
  const lines: string[] = [`# ${project.name} — Project Context`, '']
  lines.push(
    'Global context for the phase export package. This file is read-only planning context; it is not a task list.',
    '',
  )
  lines.push('## Project', '')
  lines.push(`- Name: ${project.name}`)
  if (project.description?.trim()) lines.push(`- Description: ${project.description.trim()}`)
  lines.push('')

  const discovery = project.confirmedDiscovery
  lines.push('## Purpose and confirmed decisions', '')
  if (discovery) {
    if (discovery.ideaText?.trim()) lines.push(discovery.ideaText.trim(), '')
    if (discovery.analysisSummary?.trim()) lines.push(discovery.analysisSummary.trim(), '')
    for (const item of discovery.items ?? []) {
      if (item.prompt?.trim() && item.displayValue?.trim()) {
        lines.push(`- ${item.prompt.trim()}: ${item.displayValue.trim()}`)
      }
    }
  } else {
    lines.push('No confirmed discovery context is recorded for this project.')
  }
  lines.push('')

  lines.push('## Technology stack', '')
  const selections = resolveConfirmedTechnologySelections(project)
  if (selections.length > 0) {
    for (const selection of selections) {
      const detail = selection.description || selection.rationale || ''
      lines.push(
        `- ${selection.categoryName}: ${selection.technologyName}${detail ? ` — ${detail}` : ''}`,
      )
    }
  } else if (context.stackLabels.length > 0) {
    for (const label of context.stackLabels) lines.push(`- ${label}`)
  } else {
    lines.push('No confirmed technology stack is recorded in the committed planning artifacts.')
  }
  lines.push('')

  const capabilities = resolveConfirmedCapabilities(project)
  const capabilityLines: string[] = []
  if (capabilities.platform !== 'unconfirmed') {
    capabilityLines.push(`- Recorded platform: ${capabilities.platform}`)
  }
  capabilityLines.push(
    `- Client rendering surface: ${capabilities.clientRendering ? 'confirmed' : 'not confirmed'}`,
  )
  capabilityLines.push(
    `- Server application: ${capabilities.serverApplication ? 'confirmed' : 'not confirmed'}`,
  )
  if (capabilities.persistence.length > 0) {
    capabilityLines.push(
      `- Persistence: ${capabilities.persistence.map((item) => item.kind).join(', ')}`,
    )
  }
  if (capabilityLines.length > 0) {
    lines.push('## Recorded capabilities', '', ...capabilityLines, '')
  }

  lines.push('## Scope exclusions', '')
  if (context.exclusions.length > 0) {
    lines.push('The following capabilities are explicitly out of scope. Do not implement them:')
    for (const exclusion of context.exclusions) {
      lines.push(`- ${exclusion.title}${exclusion.reason ? ` — ${exclusion.reason}` : ''}`)
    }
  } else {
    lines.push('None recorded.')
  }
  lines.push('')

  if (context.globalAcMarkdown || includedFiles.includes('acceptance-criteria.md')) {
    lines.push('## Global acceptance context', '')
    lines.push(
      'Project-level non-functional requirements, confirmed decisions, and definition of done are included in `acceptance-criteria.md` when that file is present in this package.',
      '',
    )
  }

  const revisionLines: string[] = []
  if (context.revisions.spec) revisionLines.push(`- Spec revision: ${context.revisions.spec}`)
  if (context.revisions.meaningfulSpec) {
    revisionLines.push(`- Spec meaningful revision: ${context.revisions.meaningfulSpec}`)
  }
  if (context.revisions.ac)
    revisionLines.push(`- Acceptance Criteria revision: ${context.revisions.ac}`)
  if (context.revisions.design) revisionLines.push(`- Design version: ${context.revisions.design}`)
  if (context.revisions.plan) revisionLines.push(`- Task plan revision: ${context.revisions.plan}`)
  if (revisionLines.length > 0) {
    lines.push('## Source revisions', '', ...revisionLines, '')
  }

  lines.push('## Package scope', '')
  lines.push(
    `This package contains only “Phase ${context.phase.order} — ${context.phase.title}” and its resolved prerequisites. It does not contain tasks from other phases.`,
    '',
  )
  return `${lines.join('\n').trimEnd()}\n`
}

function serializePrerequisites(projectName: string, context: PhaseContextPackage): string {
  const lines: string[] = [
    `# Prerequisites — Phase ${context.phase.order}: ${context.phase.title}`,
    '',
    `External tasks that “${projectName}” phase ${context.phase.order} depends on. Recorded Specenter status is planning metadata, not proof that code exists in the target repository. Inspect the repository and report missing prerequisites as blockers; do not silently expand this phase to absorb them.`,
    '',
  ]
  if (context.externalPrerequisites.length > 0) {
    lines.push('## External prerequisites', '')
    for (const prerequisite of context.externalPrerequisites) {
      const task = prerequisite.task
      lines.push(`### ${task.displayId} — ${task.title}`, '')
      lines.push(`- Phase: ${prerequisite.phase?.title ?? 'Earlier phase'}`)
      lines.push(`- Recorded status: ${getTaskStatusLabel(task.status)}`)
      if (prerequisite.requiredByDisplayIds.length > 0) {
        lines.push(`- Required by: ${prerequisite.requiredByDisplayIds.join(', ')}`)
      }
      if (task.description?.trim()) lines.push(`- Objective: ${task.description.trim()}`)
      lines.push('')
    }
  }
  if (context.unresolvedPrerequisiteIds.length > 0) {
    lines.push('## Unresolved references', '')
    lines.push(
      'The following prerequisite references do not resolve to tasks in the committed Build plan. Report them as blockers instead of inventing replacements:',
      '',
    )
    for (const id of context.unresolvedPrerequisiteIds) {
      lines.push(`- ${id}`)
    }
    lines.push('')
  }
  if (context.cyclicTaskIds.length > 0) {
    lines.push('## Dependency cycle', '')
    lines.push(
      `The committed dependency graph contains a cycle involving: ${context.cyclicTaskIds.join(', ')}. No valid implementation order exists for those tasks.`,
      '',
    )
  }
  return `${lines.join('\n').trimEnd()}\n`
}

export function buildPhaseExportSnapshot(
  project: ProjectRecord,
  workspace: TaskWorkspaceState,
  phaseId: string,
): PhaseExportSnapshot {
  const context = buildPhaseContext(project, workspace, phaseId)
  if (!context) {
    throw new Error(`Phase ${phaseId} was not found in the committed Build plan.`)
  }
  const root = phasePackageRoot(project.name, context.phase.order, context.phase.title)
  const rootDirectory = `${root}/`
  const file = (relativePath: string, content: string): PhaseExportFile => ({
    name: relativePath.split('/').pop() ?? relativePath,
    path: `${rootDirectory}${relativePath}`,
    content,
  })

  const limitations: string[] = [...context.limitations]
  const fallbacks: string[] = []
  const unresolvedReferences: string[] = [
    ...context.unresolvedPrerequisiteIds.map((id) => `prerequisite:${id}`),
    ...context.missingCriterionIds.map((id) => `criterion:${id}`),
    ...context.missingScreenIds.map((id) => `design-screen:${id}`),
  ]

  // Design: subset unless screen navigation would point outside the package.
  let designBundle: PhaseExportManifest['designBundle'] = null
  const designFiles: PhaseExportFile[] = []
  const includedScreenFiles = (() => {
    if (!context.designArtifact || context.relevantScreens.length === 0) return []
    const all = buildDesignScreenFiles(context.designArtifact)
    const relevantIds = new Set(context.relevantScreens.map((entry) => entry.screen.id))
    const subset = all.filter((entry) => relevantIds.has(entry.screen.id))
    const subsetNames = new Set(subset.map((entry) => entry.fileName))
    const allNames = new Map(all.map((entry) => [entry.fileName, entry.screen.id]))
    const needsComplete = subset.some((entry) => {
      const hrefs = [...entry.html.matchAll(/href="([^"]+\.html)"/g)].map((match) => match[1]!)
      return hrefs.some((href) => allNames.has(href) && !subsetNames.has(href))
    })
    designBundle = needsComplete ? 'complete' : 'subset'
    return needsComplete ? all : subset
  })()
  if (context.designArtifact && includedScreenFiles.length > 0) {
    const bundleNote =
      designBundle === 'complete'
        ? 'Complete Design bundle included: selected screens link to screens outside this phase, so the full approved Design was packaged to keep navigation valid.'
        : 'Phase subset: only Design screens linked to this phase are included.'
    const designMarkdown = `${serializeDesignToMarkdown(project.name, context.designArtifact, includedScreenFiles).trimEnd()}\n\n## Phase package note\n\n${bundleNote}\n`
    designFiles.push(file('design.md', designMarkdown))
    designFiles.push(
      file('design/design-tokens.json', buildDesignTokensJson(context.designArtifact)),
    )
    designFiles.push(
      file(
        'design/screen-manifest.json',
        buildScreenManifestJson(context.designArtifact, includedScreenFiles),
      ),
    )
    for (const entry of includedScreenFiles) {
      designFiles.push(file(entry.path, entry.html))
    }
    const limited = designLimitedScreenNames(includedScreenFiles)
    if (limited.length > 0) {
      limitations.push(
        `Some screen HTML references external assets and cannot be fully reproduced offline: ${limited.join(', ')}.`,
      )
    }
  }

  const screenPathMap = designScreenPathMap(includedScreenFiles)

  const tasksMarkdown = serializeTasksToMarkdown(project.name, workspace, {
    taskIds: new Set(context.tasks.map((task) => task.id)),
    scopeNote: `Phase package: only the tasks of Phase ${context.phase.order} — ${context.phase.title} are serialized below, in dependency order computed over the complete Build plan. External prerequisites are listed in prerequisites.md.`,
    ...(screenPathMap.size > 0 ? { screenFiles: screenPathMap } : {}),
    designChanged: context.designVersionMismatch,
  })

  const specFile: PhaseExportFile | null = context.specMarkdown
    ? file(
        'spec.md',
        `# ${project.name} — Spec (phase context)\n\n${
          context.specFallback === 'full-spec'
            ? 'Full Spec included because phase-relevant sections could not be safely extracted.\n\n'
            : ''
        }${context.specMarkdown.trim()}\n`,
      )
    : null
  if (specFile && context.specFallback === 'full-spec') fallbacks.push('spec:full')

  const acFile: PhaseExportFile | null =
    context.acceptanceMarkdown || context.missingCriterionIds.length > 0
      ? file(
          'acceptance-criteria.md',
          [
            `# ${project.name} — Acceptance Criteria (phase context)`,
            '',
            context.acceptanceMarkdown ??
              'No linked acceptance criteria could be resolved for this phase.',
            context.globalAcMarkdown
              ? `\n## Global acceptance context\n\n${context.globalAcMarkdown}`
              : '',
            context.missingCriterionIds.length > 0
              ? `\n## Unavailable criteria references\n\nThe following criteria are referenced by phase tasks but are not present in the committed Acceptance Criteria artifact:\n\n${context.missingCriterionIds.map((id) => `- ${id}`).join('\n')}`
              : '',
            '',
          ]
            .filter((part) => part.length > 0)
            .join('\n'),
        )
      : null

  const prerequisitesFile: PhaseExportFile | null =
    context.externalPrerequisites.length > 0 ||
    context.unresolvedPrerequisiteIds.length > 0 ||
    context.cyclicTaskIds.length > 0
      ? file('prerequisites.md', serializePrerequisites(project.name, context))
      : null

  const relativePaths: string[] = [
    'implementation.md',
    'project-context.md',
    ...(specFile ? ['spec.md'] : []),
    ...(acFile ? ['acceptance-criteria.md'] : []),
    'tasks.md',
    ...(prerequisitesFile ? ['prerequisites.md'] : []),
    ...designFiles.map((entry) => entry.path.slice(rootDirectory.length)),
    'manifest.json',
  ]

  const implementationMarkdown = buildPhaseImplementationPrompt(project.name, context, {
    files: relativePaths,
    designScreenPaths: includedScreenFiles.map((entry) => entry.path),
  })

  const manifest: PhaseExportManifest = {
    projectId: project.id,
    projectName: project.name,
    phaseId: context.phase.id,
    phaseTitle: context.phase.title,
    phaseOrder: context.phase.order,
    planRevision: context.revisions.plan,
    revisions: {
      spec: context.revisions.spec,
      meaningfulSpec: context.revisions.meaningfulSpec,
      ac: context.revisions.ac,
      design: context.revisions.design,
    },
    includedTaskIds: context.tasks.map((task) => task.id),
    externalPrerequisiteTaskIds: context.externalPrerequisites.map((entry) => entry.task.id),
    files: relativePaths,
    unresolvedReferences,
    fallbacks,
    designBundle,
    limitations,
  }

  const files: PhaseExportFile[] = [
    file('implementation.md', implementationMarkdown),
    file('project-context.md', serializeProjectContext(project, context, relativePaths)),
    ...(specFile ? [specFile] : []),
    ...(acFile ? [acFile] : []),
    file('tasks.md', tasksMarkdown),
    ...(prerequisitesFile ? [prerequisitesFile] : []),
    ...designFiles,
    file('manifest.json', `${JSON.stringify(manifest, null, 2)}\n`),
  ]

  return {
    projectId: project.id,
    projectName: project.name,
    phaseId: context.phase.id,
    phaseTitle: context.phase.title,
    phaseOrder: context.phase.order,
    filename: `${root}.zip`,
    rootDirectory,
    files,
    manifest,
  }
}

export function preparePhaseArchive(
  project: ProjectRecord,
  workspace: TaskWorkspaceState,
  phaseId: string,
): PreparedPhaseArchive {
  const snapshot = buildPhaseExportSnapshot(project, workspace, phaseId)
  return { snapshot, zipBytes: createZipBytes(snapshot) }
}
