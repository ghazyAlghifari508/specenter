import '@tanstack/react-start/server-only'
import { createHash } from 'node:crypto'
import { and, eq, isNull } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { stableJson } from '@/lib/stable-json'
import type { ConfirmedDiscoveryContext, DiscoveryDraft } from '@/schemas/discovery'
import type { ProjectPlatform } from '@/schemas/project'
import { resolveLegacyProjectPlatform } from '@/features/projects/domain/project-platform'
import {
  computeDiscoveryRevision,
  computeStackRevision,
  type ProjectTechStackDraft,
} from '@/schemas/tech-stack'
import {
  InitialPrdHandoffSchema,
  ProjectFeatureCanvasStateSchema,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  parseStoredConfirmedDiscovery,
  parseStoredDiscoveryDraft,
  parseStoredTechStackDraft,
} from '@/server/projects/records'
import type { ProjectRow } from '@/server/projects/store'
import { AiOperationError } from './errors'
import { AI_MAX_TRANSIENT_INPUT_BYTES } from './operation-definitions'

export interface AuthorizedAiProjectContext {
  row: ProjectRow
  discoveryDraft: DiscoveryDraft | null
  confirmedDiscovery: ConfirmedDiscoveryContext | null
  techStackDraft: ProjectTechStackDraft | null
}

/**
 * Canonical project platform for AI planning context. Uses the stored
 * first-class value; legacy rows without one resolve from their stored
 * project context instead of being silently treated as Web.
 */
export function resolveContextProjectPlatform(
  context: AuthorizedAiProjectContext,
): ProjectPlatform {
  if (context.row.platform === 'web' || context.row.platform === 'mobile') {
    return context.row.platform
  }
  return resolveLegacyProjectPlatform({
    name: context.row.name,
    description: context.row.description,
    confirmedDiscovery: context.confirmedDiscovery,
    discoveryDraft: context.discoveryDraft,
    techStackDraft: context.techStackDraft,
  })
}

export function sha256Fingerprint(value: unknown): string {
  return createHash('sha256').update(stableJson(value)).digest('hex')
}

export function assertTransientPayloadWithinLimit(value: unknown): void {
  const bytes = Buffer.byteLength(stableJson(value), 'utf8')
  if (bytes > AI_MAX_TRANSIENT_INPUT_BYTES) {
    throw new AiOperationError('invalid', 'The AI request input is too large.', {
      retryable: false,
    })
  }
}

/**
 * Loads an owner-scoped active project for AI execution. Missing, foreign, and
 * deleted projects are indistinguishable (`not-found`); archived projects and
 * workspace-locked planning return their existing domain failure reasons.
 */
export async function resolveAuthorizedAiProject(
  accountId: string,
  projectId: string,
): Promise<AuthorizedAiProjectContext> {
  return loadAuthorizedAiProject(accountId, projectId, { allowWorkspace: false })
}

/**
 * Spec generation runs before the workspace transition (stage `features`) and
 * recovery may run after it. Workspace document editing is a separate
 * permission from the initial-planning lock, which stays enforced elsewhere.
 */
export async function resolveAuthorizedSpecProject(
  accountId: string,
  projectId: string,
): Promise<AuthorizedAiProjectContext> {
  return loadAuthorizedAiProject(accountId, projectId, { allowWorkspace: true })
}

async function loadAuthorizedAiProject(
  accountId: string,
  projectId: string,
  options: { allowWorkspace: boolean },
): Promise<AuthorizedAiProjectContext> {
  const [row] = await getDatabase()
    .select()
    .from(schema.projects)
    .where(
      and(
        eq(schema.projects.id, projectId),
        eq(schema.projects.ownerId, accountId),
        isNull(schema.projects.deletedAt),
      ),
    )
    .limit(1)

  if (!row) {
    throw new AiOperationError('not-found', 'The requested project was not found.', {
      retryable: false,
    })
  }
  if (row.lifecycle !== 'active') {
    throw new AiOperationError('archived', 'Archived projects cannot use AI generation.', {
      retryable: false,
    })
  }
  if (row.planningStage === 'workspace' && !options.allowWorkspace) {
    throw new AiOperationError('planning-locked', 'Planning is locked for this project.', {
      retryable: false,
    })
  }

  try {
    return {
      row,
      discoveryDraft: parseStoredDiscoveryDraft(row),
      confirmedDiscovery: parseStoredConfirmedDiscovery(row),
      techStackDraft: parseStoredTechStackDraft(row),
    }
  } catch {
    throw new AiOperationError(
      'unavailable',
      'Stored project planning data is invalid and cannot be used for AI generation.',
      { retryable: false },
    )
  }
}

/** Discovery AI operations are valid only while Discovery is still the active planning stage. */
export function requireDiscoveryPlanningStage(context: AuthorizedAiProjectContext): void {
  if (context.row.planningStage !== 'idea' && context.row.planningStage !== 'discovery') {
    throw new AiOperationError(
      'stale',
      'Discovery is already complete for this project. Refresh and continue from the current stage.',
      { retryable: false },
    )
  }
}

/**
 * Owner-scoped authorization for workspace-stage artifact operations.
 *
 * This is deliberately separate from `resolveAuthorizedAiProject`, whose
 * planning lock protects *initial planning* mutations. Editing or generating
 * workspace documents is a different permission: it requires a project that
 * already completed planning. The initial-planning lock is not weakened.
 */
export async function resolveAuthorizedWorkspaceProject(
  accountId: string,
  projectId: string,
): Promise<AuthorizedAiProjectContext> {
  const context = await loadAuthorizedAiProject(accountId, projectId, { allowWorkspace: true })
  if (context.row.planningStage !== 'workspace') {
    throw new AiOperationError('invalid', 'The project has not completed initial planning yet.', {
      retryable: false,
    })
  }
  return context
}

/** Runtime-parses a stored Feature Canvas; corrupted data is `unavailable`. */
export function parseStoredFeatureCanvas(row: ProjectRow) {
  if (row.featureCanvasState === null || row.featureCanvasState === undefined) return null
  const parsed = ProjectFeatureCanvasStateSchema.safeParse(row.featureCanvasState)
  if (!parsed.success || parsed.data.projectId !== row.id) {
    throw new AiOperationError('unavailable', 'Stored Feature Canvas is invalid.', {
      retryable: false,
    })
  }
  return parsed.data
}

/** Runtime-parses the stored Initial PRD Handoff; corrupted data is `unavailable`. */
export function parseStoredInitialPrdHandoff(row: ProjectRow) {
  if (row.initialPrdHandoff === null || row.initialPrdHandoff === undefined) return null
  const parsed = InitialPrdHandoffSchema.safeParse(row.initialPrdHandoff)
  if (!parsed.success || parsed.data.projectId !== row.id) {
    throw new AiOperationError('unavailable', 'Stored Initial PRD Handoff is invalid.', {
      retryable: false,
    })
  }
  return parsed.data
}

export function requireCanonicalConfirmedDiscovery(
  context: AuthorizedAiProjectContext,
): ConfirmedDiscoveryContext {
  if (!context.confirmedDiscovery) {
    throw new AiOperationError(
      'invalid',
      'Complete Discovery before requesting Tech Stack recommendations.',
      { retryable: false },
    )
  }
  return context.confirmedDiscovery
}

export function computePersistedStackRevision(draft: ProjectTechStackDraft | null): string | null {
  if (!draft) return null
  return computeStackRevision({
    architectureMode: draft.architectureMode,
    categories: draft.categories,
    selections: draft.selections,
    customTechnologies: draft.customTechnologies,
  })
}

/**
 * Re-validates mutable Discovery context before returning an AI result.
 * A newer Discovery save during generation invalidates the result (`stale`).
 */
export async function verifyDiscoverySourceFresh(options: {
  accountId: string
  projectId: string
  expectedWriteRevision: number | null
  expectedConfirmedRevision?: string | null
}): Promise<AuthorizedAiProjectContext> {
  const context = await resolveAuthorizedAiProject(options.accountId, options.projectId)
  if (
    options.expectedWriteRevision !== null &&
    context.row.discoveryWriteRevision !== options.expectedWriteRevision
  ) {
    throw new AiOperationError(
      'stale',
      'Discovery changed while the AI request was running. Refresh and try again.',
      { retryable: false },
    )
  }
  if (options.expectedConfirmedRevision) {
    if (
      !context.confirmedDiscovery ||
      computeDiscoveryRevision(context.confirmedDiscovery) !== options.expectedConfirmedRevision
    ) {
      throw new AiOperationError(
        'stale',
        'Discovery requirements changed while the AI request was running. Refresh and try again.',
        { retryable: false },
      )
    }
  }
  return context
}

/**
 * Re-validates confirmed Discovery and persisted Tech Stack context before
 * returning a recommendation. A changed source or stack revision rejects the
 * result (`stale`); the caller keeps existing accepted selections.
 */
export async function verifyTechStackSourceFresh(options: {
  accountId: string
  projectId: string
  expectedDiscoveryRevision: string
  expectedStackWriteRevision: number | null
  expectedProjectRevision?: number | null
  expectedStackRevision?: string | null
}): Promise<AuthorizedAiProjectContext> {
  const context = await resolveAuthorizedAiProject(options.accountId, options.projectId)
  const confirmed = requireCanonicalConfirmedDiscovery(context)
  if (
    options.expectedProjectRevision !== undefined &&
    options.expectedProjectRevision !== null &&
    context.row.revision !== options.expectedProjectRevision
  ) {
    throw new AiOperationError(
      'stale',
      'Project details changed while the AI request was running. Refresh and try again.',
      { retryable: false },
    )
  }
  if (computeDiscoveryRevision(confirmed) !== options.expectedDiscoveryRevision) {
    throw new AiOperationError(
      'stale',
      'Discovery requirements changed while the AI request was running. Refresh and try again.',
      { retryable: false },
    )
  }
  if (
    options.expectedStackWriteRevision !== null &&
    context.row.techStackWriteRevision !== options.expectedStackWriteRevision
  ) {
    throw new AiOperationError(
      'stale',
      'Tech Stack changed while the AI request was running. Refresh and try again.',
      { retryable: false },
    )
  }
  if (options.expectedStackRevision) {
    const currentStackRevision = computePersistedStackRevision(context.techStackDraft)
    if (currentStackRevision !== options.expectedStackRevision) {
      throw new AiOperationError(
        'stale',
        'Tech Stack changed while the AI request was running. Refresh and try again.',
        { retryable: false },
      )
    }
  }
  return context
}

export function discoverySourceRevisions(
  context: AuthorizedAiProjectContext,
  extra?: Record<string, string>,
): Record<string, string> {
  const revisions: Record<string, string> = {
    discoveryWriteRevision: String(context.row.discoveryWriteRevision),
    projectRevision: String(context.row.revision),
  }
  if (context.confirmedDiscovery) {
    revisions.discoveryRevision = computeDiscoveryRevision(context.confirmedDiscovery)
  }
  return { ...revisions, ...extra }
}

export function techStackSourceRevisions(
  context: AuthorizedAiProjectContext,
  confirmed: ConfirmedDiscoveryContext,
): Record<string, string> {
  const revisions: Record<string, string> = {
    discoveryRevision: computeDiscoveryRevision(confirmed),
    techStackWriteRevision: String(context.row.techStackWriteRevision),
    projectRevision: String(context.row.revision),
  }
  const stackRevision = computePersistedStackRevision(context.techStackDraft)
  if (stackRevision) {
    revisions.stackRevision = stackRevision
  }
  return revisions
}

export function validatedExpectedWriteRevision(
  expectedWriteRevision: number | undefined,
  context: AuthorizedAiProjectContext,
): number {
  const current = context.row.discoveryWriteRevision
  if (expectedWriteRevision !== undefined && expectedWriteRevision !== current) {
    throw new AiOperationError(
      'stale',
      'Discovery changed before the AI request started. Refresh and try again.',
      { retryable: false },
    )
  }
  return current
}
