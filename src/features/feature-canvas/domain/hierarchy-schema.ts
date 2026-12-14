import { z } from 'zod'

export const FeatureNodeKindSchema = z.enum(['project', 'module', 'feature', 'subfeature'])
export type FeatureNodeKind = z.infer<typeof FeatureNodeKindSchema>

export const FeaturePrioritySchema = z.enum(['must-have', 'should-have', 'optional'])
export type FeaturePriority = z.infer<typeof FeaturePrioritySchema>

export const FeatureHierarchyNodeSchema = z.object({
  id: z.string().min(1),
  kind: FeatureNodeKindSchema,
  parentId: z.string().nullable(),
  title: z.string().min(1),
  description: z.string().default(''),
  priority: FeaturePrioritySchema.nullable().default(null),
  order: z.number().int().min(0),
})
export type FeatureHierarchyNode = z.infer<typeof FeatureHierarchyNodeSchema>

export const NodePositionSchema = z.object({
  x: z.number(),
  y: z.number(),
})
export type NodePosition = z.infer<typeof NodePositionSchema>

export const ViewportStateSchema = z.object({
  x: z.number(),
  y: z.number(),
  zoom: z.number(),
})
export type ViewportState = z.infer<typeof ViewportStateSchema>

export const PartialGenerationInfoSchema = z.object({
  generatedCount: z.number().int().min(0),
  expectedCount: z.number().int().min(1),
  missingModuleTitles: z.array(z.string()),
})
export type PartialGenerationInfo = z.infer<typeof PartialGenerationInfoSchema>

/**
 * Explicit product boundary (R39.3). The canonical `nodes` collection remains
 * the included hierarchy; exclusions record what was deliberately left out.
 * `branchNodes`/`branchPositions` preserve a previously included branch so it
 * can be restored with its original identities; manually entered exclusions
 * leave them empty.
 */
export const ScopeExclusionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  reason: z.string().default(''),
  branchNodes: z.array(FeatureHierarchyNodeSchema).default([]),
  branchPositions: z.record(z.string(), NodePositionSchema).default({}),
})
export type ScopeExclusion = z.infer<typeof ScopeExclusionSchema>

export const ProjectFeatureCanvasStateSchema = z.object({
  projectId: z.string().min(1),
  hierarchyRevision: z.string().min(1),
  discoveryRevision: z.string().min(1),
  stackRevision: z.string().min(1),
  nodes: z.array(FeatureHierarchyNodeSchema),
  positions: z.record(z.string(), NodePositionSchema),
  hasInitialLayout: z.boolean().default(false),
  collapsedIds: z.array(z.string()).default([]),
  viewport: ViewportStateSchema.nullable().optional(),
  partialGeneration: PartialGenerationInfoSchema.nullable().optional(),
  scopeExclusions: z.array(ScopeExclusionSchema).default([]),
  updatedAt: z.string(),
})
export type ProjectFeatureCanvasState = z.infer<typeof ProjectFeatureCanvasStateSchema>

export const PrdSectionSeedSchema = z.object({
  id: z.string().min(1),
  heading: z.string().min(1),
  content: z.string().min(1),
  featureIds: z.array(z.string()),
})
export type PrdSectionSeed = z.infer<typeof PrdSectionSeedSchema>

export const PrdFeatureTraceabilitySchema = z.object({
  featureId: z.string().min(1),
  moduleId: z.string().nullable(),
  title: z.string().min(1),
  priority: FeaturePrioritySchema.nullable(),
})
export type PrdFeatureTraceability = z.infer<typeof PrdFeatureTraceabilitySchema>

export const InitialPrdHandoffSchema = z.object({
  operationId: z.string().min(1),
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  hierarchyRevision: z.string().min(1),
  discoveryRevision: z.string().min(1),
  stackRevision: z.string().min(1),
  status: z.literal('ready'),
  summary: z.string().min(1),
  sections: z.array(PrdSectionSeedSchema),
  featureTraceability: z.array(PrdFeatureTraceabilitySchema),
  scopeExclusions: z
    .array(
      z.object({
        id: z.string().min(1),
        title: z.string().min(1),
        reason: z.string().default(''),
      }),
    )
    .optional(),
  generatedAt: z.string(),
})
export type InitialPrdHandoff = z.infer<typeof InitialPrdHandoffSchema>

export const NODE_DIMENSIONS_BY_KIND: Record<FeatureNodeKind, { width: number; height: number }> = {
  project: { width: 220, height: 60 },
  module: { width: 200, height: 60 },
  feature: { width: 176, height: 56 },
  subfeature: { width: 158, height: 34 },
}

function hashRevisionPayload(payload: string): string {
  let hash = 2166136261
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `hier_${(hash >>> 0).toString(36)}`
}

function canonicalNodePayload(node: FeatureHierarchyNode) {
  return {
    id: node.id,
    kind: node.kind,
    parentId: node.parentId,
    title: node.title,
    description: node.description,
    priority: node.priority,
    order: node.order,
  }
}

/**
 * Meaningful scope revision (R39.3 §16). Explicit exclusions are planning
 * decisions, so a non-empty exclusion collection participates in the hash.
 * With no exclusions the payload is byte-identical to the legacy nodes-only
 * hash, preserving revision compatibility for existing projects.
 */
export function computeHierarchyRevision(
  nodes: readonly FeatureHierarchyNode[],
  exclusions?: readonly ScopeExclusion[],
): string {
  const canonical = [...nodes]
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map(canonicalNodePayload)
  if (!exclusions || exclusions.length === 0) {
    return hashRevisionPayload(JSON.stringify(canonical))
  }
  const canonicalExclusions = [...exclusions]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((exclusion) => ({
      id: exclusion.id,
      title: exclusion.title,
      reason: exclusion.reason,
      branchNodes: [...exclusion.branchNodes]
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
        .map(canonicalNodePayload),
    }))
  return hashRevisionPayload(JSON.stringify({ nodes: canonical, exclusions: canonicalExclusions }))
}
