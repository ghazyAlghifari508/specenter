import '@tanstack/react-start/server-only'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import { AssistantWorkspaceStateSchema, type AssistantWorkspaceState } from '@/schemas/project'
import type { ProjectAssistantState } from '@/schemas/project-assistant'
import type { ProjectAssistantWorkspaceUpdate } from '@/services/projects'
import { parseStoredAssistantState } from './records'
import type { ProjectMutationFailureReason, ProjectRow } from './store'
import { lockOwnedProjectRow } from './planning-store'

export interface SaveAssistantMetadataInput {
  projectId: string
  expectedAssistantWriteRevision: number
  projectAssistantState?: ProjectAssistantState
  workspaceUpdate?: ProjectAssistantWorkspaceUpdate
}

export type SaveAssistantMetadataResult =
  | { status: 'updated'; row: ProjectRow }
  | { status: 'unchanged'; row: ProjectRow }
  | { status: 'failed'; reason: ProjectMutationFailureReason }

export function mergeAssistantMetadata(
  current: AssistantWorkspaceState | null,
  input: {
    projectAssistantState?: ProjectAssistantState
    workspaceUpdate?: ProjectAssistantWorkspaceUpdate
  },
): AssistantWorkspaceState {
  const next: AssistantWorkspaceState = { ...(current ?? {}) }
  if (input.projectAssistantState !== undefined) {
    next.projectAssistantState = input.projectAssistantState
  }
  const update = input.workspaceUpdate
  if (update?.target === 'prd') {
    next.prd = {
      conversations: update.state.conversations,
      activeConversationId: update.state.activeConversationId,
    }
  } else if (update?.target === 'ac') {
    next.ac = {
      conversations: update.state.conversations,
      activeConversationId: update.state.activeConversationId,
    }
  } else if (update?.target === 'design') {
    next.designProposals = update.state.proposals ?? []
  } else if (update?.target === 'tasks') {
    next.build = {
      conversations: update.state.conversations,
      activeConversationId: update.state.activeConversationId,
      proposals: update.state.proposals,
    }
  }
  return AssistantWorkspaceStateSchema.parse(next)
}

/**
 * Persists account-owned Workspace Assistant conversations and proposals.
 *
 * This is metadata authority, not artifact authority. It never rewrites Spec,
 * AC, Design or Build content; applying a proposal still goes through the
 * canonical revision-checked artifact mutation. A dedicated write revision
 * keeps assistant metadata conflicts independent from artifact revisions.
 */
export async function saveAssistantMetadataRow(
  input: SaveAssistantMetadataInput & { ownerId: string },
): Promise<SaveAssistantMetadataResult> {
  return getDatabase().transaction(async (tx) => {
    const row = await lockOwnedProjectRow(tx, input.ownerId, input.projectId)
    if (!row) return { status: 'failed', reason: 'not-found' }
    if (row.lifecycle === 'archived') return { status: 'failed', reason: 'archived' }
    if (row.assistantWriteRevision !== input.expectedAssistantWriteRevision) {
      return { status: 'failed', reason: 'stale' }
    }
    const current = parseStoredAssistantState(row)
    const next = mergeAssistantMetadata(current, input)
    if (JSON.stringify(next) === JSON.stringify(current ?? {})) {
      return { status: 'unchanged', row }
    }
    const now = new Date()
    const [updated] = await tx
      .update(schema.projects)
      .set({
        assistantState: next,
        assistantWriteRevision: sql`${schema.projects.assistantWriteRevision} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.projects.id, input.projectId),
          eq(schema.projects.ownerId, input.ownerId),
          isNull(schema.projects.deletedAt),
          eq(schema.projects.lifecycle, 'active'),
          eq(schema.projects.assistantWriteRevision, input.expectedAssistantWriteRevision),
        ),
      )
      .returning()
    if (!updated) return { status: 'failed', reason: 'stale' }
    return { status: 'updated', row: updated }
  })
}
