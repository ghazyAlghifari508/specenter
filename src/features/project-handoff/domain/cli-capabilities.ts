/**
 * S05 — Agent CLI capability contract.
 *
 * Single maintained description of what the verified `@specenter/cli` package
 * actually supports. The handoff prompt, the "Implement with AI" dialog and the
 * tests read this contract instead of duplicating command definitions.
 *
 * Keep in sync with `packages/cli/src/contracts.ts` and
 * `packages/cli/README.md`.
 */

export const CLI_PACKAGE_NAME = '@specenter/cli'
export const CLI_BINARY = 'specenter'
export const CLI_VERSION = '0.1.0'
export const CLI_AGENT_API_VERSION = 'v1'
export const CLI_NODE_REQUIREMENT = 'Node.js 22 or newer'
export const CLI_PLATFORMS = 'Windows, macOS and Linux'
export const CLI_DOCUMENTATION_PATH = '/help/connect-your-coding-agent'

/**
 * Distribution state. The registry name was checked (`npm view @specenter/cli`
 * returned 404) and the package has not been published. Only the local tarball
 * install path is verified, so the registry command is not advertised.
 */
export const CLI_DISTRIBUTION = {
  registry: 'npm',
  published: false,
  localTarball: 'specenter-cli-0.1.0.tgz',
  localInstallCommand: 'npm install -g ./specenter-cli-0.1.0.tgz',
  localBuildSteps: [
    'cd packages/cli',
    'node scripts/build.mjs',
    'npm pack',
    'npm install -g ./specenter-cli-0.1.0.tgz',
  ],
  unpublishedNote:
    '@specenter/cli is not published on npm yet. Install from the local package tarball.',
} as const

export type CliCommandGroup = 'auth' | 'project' | 'artifact' | 'task'

export interface CliCommandCapability {
  usage: string
  description: string
  group: CliCommandGroup
}

export const CLI_COMMANDS: readonly CliCommandCapability[] = [
  {
    usage: 'specenter login',
    description: 'Sign in with browser approval (device code)',
    group: 'auth',
  },
  {
    usage: 'specenter logout',
    description: 'Revoke the CLI token and clear local credentials',
    group: 'auth',
  },
  {
    usage: 'specenter whoami [--json]',
    description: 'Show the authenticated account',
    group: 'auth',
  },
  {
    usage: 'specenter doctor [--json]',
    description: 'Check runtime, credentials, binding and API reachability',
    group: 'auth',
  },
  {
    usage: 'specenter init --project <project-id>',
    description: 'Bind this repository to a project',
    group: 'project',
  },
  {
    usage: 'specenter project info --json',
    description: 'Show project stage and artifact availability',
    group: 'project',
  },
  {
    usage: 'specenter status --json',
    description: 'Project summary plus the next eligible task',
    group: 'project',
  },
  { usage: 'specenter spec get --json', description: 'Read the accepted Spec', group: 'artifact' },
  {
    usage: 'specenter ac get --json',
    description: 'Read the accepted Acceptance Criteria',
    group: 'artifact',
  },
  {
    usage: 'specenter design list --json',
    description: 'List accepted Design screens',
    group: 'artifact',
  },
  {
    usage: 'specenter design get <screen-id> --json',
    description: 'Read one accepted screen HTML',
    group: 'artifact',
  },
  {
    usage: 'specenter tasks list --json',
    description: 'List tasks with plan and progress revisions',
    group: 'task',
  },
  {
    usage: 'specenter tasks get <task-id> --json',
    description: 'Read one task with dependencies and verification',
    group: 'task',
  },
  {
    usage: 'specenter tasks next --json',
    description: 'Select the next eligible task',
    group: 'task',
  },
  {
    usage: 'specenter tasks start <task-id>',
    description: 'Mark the task In progress',
    group: 'task',
  },
  {
    usage: 'specenter tasks review <task-id> --evidence "<text>"',
    description: 'Submit the task In review',
    group: 'task',
  },
  {
    usage: 'specenter tasks complete <task-id> --evidence "<text>"',
    description: 'Mark the task Done',
    group: 'task',
  },
  {
    usage: 'specenter tasks block <task-id> --reason "<reason>"',
    description: 'Return the task to Not started',
    group: 'task',
  },
]

export interface CliOptionCapability {
  flag: string
  description: string
}

export const CLI_TASK_MUTATION_OPTIONS: readonly CliOptionCapability[] = [
  {
    flag: '--evidence "<text>"',
    description: 'Record concise agent-reported implementation/verification evidence',
  },
  {
    flag: '--expected-progress-revision <revision>',
    description: 'Reject the mutation if Build progress moved (stale_artifact_revision)',
  },
  {
    flag: '--expected-plan-revision <revision>',
    description: 'Reject the mutation if the task plan was replaced (stale_artifact_revision)',
  },
]

export const CLI_EXIT_CODES: readonly { code: number; meaning: string }[] = [
  { code: 0, meaning: 'Success' },
  { code: 1, meaning: 'Usage or request error' },
  { code: 2, meaning: 'Authentication required (run `specenter login`)' },
  { code: 3, meaning: 'Conflict, stale revision, invalid transition, or unmet dependency' },
]

export interface CliSetupView {
  published: boolean
  packageName: string
  version: string
  apiVersion: string
  nodeRequirement: string
  /** Copyable installation command (registry when published, local tarball otherwise). */
  command: string
  /** Extra setup guidance shown when the registry package is not available. */
  note: string | null
  buildSteps: readonly string[]
  documentationPath: string
}

/** Resolved installation view for the dialog and generated prompt. */
export function getCliSetupView(): CliSetupView {
  if (CLI_DISTRIBUTION.published) {
    return {
      published: true,
      packageName: CLI_PACKAGE_NAME,
      version: CLI_VERSION,
      apiVersion: CLI_AGENT_API_VERSION,
      nodeRequirement: CLI_NODE_REQUIREMENT,
      command: `npm install -g ${CLI_PACKAGE_NAME}`,
      note: null,
      buildSteps: [],
      documentationPath: CLI_DOCUMENTATION_PATH,
    }
  }
  return {
    published: false,
    packageName: CLI_PACKAGE_NAME,
    version: CLI_VERSION,
    apiVersion: CLI_AGENT_API_VERSION,
    nodeRequirement: CLI_NODE_REQUIREMENT,
    command: CLI_DISTRIBUTION.localInstallCommand,
    note: CLI_DISTRIBUTION.unpublishedNote,
    buildSteps: CLI_DISTRIBUTION.localBuildSteps,
    documentationPath: CLI_DOCUMENTATION_PATH,
  }
}

export const CLI_SETUP_COMMAND = CLI_DISTRIBUTION.localInstallCommand
