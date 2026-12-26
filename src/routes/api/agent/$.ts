import { createFileRoute } from '@tanstack/react-router'
import type { AgentTaskMutationOptions } from '@/server/agent/operations'
import { createFixedWindowRateLimiter } from '@/server/contact/rate-limit'
import { createServerLogger } from '@/server/logger'

const log = createServerLogger({ name: 'agent-api' })

/**
 * Operational abuse protection for the Agent API: a bounded process-local
 * fixed window per account (or client IP for unauthenticated requests),
 * reusing the existing limiter. It is not a distributed quota.
 */
const agentLimiter = createFixedWindowRateLimiter({ windowMs: 60_000, max: 240 })

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown'
  return request.headers.get('x-real-ip') ?? 'unknown'
}

/**
 * Specenter Agent API v1.
 *
 * A versioned, bearer-authenticated HTTP surface used by `@specenter/cli`.
 * Every route resolves the account from the validated bearer session and
 * enforces project ownership; the request body carries only project/task
 * identities and validated action input.
 *
 * Versioned base: /api/agent/v1/*. An unknown API version returns a stable
 * `api_version_incompatible` error so older CLIs fail with actionable output.
 */

const SUPPORTED_VERSION = 'v1'

interface AgentErrorShape {
  code: string
  message: string
  hint?: string
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'x-specenter-api-version': SUPPORTED_VERSION,
    },
  })
}

function errorJson(
  error: AgentErrorShape,
  status: number,
  headers: Record<string, string> = {},
): Response {
  const response = json({ error }, status)
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value)
  return response
}

function statusForCode(code: string): number {
  switch (code) {
    case 'authentication_required':
      return 401
    case 'access_denied':
      return 403
    case 'project_not_found':
    case 'task_not_found':
      return 404
    case 'invalid_project_binding':
    case 'invalid_request':
    case 'api_version_incompatible':
      return 400
    case 'dependency_not_satisfied':
    case 'invalid_transition':
    case 'stale_artifact_revision':
    case 'concurrent_update_conflict':
      return 409
    case 'rate_limited':
      return 429
    default:
      return 503
  }
}

async function handleRequest(request: Request, path: string): Promise<Response> {
  const method = request.method.toUpperCase()
  const segments = path.split('/').filter((part) => part.length > 0)
  const [version, ...rest] = segments

  if (version !== SUPPORTED_VERSION) {
    return errorJson(
      {
        code: 'api_version_incompatible',
        message: `Unsupported Agent API version: ${version ?? 'none'}.`,
        hint: `This server supports ${SUPPORTED_VERSION}. Upgrade the CLI.`,
      },
      400,
    )
  }

  const [resource, id, action] = rest
  const { requireAgentActor, AgentAuthError } = await import('@/server/agent/auth')
  const operations = await import('@/server/agent/operations')
  const { AgentOperationError } = operations

  let scope: {
    accountId: string
    email: string
    displayName: string
    tokenExpiresAt: string | null
  }
  try {
    const actor = await requireAgentActor(request)
    scope = {
      accountId: actor.accountId,
      email: actor.email,
      displayName: actor.displayName,
      tokenExpiresAt: actor.tokenExpiresAt,
    }
  } catch (error) {
    const limited = agentLimiter.consume(`agent:anon:${clientIp(request)}`)
    if (!limited.allowed) {
      return errorJson(
        {
          code: 'rate_limited',
          message: 'Too many failed Agent API requests.',
          hint: `Retry after ${Math.ceil(limited.retryAfterMs / 1000)} seconds.`,
        },
        429,
        { 'retry-after': String(Math.ceil(limited.retryAfterMs / 1000)) },
      )
    }
    if (error instanceof AgentAuthError) {
      return errorJson({ code: error.code, message: error.message }, statusForCode(error.code))
    }
    log.error({ err: error }, 'Agent API authentication failed')
    return errorJson({ code: 'unavailable', message: 'Authentication could not be verified.' }, 503)
  }

  const rate = agentLimiter.consume(`agent:${scope.accountId}`)
  if (!rate.allowed) {
    return errorJson(
      {
        code: 'rate_limited',
        message: 'Too many Agent API requests for this account.',
        hint: `Retry after ${Math.ceil(rate.retryAfterMs / 1000)} seconds.`,
      },
      429,
      { 'retry-after': String(Math.ceil(rate.retryAfterMs / 1000)) },
    )
  }

  // The bound project id comes from the query string or the request body.
  let body: Record<string, unknown> = {}
  if (method === 'POST') {
    try {
      const parsed: unknown = await request.json()
      if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>
    } catch {
      return errorJson({ code: 'invalid_request', message: 'Request body must be JSON.' }, 400)
    }
  }
  const url = new URL(request.url)
  const projectId =
    typeof body.projectId === 'string'
      ? body.projectId
      : (url.searchParams.get('projectId') ?? url.searchParams.get('project') ?? '')

  try {
    if (resource === 'whoami' && method === 'GET') {
      return json({
        authenticated: true,
        accountId: scope.accountId,
        email: scope.email,
        displayName: scope.displayName,
        tokenExpiresAt: scope.tokenExpiresAt,
        tokenScopes: ['project:read', 'tasks:write'],
      })
    }

    if (!projectId) {
      return errorJson(
        {
          code: 'invalid_project_binding',
          message: 'A projectId is required.',
          hint: 'Bind the repository with `specenter init --project <id>`.',
        },
        400,
      )
    }

    if (resource === 'project' && method === 'GET') {
      return json(await operations.getAgentProjectInfo(scope, projectId))
    }
    if (resource === 'spec' && method === 'GET') {
      return json(await operations.getAgentSpec(scope, projectId))
    }
    if (resource === 'ac' && method === 'GET') {
      return json(await operations.getAgentAcceptanceCriteria(scope, projectId))
    }
    if (resource === 'design' && method === 'GET' && !id) {
      return json(await operations.getAgentDesign(scope, projectId))
    }
    if (resource === 'design' && id === 'screens' && action && method === 'GET') {
      return json(await operations.getAgentDesignScreen(scope, projectId, action))
    }
    if (resource === 'tasks' && method === 'GET' && !id) {
      return json(await operations.listAgentTasks(scope, projectId))
    }
    if (resource === 'tasks' && id === 'next' && method === 'GET') {
      return json(await operations.getAgentNextTask(scope, projectId))
    }
    if (resource === 'tasks' && id && !action && method === 'GET') {
      return json(await operations.getAgentTask(scope, projectId, id))
    }
    if (resource === 'tasks' && id && action === 'transition' && method === 'POST') {
      const status = typeof body.status === 'string' ? body.status : ''
      const mutationOptions: AgentTaskMutationOptions = {
        ...(typeof body.evidence === 'string' ? { evidence: body.evidence } : {}),
        ...(typeof body.expectedProgressRevision === 'string'
          ? { expectedProgressRevision: body.expectedProgressRevision }
          : {}),
        ...(typeof body.expectedPlanRevision === 'string'
          ? { expectedPlanRevision: body.expectedPlanRevision }
          : {}),
      }
      if (status === 'In progress') {
        return json(await operations.startAgentTask(scope, projectId, id, mutationOptions))
      }
      if (status === 'In review') {
        return json(await operations.reviewAgentTask(scope, projectId, id, mutationOptions))
      }
      if (status === 'Done') {
        return json(await operations.completeAgentTask(scope, projectId, id, mutationOptions))
      }
      return errorJson(
        {
          code: 'invalid_transition',
          message: `Unsupported target status: ${status || '(none)'}.`,
          hint: 'Use In progress, In review or Done.',
        },
        409,
      )
    }
    if (resource === 'tasks' && id && action === 'block' && method === 'POST') {
      const reason = typeof body.reason === 'string' ? body.reason : ''
      return json(
        await operations.blockAgentTask(scope, projectId, id, reason, {
          ...(typeof body.expectedProgressRevision === 'string'
            ? { expectedProgressRevision: body.expectedProgressRevision }
            : {}),
          ...(typeof body.expectedPlanRevision === 'string'
            ? { expectedPlanRevision: body.expectedPlanRevision }
            : {}),
        }),
      )
    }

    return errorJson({ code: 'invalid_request', message: 'Unknown Agent API route.' }, 404)
  } catch (error) {
    if (error instanceof AgentOperationError) {
      return errorJson(
        {
          code: error.code,
          message: error.message,
          ...(error.hint ? { hint: error.hint } : {}),
        },
        statusForCode(error.code),
      )
    }
    log.error({ err: error, resource: rest.join('/') }, 'Agent API operation failed')
    return errorJson(
      { code: 'unavailable', message: 'The Agent API request could not be completed.' },
      503,
    )
  }
}

export const Route = createFileRoute('/api/agent/$')({
  server: {
    handlers: {
      GET: ({ request }) => {
        const url = new URL(request.url)
        const path = url.pathname.replace(/^\/api\/agent\/?/, '')
        return handleRequest(request, path)
      },
      POST: ({ request }) => {
        const url = new URL(request.url)
        const path = url.pathname.replace(/^\/api\/agent\/?/, '')
        return handleRequest(request, path)
      },
    },
  },
})
