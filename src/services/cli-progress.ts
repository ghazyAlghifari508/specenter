import type { TaskProgressEvent } from '@/schemas/task'

export interface CliProgressRequest {
  projectId: string
  artifactId: string
  artifactSlug: string
  afterEventId?: string
  availableTaskIds: string[]
  planRevision: string
  lastSequence?: number
  delayMs?: number
  signal?: AbortSignal
  simulateOutcome?: 'failure' | 'warning' | 'duplicate' | 'obsolete'
}

export interface CliProgressResponse {
  events: TaskProgressEvent[]
  connection: 'connected' | 'disconnected'
  error?: { code: string; message: string }
}

export interface CliProgressService {
  waitForEvents: (request: CliProgressRequest) => Promise<CliProgressResponse>
}
