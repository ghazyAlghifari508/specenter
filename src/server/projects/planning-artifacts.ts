import '@tanstack/react-start/server-only'
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDatabase } from '@/db'
import { projects } from '@/db/schema'
import {
  computeHierarchyRevision,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
  ProjectFeatureCanvasStateSchema,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { validateHierarchy } from '@/features/feature-canvas/domain/hierarchy-validation'
import { buildAdaptivePrd } from '@/features/prd/domain/generation/build-prd'
import { resolveProjectWireframe } from '@/features/wireframe/domain/wireframe-migration'
import {
  WIREFRAME_MAX_ZOOM,
  WIREFRAME_MIN_ZOOM,
} from '@/features/wireframe/domain/wireframe-viewport'
import { computeWireframeRevision } from '@/features/wireframe/domain/wireframe-revision'
import {
  ProjectWireframeStateSchema,
  WireframeCanvasStateSchema,
} from '@/features/wireframe/domain/wireframe-schema'
import { stableJson } from '@/lib/stable-json'
import { ProjectIdSchema, validateProjectName } from '@/schemas/project'
import { requireAuthenticatedAccount } from '@/server/auth/request-account'
import type { ProjectRecordResult } from '@/services/projects'
import { hasCompletePlanningSourceChain } from './planning-source'
import { lockOwnedProjectRow } from './planning-store'
import { toProjectRecord } from './records'

/**
 * Persists the explicit "generate the Spec without a Wireframe" decision bound
 * to the current Feature Canvas hierarchy revision. It never modifies the
 * canvas, its write revision or `hierarchyRevision`.
 */
export async function recordWireframeSkipDecision(input: {
  ownerId: string
  projectId: string
  hierarchyRevision: string
}): Promise<{ ok: true } | { ok: false; reason: 'stale' }> {
  const now = new Date()
  const [row] = await getDatabase()
    .update(projects)
    .set({
      wireframeDecision: {
        status: 'skipped',
        hierarchyRevision: input.hierarchyRevision,
        decidedAt: now.toISOString(),
      },
      revision: sql`${projects.revision} + 1`,
      updatedAt: now,
    })
    .where(
      and(
        eq(projects.id, input.projectId),
        eq(projects.ownerId, input.ownerId),
        isNull(projects.deletedAt),
        inArray(projects.planningStage, ['features', 'workspace']),
        sql`${projects.featureCanvasState}->>'hierarchyRevision' = ${input.hierarchyRevision}`,
      ),
    )
    .returning({ id: projects.id })
  return row ? { ok: true } : { ok: false, reason: 'stale' }
}

const PlanningArtifactInputSchema = z.strictObject({
  projectId: ProjectIdSchema,
  expectedRevision: z.number().int().nonnegative(),
  mutation: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('feature'), state: ProjectFeatureCanvasStateSchema }),
    z.strictObject({ type: z.literal('wireframe'), state: ProjectWireframeStateSchema }),
    z.strictObject({ type: z.literal('wireframe-viewport'), state: WireframeCanvasStateSchema }),
    z.strictObject({ type: z.literal('complete'), expectedHierarchyRevision: z.string().min(1) }),
  ]),
})

function validFeatureState(state: z.infer<typeof ProjectFeatureCanvasStateSchema>) {
  const nodeIds = new Set(state.nodes.map((node) => node.id))
  return (
    state.nodes.length <= 1000 &&
    validateHierarchy(state.nodes).valid &&
    Object.keys(state.positions).every((id) => nodeIds.has(id)) &&
    state.collapsedIds.every((id) => nodeIds.has(id)) &&
    (!state.viewport ||
      (state.viewport.zoom >= MIN_CANVAS_ZOOM && state.viewport.zoom <= MAX_CANVAS_ZOOM)) &&
    state.hierarchyRevision === computeHierarchyRevision(state.nodes, state.scopeExclusions)
  )
}

function validWireframeViewport(state: z.infer<typeof WireframeCanvasStateSchema>) {
  return (
    !state.viewport ||
    (state.viewport.zoom >= WIREFRAME_MIN_ZOOM && state.viewport.zoom <= WIREFRAME_MAX_ZOOM)
  )
}

function validWireframeState(state: z.infer<typeof ProjectWireframeStateSchema>) {
  const pages = new Map(state.pages.map((page) => [page.pageId, page]))
  if (
    !validWireframeViewport(state.canvasState) ||
    pages.size !== state.pages.length ||
    pages.size > 250 ||
    Object.keys(state.positions).some((id) => !pages.has(id)) ||
    (state.canvasState.selectedPageId && !pages.has(state.canvasState.selectedPageId))
  )
    return false

  for (const page of state.pages) {
    if (
      page.sourceRevision !== state.sourceRevision ||
      new Set(page.sectionLayouts.map((section) => section.sectionId)).size !==
        page.sectionLayouts.length
    )
      return false
    const visited = new Set([page.pageId])
    let parent = page.parentPageId
    while (parent) {
      const ancestor = pages.get(parent)
      if (!ancestor || visited.has(parent)) return false
      visited.add(parent)
      parent = ancestor.parentPageId
    }
  }
  return true
}

export async function mutatePlanningArtifact(
  input: unknown,
  request?: Request,
): Promise<ProjectRecordResult> {
  const parsed = PlanningArtifactInputSchema.safeParse(input)
  if (!parsed.success || Buffer.byteLength(JSON.stringify(parsed.data), 'utf8') > 1024 * 1024) {
    return { ok: false, reason: 'invalid' }
  }
  const account = await requireAuthenticatedAccount(request).catch(() => null)
  if (!account) return { ok: false, reason: 'session' }

  const { projectId, expectedRevision, mutation } = parsed.data
  try {
    return await getDatabase().transaction(async (tx): Promise<ProjectRecordResult> => {
      const row = await lockOwnedProjectRow(tx, account.accountId, projectId)
      if (!row) return { ok: false, reason: 'not-found' }
      if (row.lifecycle === 'archived') return { ok: false, reason: 'archived' }
      if (row.planningStage === 'workspace') return { ok: false, reason: 'planning-locked' }
      if (
        row.planningStage !== 'features' ||
        !row.featureGenerationHandoff ||
        !hasCompletePlanningSourceChain(row)
      ) {
        return { ok: false, reason: 'invalid-transition' }
      }

      const project = toProjectRecord(row)
      const now = new Date()
      const nowIso = now.toISOString()
      const update: Partial<typeof projects.$inferInsert> = {
        revision: row.revision + 1,
        updatedAt: now,
      }
      const feature = project.featureCanvasState
      const wireframe = project.wireframeState

      switch (mutation.type) {
        case 'feature': {
          const state = mutation.state
          const handoff = row.featureGenerationHandoff
          if (!feature) return { ok: false, reason: 'invalid-transition' }
          if ((feature.writeRevision ?? 0) !== expectedRevision)
            return { ok: false, reason: 'stale' }
          if (
            state.projectId !== row.id ||
            state.discoveryRevision !== handoff.discoveryRevision ||
            state.stackRevision !== handoff.stackRevision ||
            !validFeatureState(state)
          ) {
            return { ok: false, reason: 'invalid' }
          }
          const root = state.nodes.find((node) => node.kind === 'project')
          if (!root || !validateProjectName(root.title).valid) {
            return { ok: false, reason: 'invalid' }
          }
          // Scope content is generated and read-only. Only layout state
          // (positions, collapse, viewport) may change through this boundary;
          // content changes require the trusted Workspace Assistant path.
          if (
            stableJson({
              nodes: state.nodes,
              scopeExclusions: state.scopeExclusions,
              discoveryRevision: state.discoveryRevision,
              stackRevision: state.stackRevision,
            }) !==
            stableJson({
              nodes: feature.nodes,
              scopeExclusions: feature.scopeExclusions,
              discoveryRevision: feature.discoveryRevision,
              stackRevision: feature.stackRevision,
            })
          ) {
            return { ok: false, reason: 'invalid' }
          }
          const layout = (value: typeof feature) => ({
            positions: value.positions,
            hasInitialLayout: value.hasInitialLayout,
            layoutVersion: value.layoutVersion,
            collapsedIds: value.collapsedIds,
            viewport: value.viewport,
          })
          const layoutChanged = stableJson(layout(state)) !== stableJson(layout(feature))
          update.featureCanvasState = {
            ...state,
            writeRevision: expectedRevision + 1,
            layoutRevision: (feature.layoutRevision ?? 0) + (layoutChanged ? 1 : 0),
            updatedAt: nowIso,
          }
          break
        }
        case 'wireframe': {
          if ((wireframe?.writeRevision ?? 0) !== expectedRevision)
            return { ok: false, reason: 'stale' }
          if (!feature) return { ok: false, reason: 'invalid-transition' }
          const state = wireframe
            ? mutation.state
            : resolveProjectWireframe({ project, nowIso }).state
          if (!state || state.projectId !== projectId || !validWireframeState(state))
            return { ok: false, reason: 'invalid' }
          if (state.sourceRevision !== feature.hierarchyRevision)
            return { ok: false, reason: 'stale' }
          // Wireframe content is a generated, read-only preview. Device
          // preferences and layout may change; structure/content may not.
          if (wireframe && computeWireframeRevision(state) !== wireframe.revision) {
            return { ok: false, reason: 'invalid' }
          }
          if (
            wireframe &&
            (wireframe.applicability !== state.applicability ||
              wireframe.sourceRevision !== state.sourceRevision)
          )
            return { ok: false, reason: 'invalid' }
          const featureIds = new Set(feature.nodes.map(({ id }) => id))
          if (
            state.pages.some((page) =>
              [
                ...page.linkedFeatureIds,
                ...page.sectionLayouts.flatMap((section) => section.linkedFeatureIds),
              ].some((id) => !featureIds.has(id)),
            )
          ) {
            return { ok: false, reason: 'invalid' }
          }
          const layout = (value: typeof state) => ({
            positions: value.positions,
            canvasState: value.canvasState,
            devices: Object.fromEntries(value.pages.map(({ pageId, device }) => [pageId, device])),
          })
          const layoutChanged =
            wireframe && stableJson(layout(state)) !== stableJson(layout(wireframe))
          const revision = computeWireframeRevision(state)
          update.wireframeState = {
            ...state,
            revision,
            writeRevision: expectedRevision + 1,
            layoutRevision: (wireframe?.layoutRevision ?? 1) + (layoutChanged ? 1 : 0),
            updatedAt: nowIso,
          }
          break
        }
        case 'wireframe-viewport': {
          if (!feature || !wireframe) return { ok: false, reason: 'invalid-transition' }
          if ((wireframe.writeRevision ?? 0) !== expectedRevision)
            return { ok: false, reason: 'stale' }
          if (wireframe.sourceRevision !== feature.hierarchyRevision)
            return { ok: false, reason: 'stale' }
          if (!validWireframeViewport(mutation.state)) return { ok: false, reason: 'invalid' }
          if (
            mutation.state.selectedPageId &&
            !wireframe.pages.some((page) => page.pageId === mutation.state.selectedPageId)
          ) {
            return { ok: false, reason: 'invalid' }
          }
          update.wireframeState = {
            ...wireframe,
            canvasState: mutation.state,
            writeRevision: expectedRevision + 1,
            layoutRevision: wireframe.layoutRevision + 1,
            updatedAt: nowIso,
          }
          break
        }
        case 'complete': {
          if (row.revision !== expectedRevision) return { ok: false, reason: 'stale' }
          if (
            !feature ||
            feature.partialGeneration ||
            !feature.nodes.some((node) => node.kind === 'feature') ||
            !validFeatureState(feature)
          )
            return { ok: false, reason: 'invalid-transition' }
          if (
            feature.hierarchyRevision !== mutation.expectedHierarchyRevision ||
            (wireframe && wireframe.sourceRevision !== feature.hierarchyRevision)
          )
            return { ok: false, reason: 'stale' }
          const built = buildAdaptivePrd({
            project,
            canvasState: feature,
            operationId: globalThis.crypto.randomUUID(),
          })
          if (built.validation.blockingIssues.length) return { ok: false, reason: 'invalid' }
          update.initialPrdHandoff = {
            ...built.handoff,
            wireframeRevision: wireframe?.revision ?? null,
            generatedAt: nowIso,
          }
          update.planningStage = 'workspace'
          update.isDraft = true
          break
        }
      }
      const [saved] = await tx
        .update(projects)
        .set(update)
        .where(eq(projects.id, projectId))
        .returning()
      return saved ? { ok: true, project: toProjectRecord(saved) } : { ok: false, reason: 'stale' }
    })
  } catch {
    return { ok: false, reason: 'unavailable' }
  }
}
