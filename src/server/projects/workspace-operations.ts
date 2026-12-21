import '@tanstack/react-start/server-only'
import { and, eq, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  AcceptAcGenerationInputSchema,
  AcceptSpecGenerationInputSchema,
  ApplyAcProposalInputSchema,
  ApplySpecProposalInputSchema,
  CreateAcVersionInputSchema,
  CreateSpecVersionInputSchema,
  GetAcVersionInputSchema,
  GetSpecVersionInputSchema,
  ListAcVersionsInputSchema,
  ListSpecVersionsInputSchema,
  RestoreAcVersionInputSchema,
  RestoreSpecVersionInputSchema,
  SaveAcDocumentInputSchema,
  SaveSpecDocumentInputSchema,
} from '@/schemas/workspace'
import { requireAuthenticatedAccount } from '@/server/auth/request-account'
import { createServerLogger } from '@/server/logger'
import {
  loadWorkspaceProject,
  toAcVersion,
  toPrdVersion,
} from '@/server/projects/workspace-records'
import type { ProjectRow } from '@/server/projects/store'
import {
  acceptAcGenerationRow,
  applyAcProposalRow,
  createAcVersionRow,
  listAcVersionRows,
  restoreAcVersionRow,
  saveAcDocumentRow,
} from '@/server/projects/ac-store'
import {
  acceptSpecGenerationRow,
  applySpecProposalRow,
  createSpecVersionRow,
  listSpecVersionRows,
  restoreSpecVersionRow,
  saveSpecDocumentRow,
} from '@/server/projects/spec-store'
import type { ProjectOperationFailure, ProjectRecordResult } from '@/services/projects'

const log = createServerLogger({ name: 'workspace-operations' })

type StoreOutcome =
  | { status: 'updated'; row: ProjectRow }
  | { status: 'unchanged'; row: ProjectRow }
  | { status: 'failed'; reason: ProjectOperationFailure['reason'] }

async function toRecordResult(outcome: StoreOutcome): Promise<ProjectRecordResult> {
  if (outcome.status === 'failed') {
    return { ok: false, reason: outcome.reason }
  }
  const project = await loadWorkspaceProject(outcome.row)
  return { ok: true, project }
}

async function runStore(operation: () => Promise<StoreOutcome>): Promise<ProjectRecordResult> {
  try {
    return await toRecordResult(await operation())
  } catch (error) {
    log.error(
      { errorType: error instanceof Error ? error.name : 'unknown' },
      'Workspace operation failed',
    )
    return { ok: false, reason: 'unavailable' }
  }
}

async function authenticatedAccount(request: Request | undefined) {
  return requireAuthenticatedAccount(request).catch(() => null)
}

export async function saveSpecDocument(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = SaveSpecDocumentInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() => saveSpecDocumentRow({ ...parsed.data, ownerId: account.accountId }))
}

export async function createSpecVersion(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = CreateSpecVersionInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() => createSpecVersionRow({ ...parsed.data, ownerId: account.accountId }))
}

export async function applySpecProposal(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = ApplySpecProposalInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() =>
    applySpecProposalRow({
      ownerId: account.accountId,
      projectId: parsed.data.projectId,
      expectedWriteRevision: parsed.data.expectedWriteRevision,
      baseDocumentRevision: parsed.data.baseDocumentRevision,
      content: parsed.data.document.content,
      sectionMappings: parsed.data.document.sectionMappings,
      ...(parsed.data.document.acknowledgedContextRevision !== undefined
        ? { acknowledgedContextRevision: parsed.data.document.acknowledgedContextRevision }
        : {}),
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
    }),
  )
}

export async function restoreSpecVersion(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = RestoreSpecVersionInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() => restoreSpecVersionRow({ ...parsed.data, ownerId: account.accountId }))
}

export async function saveAcDocument(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = SaveAcDocumentInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() => saveAcDocumentRow({ ...parsed.data, ownerId: account.accountId }))
}

export async function createAcVersion(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = CreateAcVersionInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() => createAcVersionRow({ ...parsed.data, ownerId: account.accountId }))
}

export async function applyAcProposal(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = ApplyAcProposalInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() => applyAcProposalRow({ ...parsed.data, ownerId: account.accountId }))
}

export async function restoreAcVersion(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = RestoreAcVersionInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() => restoreAcVersionRow({ ...parsed.data, ownerId: account.accountId }))
}

export async function acceptSpecGeneration(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = AcceptSpecGenerationInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() =>
    acceptSpecGenerationRow({
      ownerId: account.accountId,
      projectId: parsed.data.projectId,
      operationId: parsed.data.operationId,
      ...(parsed.data.expectedProjectRevision !== undefined
        ? { expectedProjectRevision: parsed.data.expectedProjectRevision }
        : {}),
      ...(parsed.data.expectedPrdWriteRevision !== undefined
        ? { expectedPrdWriteRevision: parsed.data.expectedPrdWriteRevision }
        : {}),
    }),
  )
}

export async function acceptAcGeneration(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = AcceptAcGenerationInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false, reason: 'session' }
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  return runStore(() =>
    acceptAcGenerationRow({
      ownerId: account.accountId,
      projectId: parsed.data.projectId,
      operationId: parsed.data.operationId,
      ...(parsed.data.expectedAcWriteRevision !== undefined
        ? { expectedAcWriteRevision: parsed.data.expectedAcWriteRevision }
        : {}),
    }),
  )
}

async function ownedProjectExists(accountId: string, projectId: string): Promise<boolean> {
  const [project] = await getDatabase()
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(
      and(
        eq(schema.projects.id, projectId),
        eq(schema.projects.ownerId, accountId),
        sql`${schema.projects.deletedAt} is null`,
      ),
    )
    .limit(1)
  return Boolean(project)
}

export async function listSpecVersionsOperation(input: unknown, request?: Request) {
  const parsed = ListSpecVersionsInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false as const, reason: 'session' as const }
  if (!parsed.success) return { ok: false as const, reason: 'invalid' as const }
  return listSpecVersionRows(account.accountId, parsed.data.projectId, parsed.data.limit ?? 100)
}

export async function listAcVersionsOperation(input: unknown, request?: Request) {
  const parsed = ListAcVersionsInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false as const, reason: 'session' as const }
  if (!parsed.success) return { ok: false as const, reason: 'invalid' as const }
  return listAcVersionRows(account.accountId, parsed.data.projectId, parsed.data.limit ?? 100)
}

export async function getSpecVersionOperation(input: unknown, request?: Request) {
  const parsed = GetSpecVersionInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false as const, reason: 'session' as const }
  if (!parsed.success) return { ok: false as const, reason: 'invalid' as const }
  if (!(await ownedProjectExists(account.accountId, parsed.data.projectId))) {
    return { ok: false as const, reason: 'not-found' as const }
  }
  const [version] = await getDatabase()
    .select()
    .from(schema.prdVersions)
    .where(
      and(
        eq(schema.prdVersions.id, parsed.data.versionId),
        eq(schema.prdVersions.projectId, parsed.data.projectId),
      ),
    )
    .limit(1)
  return version
    ? { ok: true as const, version: toPrdVersion(version) }
    : { ok: false as const, reason: 'not-found' as const }
}

export async function getAcVersionOperation(input: unknown, request?: Request) {
  const parsed = GetAcVersionInputSchema.safeParse(input)
  const account = await authenticatedAccount(request)
  if (!account) return { ok: false as const, reason: 'session' as const }
  if (!parsed.success) return { ok: false as const, reason: 'invalid' as const }
  if (!(await ownedProjectExists(account.accountId, parsed.data.projectId))) {
    return { ok: false as const, reason: 'not-found' as const }
  }
  const [version] = await getDatabase()
    .select()
    .from(schema.acVersions)
    .where(
      and(
        eq(schema.acVersions.id, parsed.data.versionId),
        eq(schema.acVersions.projectId, parsed.data.projectId),
      ),
    )
    .limit(1)
  return version
    ? { ok: true as const, version: toAcVersion(version) }
    : { ok: false as const, reason: 'not-found' as const }
}
