import {
  AGENT_API_VERSION,
  CLI_VERSION,
  CLI_ERROR_CODES,
  type CliErrorCode,
  type ProjectInfo,
  type TaskListPayload,
  type NextTaskPayload,
  type TaskDetail,
  type TaskMutationPayload,
  type ArtifactPayload,
  type WhoamiPayload,
} from './contracts.js'

/** A typed Agent API failure with a stable code, message and optional recovery hint. */
export class AgentApiError extends Error {
  readonly code: CliErrorCode
  readonly hint: string | undefined
  readonly status: number

  constructor(code: CliErrorCode, message: string, options: { status: number; hint?: string }) {
    super(message)
    this.name = 'AgentApiError'
    this.code = code
    this.status = options.status
    this.hint = options.hint
  }
}

export interface ClientOptions {
  apiUrl: string
  token: string | null
  /** Bound project id; the server enforces ownership for every project command. */
  projectId?: string | null
  fetch?: typeof fetch
  /** Milliseconds to wait between transient retries. */
  retryDelayMs?: number
  maxAttempts?: number
}

function isCliErrorCode(value: unknown): value is CliErrorCode {
  return typeof value === 'string' && (CLI_ERROR_CODES as readonly string[]).includes(value)
}

async function delay(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })
}

export function createAgentClient(options: ClientOptions) {
  const fetchImpl = options.fetch ?? fetch
  const retryDelayMs = options.retryDelayMs ?? 300
  const maxAttempts = options.maxAttempts ?? 3
  const base = options.apiUrl.replace(/\/+$/, '')

  const projectId = options.projectId ?? null

  async function request<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    methodOptions: { allowRetry?: boolean; projectScoped?: boolean } = {},
  ): Promise<T> {
    const projectScoped = methodOptions.projectScoped !== false
    const withProjectQuery = (inputPath: string): string => {
      if (!projectScoped || !projectId) return inputPath
      const separator = inputPath.includes('?') ? '&' : '?'
      return `${inputPath}${separator}projectId=${encodeURIComponent(projectId)}`
    }
    const requestBody =
      body !== undefined && projectScoped && projectId && typeof body === 'object' && body !== null
        ? { ...(body as Record<string, unknown>), projectId }
        : body
    const url = `${base}/api/agent/${AGENT_API_VERSION}${withProjectQuery(path)}`
    const headers: Record<string, string> = {
      accept: 'application/json',
      'x-specenter-cli-version': CLI_VERSION,
      'x-specenter-api-version': AGENT_API_VERSION,
    }
    if (options.token) headers.authorization = `Bearer ${options.token}`
    if (requestBody !== undefined) headers['content-type'] = 'application/json'

    let lastError: unknown = null
    const attempts = methodOptions.allowRetry === false ? 1 : maxAttempts
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        const response = await fetchImpl(url, {
          method,
          headers,
          ...(requestBody !== undefined ? { body: JSON.stringify(requestBody) } : {}),
        })
        const text = await response.text()
        let parsed: unknown = null
        if (text.length > 0) {
          try {
            parsed = JSON.parse(text)
          } catch {
            parsed = null
          }
        }
        if (response.ok) {
          return parsed as T
        }
        const errorBody =
          parsed && typeof parsed === 'object' && 'error' in parsed
            ? (parsed as { error: { code?: unknown; message?: unknown; hint?: unknown } }).error
            : null
        const code = isCliErrorCode(errorBody?.code) ? errorBody.code : null
        // Retry only transient server/network conditions, never a decision the
        // server made about the request (auth, binding, transition, revision).
        const transient =
          !code && (response.status === 502 || response.status === 503 || response.status === 504)
        if (transient && attempt < attempts) {
          await delay(retryDelayMs * attempt)
          continue
        }
        throw new AgentApiError(
          code ?? (response.status === 401 ? 'authentication_required' : 'unavailable'),
          typeof errorBody?.message === 'string'
            ? errorBody.message
            : `Agent API returned HTTP ${response.status}.`,
          {
            status: response.status,
            ...(typeof errorBody?.hint === 'string' ? { hint: errorBody.hint } : {}),
          },
        )
      } catch (error) {
        if (error instanceof AgentApiError) throw error
        lastError = error
        if (attempt < attempts) {
          await delay(retryDelayMs * attempt)
          continue
        }
      }
    }
    throw new AgentApiError('unavailable', `Could not reach the Specenter Agent API at ${base}.`, {
      status: 0,
      hint:
        lastError instanceof Error
          ? `Check SPECENTER_API_URL and that the server is running (${lastError.message}).`
          : 'Check SPECENTER_API_URL and that the server is running.',
    })
  }

  return {
    async whoami(): Promise<WhoamiPayload> {
      return request('GET', '/whoami', undefined, { allowRetry: false, projectScoped: false })
    },
    async projectInfo(): Promise<ProjectInfo> {
      return request('GET', '/project')
    },
    async spec(): Promise<ArtifactPayload<{ contentType: string; content: unknown }>> {
      return request('GET', '/spec')
    },
    async acceptanceCriteria(): Promise<
      ArtifactPayload<{ revision: string; criteria: unknown[] }>
    > {
      return request('GET', '/ac')
    },
    async design(): Promise<
      ArtifactPayload<{ direction: unknown; screens: { id: string; name: string }[] }>
    > {
      return request('GET', '/design')
    },
    async designScreen(
      screenId: string,
    ): Promise<ArtifactPayload<{ id: string; name: string; html: string }>> {
      return request('GET', `/design/screens/${encodeURIComponent(screenId)}`)
    },
    async tasks(): Promise<TaskListPayload> {
      return request('GET', '/tasks')
    },
    async task(taskId: string): Promise<ArtifactPayload<TaskDetail>> {
      return request('GET', `/tasks/${encodeURIComponent(taskId)}`)
    },
    async nextTask(): Promise<NextTaskPayload> {
      return request('GET', '/tasks/next')
    },
    async transition(
      taskId: string,
      input: {
        status: string
        evidence?: string
        expectedProgressRevision?: string | null
        expectedPlanRevision?: string | null
      },
    ): Promise<TaskMutationPayload> {
      return request('POST', `/tasks/${encodeURIComponent(taskId)}/transition`, input, {
        allowRetry: false,
      })
    },
    async block(
      taskId: string,
      input: {
        reason: string
        expectedProgressRevision?: string | null
        expectedPlanRevision?: string | null
      },
    ): Promise<TaskMutationPayload> {
      return request('POST', `/tasks/${encodeURIComponent(taskId)}/block`, input, {
        allowRetry: false,
      })
    },
  }
}

export type AgentClient = ReturnType<typeof createAgentClient>
