import '@tanstack/react-start/server-only'
import { eq } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { SaveProjectAssistantStateInputSchema } from '@/schemas/project'
import type { ProjectRecordResult } from '@/services/projects'
import { requireAuthenticatedAccount } from '@/server/auth/request-account'
import { saveAssistantMetadataRow } from './assistant-store'
import { loadWorkspaceProject } from './workspace-records'

/**
 * Authenticated, account-owned persistence for Workspace Assistant metadata.
 * Conversations/proposals are metadata; canonical artifacts remain untouched.
 */
export async function saveProjectAssistantState(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = SaveProjectAssistantStateInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, reason: 'invalid' }
  const account = await requireAuthenticatedAccount(request).catch(() => null)
  if (!account) return { ok: false, reason: 'session' }
  try {
    const result = await saveAssistantMetadataRow({
      ownerId: account.accountId,
      projectId: parsed.data.projectId,
      expectedAssistantWriteRevision: parsed.data.expectedAssistantWriteRevision,
      projectAssistantState: parsed.data.projectAssistantState,
      ...(parsed.data.workspaceUpdate ? { workspaceUpdate: parsed.data.workspaceUpdate } : {}),
    })
    if (result.status === 'failed') {
      return { ok: false, reason: result.reason }
    }
    const project = await loadWorkspaceProject(result.row)
    return { ok: true, project }
  } catch {
    return { ok: false, reason: 'unavailable' }
  }
}

/** Re-reads one owned project row after a canonical assistant proposal apply. */
export async function loadOwnedWorkspaceProject(
  ownerId: string,
  projectId: string,
): Promise<ProjectRecordResult> {
  const [row] = await getDatabase()
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .limit(1)
  if (!row || row.ownerId !== ownerId) return { ok: false, reason: 'not-found' }
  return { ok: true, project: await loadWorkspaceProject(row) }
}
