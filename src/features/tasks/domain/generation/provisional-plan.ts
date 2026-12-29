import { z } from 'zod'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { ImplementationTaskSchema, TaskPhaseSchema, type ImplementationTask } from '@/schemas/task'

/**
 * Bounded provisional Build snapshot persisted while the durable worker plans
 * tasks feature by feature. The confirmed Scope is its only hierarchy: every
 * canonical feature is one unit with its own state, and a task is present only
 * after it was validated against that feature. Only the worker writes it: the
 * user's changes are kept apart (`draft-changes.ts`), and the canonical Build
 * artifact is never written from it.
 */
export const BUILD_PROGRESS_LIMITS = {
  maxPhases: 24,
  maxTasks: 200,
  maxUnits: 200,
  // The size limit of an accepted plan, so a plan that can be accepted is never
  // cut while it is a draft.
  maxSerializedBytes: 2_000_000,
} as const

export const BuildUnitStatusSchema = z.enum([
  'queued',
  'generating',
  'ready',
  'failed',
  'cancelled',
])
export type BuildUnitStatus = z.infer<typeof BuildUnitStatusSchema>

/** Sanitized cause of a failed unit; provider details stay in server logs. */
export const BuildUnitFailureSchema = z.enum([
  'invalid-output',
  'timeout',
  'provider',
  'configuration',
])
export type BuildUnitFailure = z.infer<typeof BuildUnitFailureSchema>

/** Task generation of one canonical feature, the unit that fails and is retried. */
export const BuildPlanUnitSchema = z.object({
  featureId: z.string().min(1).max(200),
  status: BuildUnitStatusSchema,
  /** Identity of the provider attempt that last changed this unit. */
  attemptId: z.string().min(1).optional(),
  failure: BuildUnitFailureSchema.optional(),
})
export type BuildPlanUnit = z.infer<typeof BuildPlanUnitSchema>

export const BuildProvisionalDocumentSchema = z.object({
  /** Scope revision whose hierarchy the units and tasks belong to. */
  featureRevision: z.string().min(1),
  /** Every feature of that Scope, in canvas order. */
  units: z.array(BuildPlanUnitSchema).min(1).max(BUILD_PROGRESS_LIMITS.maxUnits),
  phases: z.array(TaskPhaseSchema).min(1).max(BUILD_PROGRESS_LIMITS.maxPhases),
  tasks: z.array(ImplementationTaskSchema).max(BUILD_PROGRESS_LIMITS.maxTasks),
  updatedAt: z.string().min(1),
})
export type BuildProvisionalDocument = z.infer<typeof BuildProvisionalDocumentSchema>

type ScopeNode = Pick<FeatureHierarchyNode, 'id' | 'kind' | 'parentId' | 'title' | 'order'>

export interface BuildFeatureScope {
  id: string
  title: string
  /** Position in canvas order; tasks of earlier features sort first. */
  index: number
  phaseId: string
  areaTitle: string
  subfeatures: ReadonlyArray<{ id: string; title: string }>
}

export interface BuildScope {
  phases: BuildProvisionalDocument['phases']
  features: BuildFeatureScope[]
}

function inOrder<T extends ScopeNode>(nodes: readonly T[]): T[] {
  return [...nodes].sort(
    (left, right) => left.order - right.order || left.id.localeCompare(right.id),
  )
}

/**
 * Reads the generation units of a confirmed Scope. The same Scope always gives
 * the same units and phases, on the server and in the browser, so the hierarchy
 * is known before any provider call. An area with features is one phase.
 */
export function resolveBuildScope(nodes: readonly ScopeNode[]): BuildScope {
  const phases: BuildScope['phases'] = []
  const features: BuildFeatureScope[] = []
  for (const area of inOrder(nodes.filter((node) => node.kind === 'module'))) {
    const owned = inOrder(
      nodes.filter((node) => node.kind === 'feature' && node.parentId === area.id),
    )
    if (owned.length === 0) continue
    const order = phases.length + 1
    const phaseId = `phase-${order}`
    phases.push({ id: phaseId, order, title: area.title })
    for (const feature of owned) {
      features.push({
        id: feature.id,
        title: feature.title,
        index: features.length,
        phaseId,
        areaTitle: area.title,
        subfeatures: inOrder(
          nodes.filter((node) => node.kind === 'subfeature' && node.parentId === feature.id),
        ).map(({ id, title }) => ({ id, title })),
      })
    }
  }
  return { phases, features }
}

/**
 * Snapshot of a generation that has not produced anything yet. Its timestamp
 * precedes every worker snapshot, so the first one received replaces it.
 */
export function createQueuedBuildPlan(
  nodes: readonly ScopeNode[],
  featureRevision: string,
): BuildProvisionalDocument | null {
  const scope = resolveBuildScope(nodes)
  if (scope.features.length === 0 || !featureRevision) return null
  return {
    featureRevision,
    units: scope.features.map((feature) => ({ featureId: feature.id, status: 'queued' })),
    phases: scope.phases,
    tasks: [],
    updatedAt: new Date(0).toISOString(),
  }
}

/** Refuses a snapshot too large to persist; an acceptable plan always fits. */
export function boundBuildProvisional(
  document: BuildProvisionalDocument,
): BuildProvisionalDocument | null {
  const bytes = new TextEncoder().encode(JSON.stringify(document)).byteLength
  return bytes <= BUILD_PROGRESS_LIMITS.maxSerializedBytes ? document : null
}

export function isBuildUnitPending(status: BuildUnitStatus): boolean {
  return status === 'queued' || status === 'generating'
}

/**
 * Closes units that were still waiting when their operation ended, so a stopped
 * or interrupted generation never keeps a branch loading.
 */
export function settleBuildUnits(document: BuildProvisionalDocument): BuildProvisionalDocument {
  if (!document.units.some((unit) => isBuildUnitPending(unit.status))) return document
  return {
    ...document,
    units: document.units.map((unit) =>
      isBuildUnitPending(unit.status) ? { ...unit, status: 'cancelled' } : unit,
    ),
  }
}

/** Units whose feature is not fully planned, in canvas order. */
export function unfinishedBuildUnits(document: BuildProvisionalDocument): BuildPlanUnit[] {
  return document.units.filter((unit) => unit.status !== 'ready')
}

/** Returns the requested units to the queue without touching any task or other unit. */
export function queueBuildUnits(
  document: BuildProvisionalDocument,
  featureIds: readonly string[],
): BuildProvisionalDocument {
  return {
    ...document,
    units: document.units.map((unit) =>
      featureIds.includes(unit.featureId) && unit.status !== 'ready'
        ? { featureId: unit.featureId, status: 'queued' }
        : unit,
    ),
  }
}

export interface BuildUnitSummary {
  total: number
  ready: number
  tasks: number
  /** Features being planned right now. */
  generating: string[]
}

export function summarizeBuildUnits(document: BuildProvisionalDocument): BuildUnitSummary {
  return {
    total: document.units.length,
    ready: document.units.filter((unit) => unit.status === 'ready').length,
    tasks: document.tasks.length,
    generating: document.units
      .filter((unit) => unit.status === 'generating')
      .map((unit) => unit.featureId),
  }
}

/** Keeps the previous object of every entry that did not change. */
function reuseUnchanged<T>(previous: T[], incoming: T[], idOf: (entry: T) => string): T[] {
  const byId = new Map(previous.map((entry) => [idOf(entry), entry]))
  const next = incoming.map((entry) => {
    const known = byId.get(idOf(entry))
    return known && JSON.stringify(known) === JSON.stringify(entry) ? known : entry
  })
  return previous.length === next.length && next.every((entry, index) => entry === previous[index])
    ? previous
    : next
}

/**
 * Applies a received snapshot to the one on screen. Units and tasks are matched
 * by id and keep their object identity while unchanged, repeated snapshots
 * change nothing, and a snapshot older than the current one is ignored.
 */
export function reconcileBuildProvisional(
  previous: BuildProvisionalDocument | undefined,
  incoming: BuildProvisionalDocument,
): BuildProvisionalDocument {
  if (!previous) return incoming
  if (incoming.updatedAt < previous.updatedAt) return previous
  const units = reuseUnchanged(previous.units, incoming.units, (unit) => unit.featureId)
  const phases = reuseUnchanged(previous.phases, incoming.phases, (phase) => phase.id)
  const tasks = reuseUnchanged<ImplementationTask>(
    previous.tasks,
    incoming.tasks,
    (task) => task.id,
  )
  if (
    units === previous.units &&
    phases === previous.phases &&
    tasks === previous.tasks &&
    incoming.featureRevision === previous.featureRevision
  ) {
    return previous
  }
  return { ...incoming, units, phases, tasks }
}
