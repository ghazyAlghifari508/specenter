import { z } from 'zod'
import { FeatureHierarchyNodeSchema, type FeatureHierarchyNode } from '../hierarchy-schema'
import { VALID_PARENT_KIND, validateHierarchy } from '../hierarchy-validation'
import { reconcileProgressiveEntities } from '../progressive-graph'

/**
 * Shared model-facing Scope generation contract used by both the server
 * structured execution boundary and the incremental provisional preview
 * extractor so both enforce identical field constraints.
 */
export const FeatureGenerationModelNodeSchema = z.strictObject({
  ref: z.string().trim().min(1).max(64),
  parentRef: z.string().trim().min(1).max(64).nullable(),
  kind: z.enum(['module', 'feature', 'subfeature']),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(400),
})
export type FeatureGenerationModelNode = z.infer<typeof FeatureGenerationModelNodeSchema>

export const FeatureGenerationModelSchema = z.strictObject({
  nodes: z.array(FeatureGenerationModelNodeSchema).min(3).max(100),
})
export type FeatureGenerationModelOutput = z.infer<typeof FeatureGenerationModelSchema>

export const SCOPE_PROGRESS_LIMITS = {
  maxNodes: 101,
  maxUnresolvedRefs: 40,
  maxSerializedBytes: 64 * 1024,
} as const

export const ScopeProvisionalStageSchema = z.enum(['preparing', 'generating', 'validating'])
export type ScopeProvisionalStage = z.infer<typeof ScopeProvisionalStageSchema>

/**
 * Bounded provisional Scope snapshot persisted on `execution_operations.progress`
 * while Scope generation streams (and retained on failed/cancelled Scope
 * operations for recoverable partial draft display). It is never accepted as
 * canonical Scope state and never contains placeholder/skeleton nodes.
 */
export const ScopeProvisionalProgressSchema = z.object({
  operationId: z.string().min(1).max(128),
  projectId: z.string().min(1).max(128),
  rootId: z.string().min(1).max(128),
  sequence: z.number().int().min(0),
  stage: ScopeProvisionalStageSchema,
  nodes: z.array(FeatureHierarchyNodeSchema).min(1).max(SCOPE_PROGRESS_LIMITS.maxNodes),
  unresolvedRefCount: z.number().int().min(0).max(SCOPE_PROGRESS_LIMITS.maxUnresolvedRefs),
  updatedAt: z.string().min(1),
})
export type ScopeProvisionalProgress = z.infer<typeof ScopeProvisionalProgressSchema>

function hashRefSuffix(value: string): string {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

/**
 * Deterministic, collision-safe canonical identity for a generated Scope node.
 * Shared by provisional streaming snapshots and the final accepted handoff so
 * React Flow node identities remain identical across the entire lifecycle.
 */
export function buildScopeNodeId(operationId: string, logicalRef: string): string {
  const trimmed = logicalRef.trim()
  if (/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) {
    return `${operationId}:${trimmed}`
  }
  const slug =
    trimmed
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'node'
  return `${operationId}:${slug}_${hashRefSuffix(trimmed)}`
}

export function buildScopeRootId(operationId: string, existingRootId?: string | null): string {
  return existingRootId && existingRootId.trim().length > 0 ? existingRootId : `${operationId}:root`
}

const PartialFeatureGenerationPayloadSchema = z.object({
  nodes: z.array(z.unknown()).optional(),
})

function areHierarchyNodesEqual(a: FeatureHierarchyNode, b: FeatureHierarchyNode): boolean {
  return (
    a.id === b.id &&
    a.kind === b.kind &&
    a.parentId === b.parentId &&
    a.title === b.title &&
    a.description === b.description &&
    a.priority === b.priority &&
    a.order === b.order
  )
}

/**
 * Keeps only a parent-closed subset of nodes (dropping trailing descendants
 * first) so bounding for database persistence can never introduce an orphan.
 */
function pruneToParentClosed(nodes: readonly FeatureHierarchyNode[]): FeatureHierarchyNode[] {
  const root = nodes.find((node) => node.kind === 'project')
  if (!root) return []
  const kept: FeatureHierarchyNode[] = []
  const keptIds = new Set<string>()
  let remaining = nodes
  // Iterate in fixed-point order so every kept child retains its parent.
  for (;;) {
    let added = false
    const nextRemaining: FeatureHierarchyNode[] = []
    for (const node of remaining) {
      if (keptIds.has(node.id)) continue
      if (node.kind === 'project' && node.id === root.id) {
        kept.push(node)
        keptIds.add(node.id)
        added = true
      } else if (node.parentId && keptIds.has(node.parentId)) {
        kept.push(node)
        keptIds.add(node.id)
        added = true
      } else {
        nextRemaining.push(node)
      }
    }
    remaining = nextRemaining
    if (!added) break
  }
  return kept
}

export interface ProvisionalScopeExtractInput {
  partial: unknown
  operationId: string
  projectId: string
  projectName: string
  projectDescription?: string
  rootId: string
  sequence: number
  stage?: ScopeProvisionalProgress['stage']
  /**
   * True only after the stream/object has completed structurally; when false,
   * the trailing array element is held back because it may still be receiving
   * tokens inside `partialOutputStream`.
   */
  isCompleteArray?: boolean
  updatedAt?: string
}

/**
 * Extracts validated, parent-linked, cycle-free Scope entities from a partial
 * structured AI payload.
 *
 * Guarantees:
 * - incomplete trailing streamed array elements are held back
 * - invalid objects, duplicate refs, and duplicate sibling titles are rejected
 * - out-of-order children are buffered and attached only once their parent is
 *   present (never attached to root, never given placeholder parents)
 * - canonical node ids come from `buildScopeNodeId(operationId, ref)`
 */
export function provisionalScopeFromPartial(
  input: ProvisionalScopeExtractInput,
): ScopeProvisionalProgress | null {
  const parsedEnvelope = PartialFeatureGenerationPayloadSchema.safeParse(input.partial)
  if (!parsedEnvelope.success || !Array.isArray(parsedEnvelope.data.nodes)) {
    return null
  }

  const rawItems = input.isCompleteArray
    ? parsedEnvelope.data.nodes
    : parsedEnvelope.data.nodes.slice(0, -1)
  if (rawItems.length === 0) {
    return null
  }

  const rootNode: FeatureHierarchyNode = {
    id: input.rootId,
    kind: 'project',
    parentId: null,
    title: input.projectName.trim() || 'Untitled project',
    description: input.projectDescription ?? '',
    priority: null,
    order: 0,
  }

  const seenRefs = new Set<string>()
  const seenSiblingTitles = new Set<string>()
  const siblingOrderCounters = new Map<string, number>()
  const candidates: FeatureHierarchyNode[] = []

  for (const rawItem of rawItems.slice(0, SCOPE_PROGRESS_LIMITS.maxNodes - 1)) {
    const parsedItem = FeatureGenerationModelNodeSchema.safeParse(rawItem)
    if (!parsedItem.success) {
      continue
    }
    const item = parsedItem.data
    if (seenRefs.has(item.ref)) {
      continue
    }
    if (item.kind === 'module' && item.parentRef !== null) {
      continue
    }
    if (item.kind !== 'module' && item.parentRef === null) {
      continue
    }
    const siblingKey = JSON.stringify([item.parentRef, item.kind, item.title.toLowerCase()])
    if (seenSiblingTitles.has(siblingKey)) {
      continue
    }

    seenRefs.add(item.ref)
    seenSiblingTitles.add(siblingKey)

    const parentId =
      item.parentRef === null ? input.rootId : buildScopeNodeId(input.operationId, item.parentRef)
    const nextOrder = siblingOrderCounters.get(parentId) ?? 0
    siblingOrderCounters.set(parentId, nextOrder + 1)

    candidates.push({
      id: buildScopeNodeId(input.operationId, item.ref),
      kind: item.kind,
      parentId,
      title: item.title,
      description: item.description,
      priority: item.kind === 'feature' || item.kind === 'subfeature' ? 'must-have' : null,
      order: nextOrder,
    })
  }

  if (candidates.length === 0) {
    return null
  }

  const reconciled = reconcileProgressiveEntities<FeatureHierarchyNode>({
    existing: [rootNode],
    incoming: candidates,
    isValidParent: (child, parent) => {
      const expectedKind = VALID_PARENT_KIND[child.kind]
      if (expectedKind === null) return parent === null
      return parent !== null && parent.kind === expectedKind
    },
    isEqual: areHierarchyNodesEqual,
  })

  if (!reconciled.accepted.some((node) => node.kind !== 'project')) {
    return null
  }

  const validation = validateHierarchy(reconciled.accepted)
  if (!validation.valid) {
    return null
  }

  const unresolvedRefCount = Math.min(
    reconciled.unresolved.length,
    SCOPE_PROGRESS_LIMITS.maxUnresolvedRefs,
  )

  return boundProvisionalScope({
    operationId: input.operationId,
    projectId: input.projectId,
    rootId: input.rootId,
    sequence: input.sequence,
    stage: input.stage ?? 'generating',
    nodes: reconciled.accepted,
    unresolvedRefCount,
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  })
}

/**
 * Keeps a persisted provisional Scope snapshot within size and node bounds
 * while preserving a valid parent-closed hierarchy (at least root + 1 node).
 */
export function boundProvisionalScope(
  provisional: ScopeProvisionalProgress,
): ScopeProvisionalProgress | null {
  const closed = pruneToParentClosed(provisional.nodes.slice(0, SCOPE_PROGRESS_LIMITS.maxNodes))
  if (!closed.some((node) => node.kind !== 'project')) {
    return null
  }
  const encoder = new TextEncoder()
  let nodes = closed
  for (;;) {
    if (!nodes.some((node) => node.kind !== 'project')) {
      return null
    }
    const candidate: ScopeProvisionalProgress = {
      ...provisional,
      nodes,
      unresolvedRefCount: Math.min(
        Math.max(0, provisional.unresolvedRefCount),
        SCOPE_PROGRESS_LIMITS.maxUnresolvedRefs,
      ),
    }
    if (
      encoder.encode(JSON.stringify(candidate)).byteLength <=
      SCOPE_PROGRESS_LIMITS.maxSerializedBytes
    ) {
      return validateHierarchy(candidate.nodes).valid ? candidate : null
    }
    // Remove the deepest/last non-root node and re-close parent links.
    const next = nodes.slice(0, -1)
    nodes = pruneToParentClosed(next)
  }
}

/**
 * Computes a stable signature for validated provisional content so callers can
 * skip redundant persistence and layout passes when raw tokens do not change
 * validated entity state.
 */
export function getScopeProvisionalSignature(provisional: ScopeProvisionalProgress | null): string {
  if (!provisional) return ''
  return `${provisional.operationId}:${provisional.unresolvedRefCount}:${provisional.nodes
    .map(
      (node) => `${node.id}|${node.parentId ?? ''}|${node.kind}|${node.title}|${node.description}`,
    )
    .join(';')}`
}
