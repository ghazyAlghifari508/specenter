import {
  CLI_AGENT_API_VERSION,
  CLI_BINARY,
  CLI_COMMANDS,
  CLI_EXIT_CODES,
  CLI_PACKAGE_NAME,
  CLI_TASK_MUTATION_OPTIONS,
  CLI_VERSION,
  getCliSetupView,
} from './cli-capabilities'

export interface ImplementationPromptArtifacts {
  specRevision?: string | null
  acRevision?: string | null
  designRevision?: string | null
  planRevision?: string | null
  progressRevision?: string | null
}

export interface ImplementationPromptInput {
  projectName: string
  /** Stable Specenter project id used to bind the repository. */
  projectId?: string | null
  /** Actual API endpoint the agent must reach (the Specenter origin). */
  apiUrl?: string | null
  /** Accepted artifact revisions captured when the prompt was generated. */
  artifacts?: ImplementationPromptArtifacts
  stackLabels?: string[]
  hasDesign?: boolean
  designChanged?: boolean
  /** Actual package-relative files included in the export, when known. */
  files?: string[]
}

function commandsFor(group: 'auth' | 'project' | 'artifact' | 'task'): string[] {
  return CLI_COMMANDS.filter((command) => command.group === group).map(
    (command) => `- \`${command.usage}\` — ${command.description}`,
  )
}

function installGuidance(): string[] {
  const setup = getCliSetupView()
  if (setup.published) {
    return [`   Install it with \`${setup.command}\` (or ask the user to install it).`]
  }
  return [
    `   \`${setup.packageName}\` is not published on npm yet. Install from the local package tarball: ${setup.buildSteps
      .map((step) => `\`${step}\``)
      .join(' → ')}.`,
    '   If the tarball is not available in this environment, ask the user for the supported local install method.',
  ]
}

/**
 * Project-specific coding-agent handoff prompt.
 *
 * Built from the actual project identity, API endpoint, accepted artifact
 * revisions and the maintained CLI capability contract. Authentication tokens
 * and credentials are never included: the CLI owns credential storage.
 */
export function buildImplementationPrompt(input: ImplementationPromptInput): string {
  const name = input.projectName.trim() || 'this project'
  const projectId = input.projectId?.trim() || '<project-id>'
  const apiUrl = input.apiUrl?.trim() || '<specenter-api-url>'
  const lines: string[] = [
    `Implement the ${name} project using its canonical Specenter planning artifacts.`,
    '',
    'Project',
    `- Name: ${name}`,
    `- Project ID: ${projectId}`,
    `- API endpoint: ${apiUrl} (Agent API ${CLI_AGENT_API_VERSION})`,
    '',
    '## 1. Verify the local environment before implementation (preflight)',
    'Complete these steps in order. Do not skip them, invent commands, or assume installation succeeded.',
    '',
    '1. Inspect the local repository and any existing repository instructions (AGENTS.md, README, contributing guide).',
    '2. Check Node.js availability and compatibility: `node --version` (requires Node.js 22 or newer).',
    '3. Check the required package manager for this repository (for example `npm --version` or `pnpm --version`, matching the lockfile).',
    `4. Check whether the Specenter CLI is installed: \`${CLI_BINARY} --version\` (expects CLI ${CLI_VERSION}, Agent API ${CLI_AGENT_API_VERSION}).`,
    `5. If the CLI is missing, install the verified ${CLI_PACKAGE_NAME} package.`,
    ...installGuidance(),
    `6. Verify CLI version and API compatibility: \`${CLI_BINARY} doctor --json\`. Before step 10 the project-binding check is expected to report missing; re-run doctor after binding.`,
    `7. Run CLI environment diagnostics: \`${CLI_BINARY} doctor\`.`,
    `8. Verify the authenticated account: \`${CLI_BINARY} whoami --json\`.`,
    `9. If authentication is missing or expired, ask the user to complete \`${CLI_BINARY} login\` (browser device authorization) and wait for successful authorization before continuing.`,
    `10. Bind this repository to the exact project: \`${CLI_BINARY} init --project ${projectId} --api ${apiUrl}\`.`,
    `11. Verify project identity and artifact availability: \`${CLI_BINARY} project info --json\`, then re-run \`${CLI_BINARY} doctor\` and confirm every check is ok. The project id must be "${projectId}".`,
    '12. Begin dependency-aware implementation using the workflow below.',
    '',
    'If a precondition cannot be satisfied (runtime missing, package manager missing, CLI unavailable, authorization failed, wrong project binding), report the exact blocker to the user instead of bypassing it.',
    '',
    '## 2. Retrieve the canonical artifacts',
    'Read accepted artifacts from the CLI. Do not rely on stale local copies.',
    '',
    ...commandsFor('artifact'),
    '- `specenter tasks list --json` — List tasks with plan and progress revisions',
    '- `specenter tasks get <task-id> --json` — Read one task with dependencies and verification',
    '- `specenter tasks next --json` — Select the next eligible task',
    '',
  ]

  const artifacts = input.artifacts ?? {}
  const revisionLines = [
    artifacts.specRevision ? `- Spec: ${artifacts.specRevision}` : null,
    artifacts.acRevision ? `- Acceptance Criteria: ${artifacts.acRevision}` : null,
    artifacts.designRevision ? `- Design: ${artifacts.designRevision}` : null,
    artifacts.planRevision ? `- Build plan: ${artifacts.planRevision}` : null,
    artifacts.progressRevision ? `- Build progress: ${artifacts.progressRevision}` : null,
  ].filter((line): line is string => line !== null)
  if (revisionLines.length > 0) {
    lines.push(
      'Accepted revisions when this prompt was generated:',
      ...revisionLines,
      'The CLI output is authoritative; re-check revisions before every task mutation.',
      '',
    )
  }

  lines.push(
    '## 3. Implementation workflow',
    '1. Read the accepted Spec, Acceptance Criteria, Design, and Build artifacts, and inspect the existing implementation before changing code.',
    '2. Retrieve the next eligible task: `specenter tasks next --json`. Respect canonical dependencies; never start a task whose prerequisites are not Done.',
    '3. Mark the task In progress before implementation, using the revisions returned by the CLI: `specenter tasks start <task-id> --expected-plan-revision <plan> --expected-progress-revision <progress>`.',
    '4. Implement the actual requirement within the task implementation scope, preserving existing repository work.',
    '5. Run the verification required by the task verification requirements using checks appropriate to the repository.',
    '6. Record concise implementation and verification evidence and submit for review: `specenter tasks review <task-id> --evidence "<summary>" --expected-plan-revision <plan> --expected-progress-revision <progress>`.',
    '7. Mark Done only when the applicable completion policy is satisfied: `specenter tasks complete <task-id> --evidence "<verification result>"`.',
    '   - If the project requires human approval, leave the task In review and wait for approval.',
    '   - If self-review is permitted, complete the task only after actual verification passed.',
    '8. If blocked, report the blocker through the CLI: `specenter tasks block <task-id> --reason "<reason>"`.',
    '9. Continue with the next eligible task: `specenter tasks next --json`.',
    '',
    'Task mutation options:',
    ...CLI_TASK_MUTATION_OPTIONS.map((option) => `- \`${option.flag}\` — ${option.description}`),
    '',
    '## 4. Status reporting and recovery',
    '- Use the established task statuses: To do → In progress → In review → Done.',
    '- Supply `--expected-plan-revision` and `--expected-progress-revision` from the latest CLI output on every mutation.',
    '- Exit codes:',
    ...CLI_EXIT_CODES.map((entry) => `  - ${entry.code}: ${entry.meaning}`),
    '- `authentication_required` (exit 2): ask the user to run `specenter login`, then re-run `specenter whoami`.',
    '- `stale_artifact_revision` or `concurrent_update_conflict`: re-run `specenter tasks next --json` and `specenter tasks get <task-id> --json` to refresh the plan and progress revisions before retrying.',
    '- If the task plan was replaced, re-read the tasks and confirm the task still matches the plan; never complete work against an outdated plan.',
    '- If the accepted Spec, Acceptance Criteria, Design, or Build plan revisions from `specenter project info --json` differ from the snapshot above, re-read the affected artifacts and re-check the current task before continuing.',
    '- Never paste tokens or credentials into prompts, committed files, or logs; the CLI stores credentials outside the repository.',
    '',
  )

  const stackLabels = input.stackLabels ?? []
  const files = input.files ?? []
  const extra: string[] = []
  if (stackLabels.length > 0) {
    extra.push(`Selected technology stack: ${stackLabels.join(', ')}.`, '')
  }
  if (files.length > 0) {
    extra.push('The exported package provided with this instruction contains:', '')
    for (const file of files) extra.push(`- ${file}`)
    extra.push('')
  }
  if (input.hasDesign) {
    extra.push(
      'Treat the committed Design artifact as the approved visual source: `design.md` describes the resolved direction, `design/design-tokens.json` holds the tokens, `design/screen-manifest.json` inventories the screens, and `design/screens/` contains the canonical HTML for each approved screen. Implement those screens preserving their layout, palette, and typography instead of inventing new styling; the HTML files are design references, not a complete working application.',
      '',
    )
  }
  if (input.designChanged) {
    extra.push(
      'Note: the task plan was generated against an earlier Design version. The current Design artifact is the approved visual source; flag resulting differences instead of silently redesigning.',
      '',
    )
  }
  if (extra.length > 0) {
    lines.push('## 5. Project context', ...extra)
  }

  return lines.join('\n').trimEnd()
}
