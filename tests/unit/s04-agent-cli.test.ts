// @vitest-environment node
/**
 * S04 — `@specenter/cli` command, credential and protocol contracts.
 *
 * These tests exercise the CLI through its real command surface with an
 * injected fetch, so argument parsing, project binding, revision/evidence
 * flags, stable exit codes, credential storage and the device login flow are
 * verified without a browser or network.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { login, logout } from '../../packages/cli/src/auth'
import { createAgentClient } from '../../packages/cli/src/client'
import { parseArgs, runCommand } from '../../packages/cli/src/commands'
import {
  createCredentialStore,
  readProjectConfig,
  writeProjectConfig,
  type Credentials,
} from '../../packages/cli/src/config'

interface RecordedRequest {
  url: string
  method: string
  headers: Record<string, string>
  body: unknown
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function createFakeFetch(handler: (request: RecordedRequest) => Response | Promise<Response>): {
  fetch: typeof fetch
  requests: RecordedRequest[]
} {
  const requests: RecordedRequest[] = []
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const headers: Record<string, string> = {}
    new Headers(init?.headers).forEach((value, key) => {
      headers[key] = value
    })
    const rawBody = typeof init?.body === 'string' ? init.body : undefined
    const body: unknown = rawBody ? JSON.parse(rawBody) : undefined
    const request: RecordedRequest = {
      url,
      method: init?.method ?? 'GET',
      headers,
      body,
    }
    requests.push(request)
    return handler(request)
  }) as typeof fetch
  return { fetch: fetchImpl, requests }
}

const credentials: Credentials = {
  apiUrl: 'https://api.specenter.test',
  token: 'sp_test_token_1234567890abcdef',
  tokenExpiresAt: '2027-01-01T00:00:00.000Z',
  scopes: ['project:read', 'tasks:write'],
  accountId: 'acct_1',
  email: 'agent@example.test',
  displayName: 'Agent Owner',
}

let tempDir: string
let stdoutLines: string[]
let stderrLines: string[]

beforeEach(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'specenter-cli-test-'))
  stdoutLines = []
  stderrLines = []
})

afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

function baseContext(overrides: { fetch: typeof fetch; withCredentials?: boolean; cwd?: string }): {
  store: ReturnType<typeof createCredentialStore>
  cwd: string
  apiUrl: string
  stdout: (line: string) => void
  stderr: (line: string) => void
  fetch: typeof fetch
} {
  return {
    store: createCredentialStore({ dir: join(tempDir, 'config') }),
    cwd: overrides.cwd ?? tempDir,
    apiUrl: 'https://api.specenter.test',
    stdout: (line) => stdoutLines.push(line),
    stderr: (line) => stderrLines.push(line),
    fetch: overrides.fetch,
  }
}

async function bindRepo(cwd: string, projectId = 'proj_bound'): Promise<void> {
  await writeProjectConfig(cwd, {
    projectId,
    apiUrl: 'https://api.specenter.test',
    apiVersion: 'v1',
  })
}

describe('CLI argument parsing', () => {
  it('splits positionals from valued and boolean flags', () => {
    const parsed = parseArgs([
      'tasks',
      'complete',
      'task_001',
      '--json',
      '--evidence',
      'tests pass',
      '--expected-plan-revision',
      'plan-2',
    ])
    expect(parsed.positionals).toEqual(['tasks', 'complete', 'task_001'])
    expect(parsed.flags).toEqual({
      json: true,
      evidence: 'tests pass',
      'expected-plan-revision': 'plan-2',
    })
  })
})

describe('credential storage', () => {
  it('stores credentials owner-only and never in the repository binding file', async () => {
    const store = createCredentialStore({ dir: join(tempDir, 'config') })
    await store.save(credentials)
    expect(await store.load()).toEqual(credentials)

    await writeProjectConfig(tempDir, {
      projectId: 'proj_1',
      apiUrl: 'https://api.specenter.test',
      apiVersion: 'v1',
    })
    const bindingText = await readFile(join(tempDir, 'specenter.json'), 'utf8')
    expect(bindingText).not.toContain(credentials.token)
    expect(JSON.parse(bindingText)).toEqual({
      projectId: 'proj_1',
      apiUrl: 'https://api.specenter.test',
      apiVersion: 'v1',
    })
  })

  it('refuses invalid credentials and ignores a corrupted credential file', async () => {
    const store = createCredentialStore({ dir: join(tempDir, 'config') })
    await expect(
      store.save({ ...credentials, token: 'short', apiUrl: 'not-a-url' }),
    ).rejects.toThrow(/invalid CLI credentials/i)

    await store.save(credentials)
    await writeFile(store.path, '{broken json', 'utf8')
    expect(await store.load()).toBeNull()
  })

  it('rejects malformed project bindings instead of trusting the file', async () => {
    await writeFile(
      join(tempDir, 'specenter.json'),
      JSON.stringify({ projectId: 'proj_1', apiUrl: 'javascript:alert(1)', apiVersion: 'v1' }),
      'utf8',
    )
    expect(await readProjectConfig(tempDir)).toBeNull()
  })
})

describe('Agent API client protocol', () => {
  it('scopes every project request with the bound projectId and bearer token', async () => {
    const { fetch, requests } = createFakeFetch(() =>
      jsonResponse(200, {
        projectId: 'proj_bound',
        planRevision: 'plan-1',
        progressRevision: 'progress-1',
        tasks: [],
        phases: [],
      }),
    )
    const client = createAgentClient({
      apiUrl: 'https://api.specenter.test',
      token: credentials.token,
      projectId: 'proj_bound',
      fetch,
    })
    await client.tasks()
    expect(requests[0]?.url).toBe(
      'https://api.specenter.test/api/agent/v1/tasks?projectId=proj_bound',
    )
    expect(requests[0]?.headers.authorization).toBe(`Bearer ${credentials.token}`)
  })

  it('retries a transient 503 and returns the successful response', async () => {
    let calls = 0
    const { fetch, requests } = createFakeFetch(() => {
      calls += 1
      if (calls === 1) return new Response('unavailable', { status: 503 })
      return jsonResponse(200, { id: 'proj_bound', name: 'Project' })
    })
    const client = createAgentClient({
      apiUrl: 'https://api.specenter.test',
      token: credentials.token,
      projectId: 'proj_bound',
      fetch,
      retryDelayMs: 1,
    })
    await expect(client.projectInfo()).resolves.toMatchObject({ id: 'proj_bound' })
    expect(requests).toHaveLength(2)
  })

  it('does not retry a server decision such as a stale revision conflict', async () => {
    const { fetch, requests } = createFakeFetch(() =>
      jsonResponse(409, {
        error: {
          code: 'stale_artifact_revision',
          message: 'The Build progress changed since this command read it.',
          hint: 'Re-run `specenter tasks get <task-id>` to refresh the revision.',
        },
      }),
    )
    const client = createAgentClient({
      apiUrl: 'https://api.specenter.test',
      token: credentials.token,
      projectId: 'proj_bound',
      fetch,
      retryDelayMs: 1,
    })
    await expect(
      client.transition('task_001', {
        status: 'Done',
        expectedProgressRevision: 'progress-1',
      }),
    ).rejects.toMatchObject({ code: 'stale_artifact_revision' })
    expect(requests).toHaveLength(1)
  })
})

describe('task lifecycle commands', () => {
  it('sends revision preconditions, evidence and projectId for start', async () => {
    await bindRepo(tempDir)
    const { fetch, requests } = createFakeFetch(() =>
      jsonResponse(200, {
        projectId: 'proj_bound',
        task: {
          id: 'task_001',
          displayId: 'T-001',
          status: 'In progress',
          prerequisiteTaskIds: [],
          dependencies: [],
          dependents: [],
          eligible: false,
          eligibilityReason: null,
          reviewRequired: false,
          reviewReasons: [],
          featureIds: [],
          sourceRequirementIds: [],
          sourceCriterionIds: [],
          implementationScope: [],
          verificationRequirements: [],
          order: 0,
          title: 'Scaffold',
          description: '',
          priority: null,
          phaseId: null,
          lastStatusUpdate: null,
        },
        planRevision: 'plan-1',
        progressRevision: 'progress-2',
        unchanged: false,
      }),
    )
    const context = baseContext({ fetch })
    const exitCode = await runCommand(
      [
        'tasks',
        'start',
        'task_001',
        '--expected-progress-revision',
        'progress-1',
        '--expected-plan-revision',
        'plan-1',
        '--evidence',
        'Scaffold created',
        '--json',
      ],
      context,
    )
    expect(exitCode).toBe(0)
    expect(requests).toHaveLength(1)
    expect(requests[0]?.url).toBe(
      'https://api.specenter.test/api/agent/v1/tasks/task_001/transition?projectId=proj_bound',
    )
    expect(requests[0]?.body).toEqual({
      status: 'In progress',
      evidence: 'Scaffold created',
      expectedProgressRevision: 'progress-1',
      expectedPlanRevision: 'plan-1',
      projectId: 'proj_bound',
    })
    expect(JSON.parse(stdoutLines.join('\n'))).toMatchObject({
      unchanged: false,
      progressRevision: 'progress-2',
    })
  })

  it('maps a dependency rejection to exit code 3 with an actionable message', async () => {
    await bindRepo(tempDir)
    const { fetch } = createFakeFetch(() =>
      jsonResponse(409, {
        error: {
          code: 'dependency_not_satisfied',
          message: 'T-002 still has incomplete prerequisites.',
          hint: 'Complete prerequisites first: T-001.',
        },
      }),
    )
    const context = baseContext({ fetch })
    // A stored token makes the request authenticated.
    await context.store.save(credentials)
    const exitCode = await runCommand(['tasks', 'start', 'task_002'], context)
    expect(exitCode).toBe(3)
    expect(stderrLines.join('\n')).toContain('dependency_not_satisfied')
    expect(stderrLines.join('\n')).toContain('T-001')
  })

  it('exits 2 and does not send a token when not signed in', async () => {
    await bindRepo(tempDir)
    const { fetch, requests } = createFakeFetch(() =>
      jsonResponse(401, {
        error: { code: 'authentication_required', message: 'Sign in first.' },
      }),
    )
    const context = baseContext({ fetch })
    const exitCode = await runCommand(['tasks', 'list'], context)
    expect(exitCode).toBe(2)
    expect(requests).toHaveLength(1)
    expect(requests[0]?.headers.authorization).toBeUndefined()
    expect(stderrLines.join('\n')).toContain('authentication_required')
  })

  it('refuses an explicit project that conflicts with the bound repository', async () => {
    await bindRepo(tempDir)
    const { fetch, requests } = createFakeFetch(() => jsonResponse(200, {}))
    const context = baseContext({ fetch })
    await context.store.save(credentials)
    const exitCode = await runCommand(['project', 'info', '--project', 'proj_other'], context)
    expect(exitCode).toBe(1)
    expect(requests).toHaveLength(0)
    expect(stderrLines.join('\n')).toContain('invalid_project_binding')
  })

  it('requires a binding before project commands', async () => {
    const { fetch, requests } = createFakeFetch(() => jsonResponse(200, {}))
    const context = baseContext({ fetch })
    await context.store.save(credentials)
    const exitCode = await runCommand(['status'], context)
    expect(exitCode).toBe(1)
    expect(requests).toHaveLength(0)
    expect(stderrLines.join('\n')).toContain('specenter init --project')
  })

  it('block passes the reason and revision preconditions', async () => {
    await bindRepo(tempDir)
    const { fetch, requests } = createFakeFetch(() =>
      jsonResponse(200, {
        projectId: 'proj_bound',
        task: { id: 'task_001', displayId: 'T-001', status: 'To do' },
        planRevision: 'plan-1',
        progressRevision: 'progress-3',
        unchanged: false,
      }),
    )
    const context = baseContext({ fetch })
    await context.store.save(credentials)
    const exitCode = await runCommand(
      [
        'tasks',
        'block',
        'task_001',
        '--reason',
        'Waiting for credentials',
        '--expected-plan-revision',
        'plan-1',
      ],
      context,
    )
    expect(exitCode).toBe(0)
    expect(requests[0]?.body).toMatchObject({
      reason: 'Waiting for credentials',
      expectedPlanRevision: 'plan-1',
      projectId: 'proj_bound',
    })
  })
})

describe('authentication commands', () => {
  it('logout revokes the bearer session then clears local credentials', async () => {
    const store = createCredentialStore({ dir: join(tempDir, 'config') })
    await store.save(credentials)
    const { fetch, requests } = createFakeFetch(() => jsonResponse(200, { success: true }))

    const result = await logout(store, fetch)
    expect(result).toEqual({ revoked: true })
    expect(requests[0]?.url).toBe('https://api.specenter.test/api/auth/sign-out')
    expect(requests[0]?.headers.authorization).toBe(`Bearer ${credentials.token}`)
    expect(await store.load()).toBeNull()
  })

  it('login polls through pending approval and stores the resolved account', async () => {
    const store = createCredentialStore({ dir: join(tempDir, 'config') })
    let tokenCalls = 0
    const { fetch, requests } = createFakeFetch((request) => {
      if (request.url.endsWith('/api/auth/device/code')) {
        return jsonResponse(200, {
          device_code: 'device_code_123',
          user_code: 'ABCD1234',
          verification_uri: 'https://app.specenter.test/device',
          verification_uri_complete: 'https://app.specenter.test/device?user_code=ABCD1234',
          expires_in: 600,
          interval: 1,
        })
      }
      if (request.url.endsWith('/api/auth/device/token')) {
        tokenCalls += 1
        if (tokenCalls === 1) {
          return jsonResponse(400, { error: 'authorization_pending' })
        }
        return jsonResponse(200, {
          access_token: credentials.token,
          token_type: 'Bearer',
          expires_in: 3600,
          scope: 'project:read tasks:write',
        })
      }
      if (request.url.endsWith('/api/agent/v1/whoami')) {
        return jsonResponse(200, {
          authenticated: true,
          accountId: credentials.accountId,
          email: credentials.email,
          displayName: credentials.displayName,
          tokenExpiresAt: null,
          tokenScopes: ['project:read', 'tasks:write'],
        })
      }
      return jsonResponse(404, { error: 'not_found' })
    })

    const prompts: { verificationUrl: string; userCode: string }[] = []
    const saved = await login({
      apiUrl: 'https://api.specenter.test',
      store,
      fetch,
      pollIntervalSeconds: 0.001,
      sleep: async () => undefined,
      onPrompt: (info) =>
        prompts.push({ verificationUrl: info.verificationUrl, userCode: info.userCode }),
    })

    expect(prompts).toEqual([
      {
        verificationUrl: 'https://app.specenter.test/device?user_code=ABCD1234',
        userCode: 'ABCD1234',
      },
    ])
    expect(saved).toMatchObject({
      token: credentials.token,
      accountId: credentials.accountId,
      email: credentials.email,
      scopes: ['project:read', 'tasks:write'],
    })
    expect(await store.load()).toMatchObject({ token: credentials.token })
    expect(tokenCalls).toBe(2)
    expect(requests.some((request) => request.url.endsWith('/api/auth/device/token'))).toBe(true)
  })

  it('login reports a denied authorization without storing credentials', async () => {
    const store = createCredentialStore({ dir: join(tempDir, 'config') })
    const { fetch } = createFakeFetch((request) => {
      if (request.url.endsWith('/api/auth/device/code')) {
        return jsonResponse(200, {
          device_code: 'device_code_123',
          user_code: 'ABCD1234',
          verification_uri: 'https://app.specenter.test/device',
          expires_in: 600,
          interval: 1,
        })
      }
      return jsonResponse(400, { error: 'access_denied' })
    })
    await expect(
      login({
        apiUrl: 'https://api.specenter.test',
        store,
        fetch,
        pollIntervalSeconds: 0.001,
        sleep: async () => undefined,
        onPrompt: () => undefined,
      }),
    ).rejects.toThrow(/denied/i)
    expect(await store.load()).toBeNull()
  })
})
