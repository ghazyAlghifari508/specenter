import { z } from 'zod'

export const MockCliConnectionStateSchema = z.enum([
  'not-connected',
  'awaiting-authorization',
  'authorized',
  'authorization-failed',
  'expired',
  'project-mismatch',
])
export type MockCliConnectionState = z.infer<typeof MockCliConnectionStateSchema>

export const MockCliConnectionSchema = z.object({
  projectId: z.string().min(1),
  state: MockCliConnectionStateSchema,
  connectedProjectId: z.string().min(1).optional(),
  lastCheckedAt: z.string().optional(),
  message: z.string().optional(),
  operationId: z.string().optional(),
  simulated: z.literal(true),
})
export type MockCliConnection = z.infer<typeof MockCliConnectionSchema>

export type MockCliOutcome =
  | 'pending'
  | 'authorized'
  | 'failed'
  | 'expired'
  | 'mismatch'
  | 'unavailable'

export interface MockCliCheckRequest {
  projectId: string
  outcome?: MockCliOutcome
  otherProjectId?: string
  operationId?: string
  delayMs?: number
  signal?: AbortSignal
}

export interface MockCliConnectionService {
  checkAuthorization: (request: MockCliCheckRequest) => Promise<MockCliConnection>
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      resolve()
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Deterministic local contract; never contacts a real CLI or backend. */
export function createMockCliConnectionService({
  defaultOutcome = 'unavailable',
  delayMs = 0,
}: {
  defaultOutcome?: MockCliOutcome
  delayMs?: number
} = {}): MockCliConnectionService {
  return {
    async checkAuthorization(request) {
      await wait(request.delayMs ?? delayMs, request.signal)
      if (request.signal?.aborted) {
        throw new DOMException('Connection check cancelled.', 'AbortError')
      }
      const lastCheckedAt = new Date().toISOString()
      const base = {
        projectId: request.projectId,
        lastCheckedAt,
        operationId: request.operationId,
        simulated: true as const,
      }
      switch (request.outcome ?? defaultOutcome) {
        case 'authorized':
          return { ...base, state: 'authorized', connectedProjectId: request.projectId }
        case 'pending':
          return { ...base, state: 'awaiting-authorization' }
        case 'failed':
          return {
            ...base,
            state: 'authorization-failed',
            message: 'The simulated CLI authorization did not complete.',
          }
        case 'expired':
          return {
            ...base,
            state: 'expired',
            message: 'The simulated CLI connection is no longer available.',
          }
        case 'mismatch':
          return {
            ...base,
            state: 'project-mismatch',
            connectedProjectId: request.otherProjectId ?? 'unrelated-project',
            message: 'The simulated workspace is connected to another project.',
          }
        case 'unavailable':
        default:
          return {
            ...base,
            state: 'authorization-failed',
            message:
              'CLI integration is not available in this frontend build. No local workspace was connected.',
          }
      }
    },
  }
}

export const mockCliConnectionService = createMockCliConnectionService()

const CONNECTION_STORAGE_KEY = 'specenter.mock-cli-connection.v1'

interface StoredConnections {
  version: 1
  projects: Record<string, MockCliConnection>
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readStore(): StoredConnections {
  const storage = getStorage()
  if (!storage) {
    return { version: 1, projects: {} }
  }
  try {
    const raw = storage.getItem(CONNECTION_STORAGE_KEY)
    if (!raw) {
      return { version: 1, projects: {} }
    }
    const parsed = JSON.parse(raw) as Partial<StoredConnections>
    const projects: Record<string, MockCliConnection> = {}
    for (const [projectId, value] of Object.entries(parsed.projects ?? {})) {
      const result = MockCliConnectionSchema.safeParse(value)
      if (result.success && result.data.projectId === projectId) {
        projects[projectId] = result.data
      }
    }
    return { version: 1, projects }
  } catch {
    return { version: 1, projects: {} }
  }
}

export function readMockCliConnection(projectId: string): MockCliConnection | null {
  return readStore().projects[projectId] ?? null
}

export function writeMockCliConnection(connection: MockCliConnection): void {
  const storage = getStorage()
  if (!storage) {
    return
  }
  const store = readStore()
  store.projects[connection.projectId] = connection
  try {
    storage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Simulated preference storage is best effort only.
  }
}

export function clearMockCliConnection(projectId: string): void {
  const storage = getStorage()
  if (!storage) {
    return
  }
  const store = readStore()
  delete store.projects[projectId]
  try {
    storage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Ignore storage failures.
  }
}

export function initialConnectionForProject(
  projectId: string,
  taskCliStatus: 'disconnected' | 'connected' | 'failed',
): MockCliConnection {
  const stored = readMockCliConnection(projectId)
  if (stored) {
    return stored
  }
  if (taskCliStatus === 'failed') {
    return {
      projectId,
      state: 'expired',
      simulated: true,
      message: 'Simulated CLI synchronization previously failed. Reconnect to try again.',
    }
  }
  return { projectId, state: 'not-connected', simulated: true }
}

export function connectionStateLabel(state: MockCliConnectionState): string {
  switch (state) {
    case 'not-connected':
      return 'Not connected'
    case 'awaiting-authorization':
      return 'Awaiting project authorization'
    case 'authorized':
      return 'Project access confirmed'
    case 'authorization-failed':
      return 'Authorization failed'
    case 'expired':
      return 'CLI connection expired'
    case 'project-mismatch':
      return 'Project mismatch'
  }
}
