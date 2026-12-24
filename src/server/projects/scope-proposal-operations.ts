import '@tanstack/react-start/server-only'
import { eq, sql } from 'drizzle-orm'
import { getDatabase } from '@/db'
import * as schema from '@/db/schema'
import {
  ApplyScopeProposalInputSchema,
  AssistantWorkspaceStateSchema,
  type AssistantWorkspaceState,
} from '@/schemas/project'
import { ProjectFeatureCanvasStateSchema } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ScopeProposal } from '@/schemas/project-assistant'
import { ProjectWireframeStateSchema } from '@/features/wireframe/domain/wireframe-schema'
import { computeWireframeRevision } from '@/features/wireframe/domain/wireframe-revision'
import { syncWireframeWithScope } from '@/features/wireframe/domain/wireframe-scope-sync'
import { applyScopeProposalChanges } from '@/features/feature-canvas/domain/scope-proposal'
import type { ProjectRecordResult } from '@/services/projects'
import { requireAuthenticatedAccount } from '@/server/auth/request-account'
import { parseStoredAssistantState, parseStoredConfirmedDiscovery } from './records'
import { lockOwnedProjectRow } from './planning-store'
import { loadWorkspaceProject } from './workspace-records'

type ScopeApplyFailure =
  | 'not-found'
  | 'archived'
  | 'invalid-transition'
  | 'stale'
  | 'conflict'
  | 'invalid'
  | 'unavailable'

function failed(reason: ScopeApplyFailure): ProjectRecordResult {
  return { ok: false, reason }
}

function findScopeProposal(
  state: AssistantWorkspaceState | null,
  proposalId: string,
): ScopeProposal | null {
  return (
    (state?.projectAssistantState?.scopeProposals ?? []).find(
      (proposal) => proposal.id === proposalId,
    ) ?? null
  )
}

function setScopeProposalStatus(
  state: AssistantWorkspaceState | null,
  proposalId: string,
  status: ScopeProposal['status'],
): AssistantWorkspaceState | null {
  if (!state?.projectAssistantState) return state
  return AssistantWorkspaceStateSchema.parse({
    ...state,
    projectAssistantState: {
      ...state.projectAssistantState,
      scopeProposals: (state.projectAssistantState.scopeProposals ?? []).map((proposal) =>
        proposal.id === proposalId ? { ...proposal, status } : proposal,
      ),
    },
  })
}

/**
 * Applies one approved scope proposal atomically:
 * ownership + assistant revision + base hierarchy/wireframe revisions,
 * hierarchy validation, stable identities, wireframe reconciliation and
 * proposal status. Spec/AC/Design/Build are never rewritten here; their
 * source revisions intentionally diverge so review is surfaced downstream.
 */
export async function applyScopeProposal(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = ApplyScopeProposalInputSchema.safeParse(input)
  if (!parsed.success) return failed('invalid')
  const account = await requireAuthenticatedAccount(request).catch(() => null)
  if (!account) return { ok: false, reason: 'session' }
  try {
    const transaction = await getDatabase().transaction(async (tx) => {
      const row = await lockOwnedProjectRow(tx, account.accountId, parsed.data.projectId)
      if (!row) return { status: 'failed' as const, reason: 'not-found' as const }
      if (row.lifecycle === 'archived')
        return { status: 'failed' as const, reason: 'archived' as const }
      if (row.planningStage !== 'workspace') {
        return { status: 'failed' as const, reason: 'invalid-transition' as const }
      }
      if (row.assistantWriteRevision !== parsed.data.expectedAssistantWriteRevision) {
        return { status: 'failed' as const, reason: 'stale' as const }
      }
      const assistant = parseStoredAssistantState(row)
      const proposal = findScopeProposal(assistant, parsed.data.proposalId)
      if (!proposal || proposal.projectId !== row.id) {
        return { status: 'failed' as const, reason: 'not-found' as const }
      }
      if (proposal.status === 'applied') {
        return { status: 'unchanged' as const, row }
      }
      if (proposal.status !== 'ready') {
        return { status: 'failed' as const, reason: 'conflict' as const }
      }
      const canvas = ProjectFeatureCanvasStateSchema.safeParse(row.featureCanvasState)
      if (!canvas.success) return { status: 'failed' as const, reason: 'invalid' as const }
      const wireframe = row.wireframeState
        ? ProjectWireframeStateSchema.safeParse(row.wireframeState)
        : null
      if (wireframe && !wireframe.success) {
        return { status: 'failed' as const, reason: 'invalid' as const }
      }
      if (
        proposal.baseHierarchyRevision !== canvas.data.hierarchyRevision ||
        proposal.baseWireframeRevision !== (wireframe?.data.revision ?? null)
      ) {
        const outdated = setScopeProposalStatus(assistant, proposal.id, 'outdated')
        const now = new Date()
        const [updated] = await tx
          .update(schema.projects)
          .set({
            assistantState: outdated,
            assistantWriteRevision: sql`${schema.projects.assistantWriteRevision} + 1`,
            updatedAt: now,
          })
          .where(eq(schema.projects.id, row.id))
          .returning()
        return updated
          ? { status: 'failed' as const, reason: 'stale' as const, row: updated }
          : { status: 'failed' as const, reason: 'stale' as const }
      }

      const applied = applyScopeProposalChanges(canvas.data, proposal.changes)
      if (!applied.ok) {
        const failedState = setScopeProposalStatus(assistant, proposal.id, 'apply-failed')
        await tx
          .update(schema.projects)
          .set({
            assistantState: failedState,
            assistantWriteRevision: sql`${schema.projects.assistantWriteRevision} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(schema.projects.id, row.id))
        return { status: 'failed' as const, reason: 'invalid' as const }
      }
      const now = new Date()
      const nowIso = now.toISOString()
      const nextWireframe = syncWireframeWithScope({
        wireframe: wireframe?.data ?? null,
        beforeCanvas: canvas.data,
        afterCanvas: applied.state,
        confirmedDiscovery: parseStoredConfirmedDiscovery(row),
        nowIso,
      })
      const nextCanvas = {
        ...applied.state,
        writeRevision: (canvas.data.writeRevision ?? 0) + 1,
        layoutRevision: (canvas.data.layoutRevision ?? 0) + 1,
        updatedAt: nowIso,
      }
      const nextAssistant = setScopeProposalStatus(assistant, proposal.id, 'applied')
      const nextAssistantRevision = row.assistantWriteRevision + 1
      const [updated] = await tx
        .update(schema.projects)
        .set({
          featureCanvasState: nextCanvas,
          ...(nextWireframe
            ? {
                wireframeState: {
                  ...nextWireframe,
                  writeRevision: (wireframe?.data.writeRevision ?? 0) + 1,
                  revision: computeWireframeRevision(nextWireframe),
                  updatedAt: nowIso,
                },
              }
            : {}),
          assistantState: nextAssistant,
          assistantWriteRevision: nextAssistantRevision,
          revision: sql`${schema.projects.revision} + 1`,
          updatedAt: now,
        })
        .where(eq(schema.projects.id, row.id))
        .returning()
      if (!updated) return { status: 'failed' as const, reason: 'stale' as const }
      return { status: 'updated' as const, row: updated }
    })

    if (transaction.status === 'failed') return failed(transaction.reason)
    return { ok: true, project: await loadWorkspaceProject(transaction.row) }
  } catch {
    return failed('unavailable')
  }
}
