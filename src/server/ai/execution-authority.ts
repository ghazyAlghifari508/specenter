import '@tanstack/react-start/server-only'
import { hostname } from 'node:os'

/**
 * Authority over one claimed execution. `generation` is a fencing token: it
 * advances on every claim or recovery transition, so a worker that lost
 * ownership can never commit authoritative operation state with a stale value.
 */
export interface ExecutionAuthority {
  owner: string
  generation: number
}

/** Unique identity for one execution owner (worker process or interactive request). */
export function createExecutionOwnerId(scope: 'worker' | 'interactive' = 'worker'): string {
  return `${scope}:${hostname()}:${process.pid}:${globalThis.crypto.randomUUID()}`
}

export function executionAuthorityFor(row: {
  executionOwner: string | null
  executionGeneration: number
}): ExecutionAuthority | null {
  if (!row.executionOwner) return null
  return { owner: row.executionOwner, generation: row.executionGeneration }
}
