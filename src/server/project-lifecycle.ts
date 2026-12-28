import '@tanstack/react-start/server-only'
import {
  CompleteDiscoveryInputSchema,
  CompleteTechStackInputSchema,
  CreateDraftProjectInputSchema,
  GetProjectInputSchema,
  ProjectLifecycleInputSchema,
  RenameProjectInputSchema,
  SaveDiscoveryDraftInputSchema,
  SaveTechStackDraftInputSchema,
  TransitionProjectWorkspaceInputSchema,
  createProjectIdentifier,
  validateProjectName,
  type CanonicalProjectRecord,
} from '@/schemas/project'
import {
  AuthenticatedAccountError,
  requireAuthenticatedAccount,
} from '@/server/auth/request-account'
import { createServerLogger } from '@/server/logger'
import { ProjectLimitError } from '@/server/billing/entitlements'
import { toProjectRecord } from '@/server/projects/records'
import { listWorkspaceProjects, loadWorkspaceProject } from '@/server/projects/workspace-records'
import {
  completeDiscoveryRow,
  completeTechStackAndGenerateFeaturesRow,
  saveDiscoveryDraftRow,
  saveTechStackDraftRow,
  type PlanningMutationResult,
} from '@/server/projects/planning-store'
import {
  applyWorkspaceTransitionRow,
  archiveProjectRow,
  createProjectRow,
  deleteProjectRow,
  findProjectRow,
  renameProjectRow,
  restoreProjectRow,
  type ProjectMutationResult,
} from '@/server/projects/store'
import type {
  DeleteProjectResult,
  GetProjectResult,
  ListProjectsResult,
  ProjectOperationFailure,
  ProjectRecordResult,
} from '@/services/projects'

const log = createServerLogger({ name: 'project-lifecycle' })

function failureFromError(error: unknown): ProjectOperationFailure {
  if (error instanceof AuthenticatedAccountError) {
    return { ok: false, reason: error.reason === 'restricted' ? 'restricted' : 'session' }
  }
  if (error instanceof ProjectLimitError) {
    return { ok: false, reason: 'project-limit' }
  }
  log.error({ err: error }, 'Project operation failed')
  return { ok: false, reason: 'unavailable' }
}

function failureFromMutation(
  result: Extract<ProjectMutationResult, { status: 'failed' }>,
): ProjectOperationFailure {
  switch (result.reason) {
    case 'not-found':
      return { ok: false, reason: 'not-found' }
    case 'archived':
      return { ok: false, reason: 'archived' }
    case 'stale':
      return { ok: false, reason: 'stale' }
    case 'planning-locked':
      return { ok: false, reason: 'planning-locked' }
    case 'invalid-transition':
      return { ok: false, reason: 'invalid-transition' }
    case 'invalid':
      return { ok: false, reason: 'invalid' }
    case 'conflict':
      return { ok: false, reason: 'conflict' }
  }
}

function failureFromPlanningMutation(
  result: Extract<PlanningMutationResult, { status: 'failed' }>,
): ProjectOperationFailure {
  return failureFromMutation(result)
}

/** Lists active and archived canonical projects owned by the authenticated account. */
export async function listProjects(request?: Request): Promise<ListProjectsResult> {
  try {
    const account = await requireAuthenticatedAccount(request)
    const projects: CanonicalProjectRecord[] = await listWorkspaceProjects(account.accountId)
    return { ok: true, projects }
  } catch (error) {
    return failureFromError(error)
  }
}

/** Retrieves one owned, non-deleted project with its canonical workspace artifacts. */
export async function getProject(input: unknown, request?: Request): Promise<GetProjectResult> {
  const parsed = GetProjectInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }

  try {
    const account = await requireAuthenticatedAccount(request)
    const row = await findProjectRow(account.accountId, parsed.data.projectId)
    if (!row) {
      return { ok: false, reason: 'not-found' }
    }
    return { ok: true, project: await loadWorkspaceProject(row) }
  } catch (error) {
    return failureFromError(error)
  }
}

/**
 * Creates a canonical draft project with its initial Discovery draft atomically.
 * The owner is derived exclusively from the authenticated session.
 */
export async function createDraftProject(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = CreateDraftProjectInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }
  const nameCheck = validateProjectName(parsed.data.name)
  if (!nameCheck.valid) {
    return { ok: false, reason: 'invalid' }
  }

  try {
    const account = await requireAuthenticatedAccount(request)
    const payload = {
      ownerId: account.accountId,
      name: nameCheck.trimmed,
      description: parsed.data.description,
      platform: parsed.data.platform,
      discoveryDraft: parsed.data.discoveryDraft,
    }

    if (parsed.data.projectId) {
      const result = await createProjectRow({ ...payload, projectId: parsed.data.projectId })
      if (result.status === 'conflict') {
        return { ok: false, reason: 'conflict' }
      }
      return { ok: true, project: toProjectRecord(result.row) }
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await createProjectRow({
        ...payload,
        projectId: createProjectIdentifier(),
      })
      if (result.status !== 'conflict') {
        return { ok: true, project: toProjectRecord(result.row) }
      }
    }
    return { ok: false, reason: 'conflict' }
  } catch (error) {
    return failureFromError(error)
  }
}

export async function renameProject(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = RenameProjectInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }
  const nameCheck = validateProjectName(parsed.data.name)
  if (!nameCheck.valid) {
    return { ok: false, reason: 'invalid' }
  }

  try {
    const account = await requireAuthenticatedAccount(request)
    const result = await renameProjectRow({
      ownerId: account.accountId,
      projectId: parsed.data.projectId,
      name: nameCheck.trimmed,
      expectedRevision: parsed.data.expectedRevision,
    })
    if (result.status === 'failed') {
      return failureFromMutation(result)
    }
    return { ok: true, project: toProjectRecord(result.row) }
  } catch (error) {
    return failureFromError(error)
  }
}

export async function archiveProject(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = ProjectLifecycleInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }

  try {
    const account = await requireAuthenticatedAccount(request)
    const result = await archiveProjectRow({
      ownerId: account.accountId,
      projectId: parsed.data.projectId,
      expectedRevision: parsed.data.expectedRevision,
    })
    if (result.status === 'failed') {
      return failureFromMutation(result)
    }
    return { ok: true, project: toProjectRecord(result.row) }
  } catch (error) {
    return failureFromError(error)
  }
}

export async function restoreProject(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = ProjectLifecycleInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }

  try {
    const account = await requireAuthenticatedAccount(request)
    const result = await restoreProjectRow({
      ownerId: account.accountId,
      projectId: parsed.data.projectId,
      expectedRevision: parsed.data.expectedRevision,
    })
    if (result.status === 'failed') {
      return failureFromMutation(result)
    }
    return { ok: true, project: toProjectRecord(result.row) }
  } catch (error) {
    return failureFromError(error)
  }
}

export async function deleteProject(
  input: unknown,
  request?: Request,
): Promise<DeleteProjectResult> {
  const parsed = ProjectLifecycleInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }

  try {
    const account = await requireAuthenticatedAccount(request)
    const result = await deleteProjectRow({
      ownerId: account.accountId,
      projectId: parsed.data.projectId,
      expectedRevision: parsed.data.expectedRevision,
    })
    if (result.status === 'failed') {
      return failureFromMutation(result)
    }
    return { ok: true, deletedId: parsed.data.projectId }
  } catch (error) {
    return failureFromError(error)
  }
}

/** Saves the authenticated owner's Discovery draft with write-revision protection. */
export async function saveDiscoveryDraft(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = SaveDiscoveryDraftInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }
  try {
    const account = await requireAuthenticatedAccount(request)
    const result = await saveDiscoveryDraftRow({
      ...parsed.data,
      ownerId: account.accountId,
    })
    if (result.status === 'failed') {
      return failureFromPlanningMutation(result)
    }
    return { ok: true, project: toProjectRecord(result.row) }
  } catch (error) {
    return failureFromError(error)
  }
}

/** Completes Discovery atomically: draft, confirmed context, and stage transition. */
export async function completeDiscovery(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = CompleteDiscoveryInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }
  try {
    const account = await requireAuthenticatedAccount(request)
    const result = await completeDiscoveryRow({
      ...parsed.data,
      ownerId: account.accountId,
    })
    if (result.status === 'failed') {
      return failureFromPlanningMutation(result)
    }
    return { ok: true, project: toProjectRecord(result.row) }
  } catch (error) {
    return failureFromError(error)
  }
}

/** Saves the authenticated owner's Tech Stack draft for the confirmed Discovery. */
export async function saveTechStackDraft(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = SaveTechStackDraftInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }
  try {
    const account = await requireAuthenticatedAccount(request)
    const result = await saveTechStackDraftRow({
      ...parsed.data,
      ownerId: account.accountId,
    })
    if (result.status === 'failed') {
      return failureFromPlanningMutation(result)
    }
    return { ok: true, project: toProjectRecord(result.row) }
  } catch (error) {
    return failureFromError(error)
  }
}

/**
 * Completes Tech Stack and persists the validated Feature Generation handoff
 * atomically with the transition to the `features` planning stage.
 */
export async function completeTechStackAndGenerateFeatures(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = CompleteTechStackInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }
  const startedAt = Date.now()
  const correlation = {
    projectId: parsed.data.projectId,
    operationId: parsed.data.featureGenerationHandoff.operationId,
  }
  try {
    const account = await requireAuthenticatedAccount(request)
    const result = await completeTechStackAndGenerateFeaturesRow({
      ...parsed.data,
      ownerId: account.accountId,
    })
    if (result.status === 'failed') {
      log.info(
        { ...correlation, reason: result.reason, durationMs: Date.now() - startedAt },
        'Feature Generation acceptance rejected',
      )
      return failureFromPlanningMutation(result)
    }
    const project = toProjectRecord(result.row)
    log.info(
      { ...correlation, status: result.status, durationMs: Date.now() - startedAt },
      'Feature Generation accepted',
    )
    return { ok: true, project }
  } catch (error) {
    if (error instanceof AuthenticatedAccountError) return { ok: false, reason: 'session' }
    log.error(
      { ...correlation, errorType: error instanceof Error ? error.name : 'unknown' },
      'Feature Generation acceptance failed',
    )
    return { ok: false, reason: 'unavailable' }
  }
}

/**
 * Applies a narrowly typed transitional workspace metadata transition.
 * Owner identity and lifecycle/planning invariants are enforced server-side.
 */
export async function transitionProjectWorkspace(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = TransitionProjectWorkspaceInputSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, reason: 'invalid' }
  }

  try {
    const account = await requireAuthenticatedAccount(request)
    const result = await applyWorkspaceTransitionRow({
      ownerId: account.accountId,
      projectId: parsed.data.projectId,
      transition: parsed.data.transition,
    })
    if (result.status === 'failed') {
      return failureFromMutation(result)
    }
    return { ok: true, project: toProjectRecord(result.row) }
  } catch (error) {
    return failureFromError(error)
  }
}
