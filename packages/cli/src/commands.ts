import { createAgentClient, AgentApiError } from './client.js'
import { login, logout, whoami } from './auth.js'
import {
  readProjectConfig,
  writeProjectConfig,
  type CredentialStore,
  type ProjectConfig,
} from './config.js'
import { AGENT_API_VERSION, CLI_VERSION, type ProjectInfo, type TaskDetail } from './contracts.js'

/**
 * Specenter CLI command surface.
 *
 * Commands are non-interactive except `login`, which prints a URL for the user
 * to approve in a browser. Every command supports `--json` for machine-readable
 * output. Exit codes are stable:
 *   0 success · 1 usage/error · 2 authentication required · 3 conflict/stale
 */

export interface CommandContext {
  store: CredentialStore
  cwd: string
  apiUrl: string
  stdout: (line: string) => void
  stderr: (line: string) => void
  fetch?: typeof fetch
}

export interface ParsedArgs {
  positionals: string[]
  flags: Record<string, string | true>
}

export function parseArgs(argv: readonly string[]): ParsedArgs {
  const positionals: string[] = []
  const flags: Record<string, string | true> = {}
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]!
    if (!token.startsWith('--')) {
      positionals.push(token)
      continue
    }
    const name = token.slice(2)
    const next = argv[index + 1]
    if (next !== undefined && !next.startsWith('--')) {
      flags[name] = next
      index += 1
    } else {
      flags[name] = true
    }
  }
  return { positionals, flags }
}

function wantsJson(flags: Record<string, string | true>): boolean {
  return flags.json === true || flags.json === 'true'
}

function printJson(stdout: (line: string) => void, value: unknown): void {
  stdout(JSON.stringify(value, null, 2))
}

function exitCodeFor(error: AgentApiError): number {
  if (error.code === 'authentication_required') return 2
  if (
    error.code === 'stale_artifact_revision' ||
    error.code === 'concurrent_update_conflict' ||
    error.code === 'invalid_transition' ||
    error.code === 'dependency_not_satisfied'
  ) {
    return 3
  }
  return 1
}

/** Resolves the bound project or fails with an actionable binding error. */
async function requireBinding(
  context: CommandContext,
  flags: Record<string, string | true>,
): Promise<ProjectConfig> {
  const explicitProject = typeof flags.project === 'string' ? flags.project : null
  const bound = await readProjectConfig(context.cwd)
  if (explicitProject) {
    if (bound && bound.projectId !== explicitProject) {
      throw new AgentApiError(
        'invalid_project_binding',
        `This repository is bound to project ${bound.projectId}, not ${explicitProject}.`,
        {
          status: 400,
          hint: 'Run `specenter init --project <id>` to re-bind deliberately.',
        },
      )
    }
    if (bound) return bound
    return { projectId: explicitProject, apiUrl: context.apiUrl, apiVersion: AGENT_API_VERSION }
  }
  if (!bound) {
    throw new AgentApiError(
      'invalid_project_binding',
      'This repository is not bound to a Specenter project.',
      { status: 400, hint: 'Run `specenter init --project <project-id>` first.' },
    )
  }
  return bound
}

async function clientFor(context: CommandContext, binding: ProjectConfig) {
  const credentials = await context.store.load()
  return createAgentClient({
    apiUrl: credentials?.apiUrl ?? binding.apiUrl,
    token: credentials?.token ?? null,
    projectId: binding.projectId,
    ...(context.fetch ? { fetch: context.fetch } : {}),
  })
}

function formatProjectInfo(info: ProjectInfo): string[] {
  const yes = (value: boolean) => (value ? 'yes' : 'no')
  return [
    `${info.name} (${info.id})`,
    `  stage:    ${info.planningStage}`,
    `  spec:     ${yes(info.artifacts.spec.available)}  ${info.artifacts.spec.revision ?? ''}`,
    `  ac:       ${yes(info.artifacts.acceptanceCriteria.available)}  ${info.artifacts.acceptanceCriteria.revision ?? ''}`,
    `  design:   ${yes(info.artifacts.design.available)}  (${info.artifacts.design.screenCount} screens)`,
    `  build:    ${yes(info.artifacts.build.available)}  plan ${info.artifacts.build.planRevision ?? '-'} · progress ${info.artifacts.build.progressRevision ?? '-'}`,
  ]
}

/** Revision preconditions and evidence supplied explicitly by the agent. */
function taskMutationInput(flags: Record<string, string | true>): {
  evidence?: string
  expectedProgressRevision?: string
  expectedPlanRevision?: string
} {
  return {
    ...(typeof flags.evidence === 'string' ? { evidence: flags.evidence } : {}),
    ...(typeof flags['expected-progress-revision'] === 'string'
      ? { expectedProgressRevision: flags['expected-progress-revision'] }
      : {}),
    ...(typeof flags['expected-plan-revision'] === 'string'
      ? { expectedPlanRevision: flags['expected-plan-revision'] }
      : {}),
  }
}

function formatTask(task: TaskDetail): string[] {
  const lines = [`${task.displayId} ${task.title}  [${task.status}]`]
  if (task.description) lines.push(`  ${task.description}`)
  if (task.prerequisiteTaskIds.length > 0) {
    lines.push(
      `  depends on: ${task.dependencies.map((d) => `${d.displayId} (${d.status})`).join(', ') || task.prerequisiteTaskIds.join(', ')}`,
    )
  }
  if (task.verificationRequirements.length > 0) {
    lines.push('  verify:')
    for (const item of task.verificationRequirements) lines.push(`    - ${item}`)
  }
  if (task.lastStatusUpdate?.blockedReason) {
    lines.push(`  blocked: ${task.lastStatusUpdate.blockedReason}`)
  }
  if (task.lastStatusUpdate?.evidence) {
    lines.push(`  agent-reported evidence: ${task.lastStatusUpdate.evidence}`)
  }
  return lines
}

/** Runs a command; returns the process exit code. */
export async function runCommand(
  argv: readonly string[],
  context: CommandContext,
): Promise<number> {
  const { positionals, flags } = parseArgs(argv)
  const [group, sub, arg] = positionals
  const json = wantsJson(flags)

  try {
    if (flags.version === true || group === 'version') {
      if (json) printJson(context.stdout, { version: CLI_VERSION, apiVersion: AGENT_API_VERSION })
      else context.stdout(`specenter ${CLI_VERSION} (Agent API ${AGENT_API_VERSION})`)
      return 0
    }
    if (flags.help === true || group === 'help' || !group) {
      context.stdout(HELP_TEXT)
      return 0
    }

    if (group === 'login') {
      const credentials = await login({
        apiUrl: context.apiUrl,
        store: context.store,
        ...(context.fetch ? { fetch: context.fetch } : {}),
        onPrompt: ({ verificationUrl, userCode }) => {
          context.stdout(`Open ${verificationUrl}`)
          context.stdout(`and confirm the code: ${userCode}`)
        },
      })
      if (json) {
        printJson(context.stdout, {
          authenticated: true,
          accountId: credentials.accountId,
          email: credentials.email,
          expiresAt: credentials.tokenExpiresAt,
        })
      } else {
        context.stdout(`Signed in as ${credentials.displayName} <${credentials.email}>`)
      }
      return 0
    }

    if (group === 'logout') {
      const { revoked } = await logout(context.store, context.fetch)
      if (json) printJson(context.stdout, { revoked })
      else context.stdout(revoked ? 'Signed out and revoked the CLI token.' : 'Signed out.')
      return 0
    }

    if (group === 'whoami') {
      const credentials = await context.store.load()
      const payload = await whoami({
        apiUrl: credentials?.apiUrl ?? context.apiUrl,
        token: credentials?.token ?? null,
        ...(context.fetch ? { fetch: context.fetch } : {}),
      })
      if (json) printJson(context.stdout, payload)
      else if (payload.authenticated) {
        context.stdout(`${payload.displayName} <${payload.email}> (${payload.accountId})`)
      } else {
        context.stderr('Not signed in. Run `specenter login`.')
        return 2
      }
      return 0
    }

    if (group === 'doctor') {
      const credentials = await context.store.load()
      const binding = await readProjectConfig(context.cwd)
      const checks: { name: string; ok: boolean; detail: string }[] = [
        { name: 'node', ok: true, detail: process.version },
        { name: 'cli', ok: true, detail: `${CLI_VERSION} (api ${AGENT_API_VERSION})` },
        {
          name: 'credentials',
          ok: Boolean(credentials),
          detail: credentials ? `${credentials.email} @ ${credentials.apiUrl}` : 'not signed in',
        },
        {
          name: 'project-binding',
          ok: Boolean(binding),
          detail: binding ? `${binding.projectId} @ ${binding.apiUrl}` : 'not bound',
        },
      ]
      if (credentials) {
        const client = createAgentClient({
          apiUrl: credentials.apiUrl,
          token: credentials.token,
          ...(context.fetch ? { fetch: context.fetch } : {}),
        })
        try {
          await client.whoami()
          checks.push({ name: 'api', ok: true, detail: 'reachable' })
        } catch (error) {
          checks.push({
            name: 'api',
            ok: false,
            detail: error instanceof Error ? error.message : 'unreachable',
          })
        }
      }
      if (json) printJson(context.stdout, { checks })
      else
        for (const check of checks)
          context.stdout(`${check.ok ? 'ok  ' : 'fail'} ${check.name}: ${check.detail}`)
      return checks.every((check) => check.ok) ? 0 : 1
    }

    if (group === 'init') {
      const projectId = typeof flags.project === 'string' ? flags.project : null
      if (!projectId) {
        context.stderr('Usage: specenter init --project <project-id> [--api <url>]')
        return 1
      }
      const apiUrl =
        typeof flags.api === 'string'
          ? flags.api
          : ((await context.store.load())?.apiUrl ?? context.apiUrl)
      const binding: ProjectConfig = { projectId, apiUrl, apiVersion: AGENT_API_VERSION }
      // Verify the project exists and belongs to the authenticated account
      // before writing the repository binding.
      const client = createAgentClient({
        apiUrl,
        token: (await context.store.load())?.token ?? null,
        projectId,
        ...(context.fetch ? { fetch: context.fetch } : {}),
      })
      const info = await client.projectInfo()
      if (info.id !== projectId) {
        throw new AgentApiError('invalid_project_binding', 'Bound project does not match.', {
          status: 400,
        })
      }
      await writeProjectConfig(context.cwd, binding)
      if (json) printJson(context.stdout, { binding, project: info })
      else context.stdout(`Bound this repository to ${info.name} (${info.id}).`)
      return 0
    }

    // Every remaining command needs a project binding.
    const binding = await requireBinding(context, flags)
    const client = await clientFor(context, binding)

    if (group === 'status') {
      const info = await client.projectInfo()
      const next = await client.nextTask()
      if (json) printJson(context.stdout, { project: info, next: next.task })
      else {
        for (const line of formatProjectInfo(info)) context.stdout(line)
        context.stdout(
          next.task
            ? `Next: ${next.task.displayId} ${next.task.title}`
            : `Next: none (${next.reason})`,
        )
      }
      return 0
    }

    if (group === 'project' && sub === 'info') {
      const info = await client.projectInfo()
      if (json) printJson(context.stdout, info)
      else for (const line of formatProjectInfo(info)) context.stdout(line)
      return 0
    }

    if (group === 'spec' && sub === 'get') {
      const payload = await client.spec()
      if (json) printJson(context.stdout, payload)
      else
        context.stdout(
          payload.artifact.contentType === 'markdown'
            ? String(payload.artifact.content)
            : JSON.stringify(payload.artifact.content, null, 2),
        )
      return 0
    }

    if (group === 'ac' && sub === 'get') {
      const payload = await client.acceptanceCriteria()
      if (json) printJson(context.stdout, payload)
      else for (const item of payload.artifact.criteria) context.stdout(JSON.stringify(item))
      return 0
    }

    if (group === 'design' && sub === 'list') {
      const payload = await client.design()
      if (json) printJson(context.stdout, payload)
      else
        for (const screen of payload.artifact.screens)
          context.stdout(`${screen.id}  ${screen.name}`)
      return 0
    }

    if (group === 'design' && sub === 'get') {
      if (!arg) {
        context.stderr('Usage: specenter design get <screen-id>')
        return 1
      }
      const payload = await client.designScreen(arg)
      if (json) printJson(context.stdout, payload)
      else context.stdout(payload.artifact.html)
      return 0
    }

    if (group === 'tasks' && sub === 'list') {
      const payload = await client.tasks()
      if (json) printJson(context.stdout, payload)
      else
        for (const task of payload.tasks)
          context.stdout(`${task.displayId}  [${task.status}]  ${task.title}`)
      return 0
    }

    if (group === 'tasks' && sub === 'get') {
      if (!arg) {
        context.stderr('Usage: specenter tasks get <task-id>')
        return 1
      }
      const payload = await client.task(arg)
      if (json) printJson(context.stdout, payload)
      else for (const line of formatTask(payload.artifact)) context.stdout(line)
      return 0
    }

    if (group === 'tasks' && sub === 'next') {
      const payload = await client.nextTask()
      if (json) printJson(context.stdout, payload)
      else if (payload.task) for (const line of formatTask(payload.task)) context.stdout(line)
      else context.stdout(`No eligible task: ${payload.reason}`)
      return 0
    }

    if (group === 'tasks' && sub === 'start') {
      if (!arg) return 1
      const payload = await client.transition(arg, {
        status: 'In progress',
        ...taskMutationInput(flags),
      })
      if (json) printJson(context.stdout, payload)
      else
        context.stdout(
          `${payload.task.displayId} → ${payload.task.status}${payload.unchanged ? ' (unchanged)' : ''}`,
        )
      return 0
    }

    if (group === 'tasks' && sub === 'review') {
      if (!arg) return 1
      const payload = await client.transition(arg, {
        status: 'In review',
        ...taskMutationInput(flags),
      })
      if (json) printJson(context.stdout, payload)
      else
        context.stdout(
          `${payload.task.displayId} → ${payload.task.status}${payload.unchanged ? ' (unchanged)' : ''}`,
        )
      return 0
    }

    if (group === 'tasks' && sub === 'complete') {
      if (!arg) return 1
      const payload = await client.transition(arg, {
        status: 'Done',
        ...taskMutationInput(flags),
      })
      if (json) printJson(context.stdout, payload)
      else
        context.stdout(
          `${payload.task.displayId} → ${payload.task.status}${payload.unchanged ? ' (unchanged)' : ''}`,
        )
      return 0
    }

    if (group === 'tasks' && sub === 'block') {
      if (!arg) return 1
      const reason = typeof flags.reason === 'string' ? flags.reason : null
      if (!reason) {
        context.stderr('Usage: specenter tasks block <task-id> --reason "<reason>"')
        return 1
      }
      const input = taskMutationInput(flags)
      const payload = await client.block(arg, {
        reason,
        ...(input.expectedProgressRevision
          ? { expectedProgressRevision: input.expectedProgressRevision }
          : {}),
        ...(input.expectedPlanRevision ? { expectedPlanRevision: input.expectedPlanRevision } : {}),
      })
      if (json) printJson(context.stdout, payload)
      else context.stdout(`${payload.task.displayId} blocked: ${reason}`)
      return 0
    }

    context.stderr(`Unknown command: ${positionals.join(' ')}\n`)
    context.stderr(HELP_TEXT)
    return 1
  } catch (error) {
    if (error instanceof AgentApiError) {
      if (json) {
        printJson(context.stdout, {
          error: {
            code: error.code,
            message: error.message,
            ...(error.hint ? { hint: error.hint } : {}),
          },
        })
      } else {
        context.stderr(`error: ${error.message} (${error.code})`)
        if (error.hint) context.stderr(`hint: ${error.hint}`)
      }
      return exitCodeFor(error)
    }
    context.stderr(`error: ${error instanceof Error ? error.message : String(error)}`)
    return 1
  }
}

export const HELP_TEXT = `Specenter CLI ${CLI_VERSION} — Agent API ${AGENT_API_VERSION}

Usage:
  specenter <command> [options]

Authentication:
  specenter login                 Sign in with browser approval (device code)
  specenter logout                Revoke the CLI token and clear local credentials
  specenter whoami [--json]       Show the authenticated account
  specenter doctor [--json]       Check runtime, credentials, binding and API reachability

Project binding (repository-local, non-secret):
  specenter init --project <id>   Bind this repository to a project
  specenter project info [--json] Show project stage and artifact availability
  specenter status [--json]       Project summary plus the next eligible task

Artifacts:
  specenter spec get [--json]
  specenter ac get [--json]
  specenter design list [--json]
  specenter design get <screen-id> [--json]
  specenter tasks list [--json]
  specenter tasks get <task-id> [--json]

Dependency-aware task lifecycle:
  specenter tasks next [--json]           Next eligible task (dependencies met)
  specenter tasks start <task-id>         Mark In progress
  specenter tasks review <task-id>        Mark In review (--evidence "...")
  specenter tasks complete <task-id>      Mark Done (--evidence "...")
  specenter tasks block <task-id> --reason "<reason>"

Task mutation options:
  --evidence "<text>"              Agent-reported implementation/verification evidence
  --expected-progress-revision <r> Fail with stale_artifact_revision if progress moved
  --expected-plan-revision <r>     Fail with stale_artifact_revision if the plan changed

Exit codes: 0 ok · 1 error · 2 authentication required · 3 conflict/stale
`
