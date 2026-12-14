import type { PhaseContextPackage } from '@/features/tasks/domain/phase-context'
import { getTaskStatusLabel } from '@/features/tasks/domain/task-selectors'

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

export interface PhaseImplementationPromptOptions {
  /**
   * Package-relative files included beside the prompt in an exported phase
   * archive. When provided, source artifacts are referenced by file instead
   * of being inlined; when omitted the prompt is standalone.
   */
  files?: string[]
  designScreenPaths?: string[]
}

/**
 * R39.5 (§22) — phase-scoped implementation instruction. Extends the existing
 * full-project prompt contract: deterministic content from the canonical
 * phase context only, no invented commands, credentials, or CLI claims.
 */
export function buildPhaseImplementationPrompt(
  projectName: string,
  phaseContext: PhaseContextPackage,
  options: PhaseImplementationPromptOptions = {},
): string {
  const name = projectName.trim() || 'this project'
  const { phase } = phaseContext
  const inPackage = (options?.files?.length ?? 0) > 0
  const lines: string[] = []
  const phaseLabel = `Phase ${String(phase.order).padStart(2, '0')} — ${phase.title}`
  lines.push(`# Implement ${phaseLabel}`, '')
  lines.push(`Project: ${name}`, '')
  lines.push('## Objective', '')
  lines.push(
    phase.description?.trim()
      ? phase.description.trim()
      : 'Implement the approved tasks in this phase.',
    '',
  )

  lines.push('## Authoritative context', '')
  lines.push(
    'Use the committed Specenter planning artifacts for this project as the source of truth.',
  )
  const revisionLines: string[] = []
  if (phaseContext.revisions.spec)
    revisionLines.push(`Spec revision: ${phaseContext.revisions.spec}`)
  if (phaseContext.revisions.ac)
    revisionLines.push(`Acceptance Criteria revision: ${phaseContext.revisions.ac}`)
  if (phaseContext.revisions.design)
    revisionLines.push(`Design version: ${phaseContext.revisions.design}`)
  if (phaseContext.revisions.plan)
    revisionLines.push(`Task plan revision: ${phaseContext.revisions.plan}`)
  for (const line of revisionLines) lines.push(`- ${line}`)
  lines.push('')
  if (inPackage) {
    lines.push('This instruction is delivered inside a phase export package containing:')
    for (const file of options.files ?? []) lines.push(`- ${file}`)
    lines.push('')
  } else {
    lines.push(
      'This standalone instruction inlines the phase tasks, prerequisites, linked acceptance criteria, and relevant Spec sections. Design screen HTML is not embedded; approved screens are named below and must be provided separately if your workflow requires them.',
      '',
    )
  }

  lines.push('## Technology stack', '')
  if (phaseContext.stackLabels.length > 0) {
    for (const label of phaseContext.stackLabels) lines.push(`- ${label}`)
  } else {
    lines.push(
      'No confirmed technology stack is recorded in the committed planning artifacts. Confirm the stack before implementing; do not invent one silently.',
    )
  }
  lines.push('')

  lines.push('## Global constraints', '')
  if (phaseContext.globalAcMarkdown) {
    lines.push(phaseContext.globalAcMarkdown, '')
  } else {
    lines.push('No project-level constraints are recorded beyond the linked artifacts below.', '')
  }
  if (phaseContext.exclusions.length > 0) {
    lines.push('Explicitly out of scope — do not implement:')
    for (const exclusion of phaseContext.exclusions) {
      lines.push(
        `- ${exclusion.title}${exclusion.reason ? ` — ${exclusion.reason}` : ''} (explicitly excluded from this project)`,
      )
    }
    lines.push('')
  }

  lines.push('## Prerequisites', '')
  if (phaseContext.externalPrerequisites.length > 0) {
    lines.push(
      'The following tasks from earlier phases must already be implemented. Their recorded Specenter status is planning metadata, not proof that code exists in this repository:',
    )
    for (const prerequisite of phaseContext.externalPrerequisites) {
      const phaseTitle = prerequisite.phase?.title ?? 'Earlier phase'
      lines.push(
        `- ${prerequisite.task.displayId} — ${prerequisite.task.title} (${phaseTitle}; recorded status: ${getTaskStatusLabel(prerequisite.task.status)}; required by ${prerequisite.requiredByDisplayIds.join(', ') || 'this phase'})`,
      )
    }
    lines.push('')
  } else {
    lines.push(
      'No external prerequisites. This phase has no dependency on tasks from other phases.',
      '',
    )
  }
  if (phaseContext.unresolvedPrerequisiteIds.length > 0) {
    lines.push(
      `Unresolved prerequisite references (not present in the committed Build plan): ${phaseContext.unresolvedPrerequisiteIds.join(', ')}. Report these as blockers instead of inventing replacements.`,
      '',
    )
  }
  lines.push(
    'Inspect the repository before starting. If a prerequisite is missing from the codebase, report it as a blocker and do not silently expand this phase to absorb that work. Stop and report if a blocker prevents a correct implementation.',
    '',
  )

  const displayIdByTaskId = new Map<string, string>()
  for (const task of phaseContext.tasks) displayIdByTaskId.set(task.id, task.displayId)
  for (const prerequisite of phaseContext.externalPrerequisites) {
    displayIdByTaskId.set(prerequisite.task.id, prerequisite.task.displayId)
  }
  const screenNameById = new Map(
    phaseContext.relevantScreens.map((entry) => [entry.screen.id, entry.screen.name]),
  )

  lines.push('## Implementation sequence', '')
  if (!phaseContext.dependencyOrderValid) {
    lines.push(
      'Warning: the committed dependency graph contains a cycle. Resolve the ordering with the project owner before treating this sequence as valid.',
      '',
    )
  }
  phaseContext.tasks.forEach((task, index) => {
    lines.push(
      `${index + 1}. ${task.displayId} — ${task.title} (status: ${getTaskStatusLabel(task.status)})`,
    )
    if (task.description?.trim()) lines.push(`   ${task.description.trim()}`)
    if (task.implementationScope.length > 0) {
      lines.push('   Scope:')
      for (const item of task.implementationScope) lines.push(`   - ${item}`)
    }
    if (task.verificationRequirements.length > 0) {
      lines.push('   Verification requirements:')
      for (const item of task.verificationRequirements) lines.push(`   - ${item}`)
    }
    if (task.prerequisiteTaskIds.length > 0) {
      lines.push(
        `   Prerequisites: ${task.prerequisiteTaskIds.map((id) => displayIdByTaskId.get(id) ?? id).join(', ')}`,
      )
    }
    const featureLabels = [
      ...task.featureIds.map((id) => phaseContext.featureTitles.get(id) ?? id),
      ...(task.subfeatureIds ?? []).map((id) => phaseContext.featureTitles.get(id) ?? id),
    ]
    if (featureLabels.length > 0) lines.push(`   Features: ${featureLabels.join(', ')}`)
    if (task.sourceCriterionIds.length > 0) {
      lines.push(`   Acceptance criteria: ${task.sourceCriterionIds.join(', ')}`)
    }
    if (task.sourceRequirementIds.length > 0) {
      lines.push(`   Spec sections: ${task.sourceRequirementIds.join(', ')}`)
    }
    const designNames = (task.designReferences ?? []).map(
      (reference) => screenNameById.get(reference.screenId) ?? reference.screenId,
    )
    if (designNames.length > 0) lines.push(`   Design screens: ${designNames.join(', ')}`)
  })
  lines.push('')

  lines.push('## Acceptance criteria', '')
  if (inPackage) {
    lines.push(
      phaseContext.relevantCriteria.length > 0
        ? `The linked acceptance criteria for this phase are in \`acceptance-criteria.md\` (${phaseContext.relevantCriteria.length} ${phaseContext.relevantCriteria.length === 1 ? 'criterion' : 'criteria'}).`
        : 'No acceptance criteria are linked to this phase in the committed plan.',
      '',
    )
  } else if (phaseContext.acceptanceMarkdown) {
    lines.push(phaseContext.acceptanceMarkdown, '')
  } else {
    lines.push('No linked acceptance criteria are recorded for this phase.', '')
  }
  if (phaseContext.criteriaUnavailable && phaseContext.missingCriterionIds.length > 0) {
    lines.push(
      `Unavailable criteria references: ${phaseContext.missingCriterionIds.join(', ')}. Do not invent replacements; report them.`,
      '',
    )
  }

  lines.push('## Approved design', '')
  if (phaseContext.relevantScreens.length > 0) {
    for (const entry of phaseContext.relevantScreens) {
      lines.push(
        `- ${entry.screen.name} (${entry.via === 'task' ? 'directly referenced by a phase task' : entry.via === 'feature' ? 'linked to a phase feature' : 'linked through an acceptance criterion'})`,
      )
    }
    if (inPackage && (options?.designScreenPaths?.length ?? 0) > 0) {
      lines.push(`Screen files: ${(options?.designScreenPaths ?? []).join(', ')}`)
    }
    if (phaseContext.designVersionMismatch) {
      lines.push(
        '- Note: some task Design references target an earlier Design version. Flag differences instead of silently redesigning.',
      )
    }
  } else {
    lines.push('No approved Design screens are linked to this phase.')
  }
  lines.push('')

  if (!inPackage && phaseContext.specMarkdown) {
    lines.push('## Relevant Spec sections (inline)', '')
    lines.push(phaseContext.specMarkdown, '')
  }

  lines.push('## Verification', '')
  lines.push(
    '- Verify the implementation against the linked acceptance criteria above.',
    '- Run the repository checks appropriate to each task (existing test, lint, and typecheck commands).',
    '- Report what was tested, what was not tested, and why.',
    '- Do not weaken, skip, or delete tests to make checks pass.',
    '- Do not fabricate test results, coverage, or completion.',
    '- Do not automatically mark acceptance criteria as passed; report evidence for the project owner to assess.',
    '',
  )

  lines.push('## Scope boundaries', '')
  lines.push(
    `Implement only ${phaseLabel} of ${name}. Tasks belonging to other phases are not part of this instruction; do not implement them here. Respect the explicit exclusions listed above.`,
    '',
  )

  if (phaseContext.limitations.length > 0) {
    lines.push('## Limitations', '')
    for (const limitation of phaseContext.limitations) lines.push(`- ${limitation}`)
    lines.push('')
  }

  lines.push('## Completion report', '')
  lines.push(
    'When finished, report: the tasks completed (by displayId), files changed, checks run and their outcomes, anything not tested, unresolved blockers or missing prerequisites, and any differences from the approved Design or linked criteria that you flagged instead of resolving silently.',
    '',
  )

  return lines.join('\n')
}
