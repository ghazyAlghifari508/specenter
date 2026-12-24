import { z } from 'zod'

/**
 * Explicit canonical decision for the optional Wireframe input to Spec
 * generation. It is bound to the Feature Canvas hierarchy revision it was made
 * for: a later hierarchy change requires a fresh decision. It is independent of
 * viewport/layout state and never changes `hierarchyRevision`.
 */
export const WireframeDecisionSchema = z.object({
  status: z.enum(['included', 'skipped']),
  hierarchyRevision: z.string().min(1),
  decidedAt: z.string().min(1),
})
export type WireframeDecision = z.infer<typeof WireframeDecisionSchema>

/** True when the user explicitly chose to generate the Spec without a Wireframe for this hierarchy. */
export function isWireframeSkippedForHierarchy(
  decision: WireframeDecision | null | undefined,
  hierarchyRevision: string,
): boolean {
  return decision?.status === 'skipped' && decision.hierarchyRevision === hierarchyRevision
}
