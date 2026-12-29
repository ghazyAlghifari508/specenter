import '@tanstack/react-start/server-only'
import { stableJson } from '@/lib/stable-json'
import { ConfirmedDiscoveryContextSchema } from '@/schemas/discovery'
import {
  FeatureGenerationHandoffSchema,
  ProjectTechStackDraftSchema,
  computeDiscoveryRevision,
  computeStackRevision,
} from '@/schemas/tech-stack'
import type { ProjectRow } from './store'

/**
 * True only when the persisted P05 source chain is complete and internally
 * consistent: confirmed Discovery, accepted Tech Stack draft, and a Feature
 * Generation handoff derived from those exact content revisions.
 */
export function hasCompletePlanningSourceChain(
  row: Pick<
    ProjectRow,
    'id' | 'confirmedDiscovery' | 'techStackDraft' | 'featureGenerationHandoff'
  >,
): boolean {
  const confirmed = ConfirmedDiscoveryContextSchema.safeParse(row.confirmedDiscovery)
  const stack = ProjectTechStackDraftSchema.safeParse(row.techStackDraft)
  const handoff = FeatureGenerationHandoffSchema.safeParse(row.featureGenerationHandoff)
  if (!confirmed.success || !stack.success || !handoff.success) {
    return false
  }
  if (
    confirmed.data.projectId !== row.id ||
    stack.data.projectId !== row.id ||
    handoff.data.projectId !== row.id ||
    handoff.data.confirmedDiscovery.projectId !== row.id
  ) {
    return false
  }
  const discoveryRevision = computeDiscoveryRevision(confirmed.data)
  const stackRevision = computeStackRevision({
    architectureMode: stack.data.architectureMode,
    categories: stack.data.categories,
    selections: stack.data.selections,
    customTechnologies: stack.data.customTechnologies,
  })
  return (
    stack.data.discoveryRevision === discoveryRevision &&
    handoff.data.discoveryRevision === discoveryRevision &&
    handoff.data.stackRevision === stackRevision &&
    stableJson(handoff.data.confirmedDiscovery) === stableJson(confirmed.data) &&
    stableJson(handoff.data.categories) === stableJson(stack.data.categories) &&
    stableJson(handoff.data.selections) === stableJson(stack.data.selections) &&
    stableJson(handoff.data.customTechnologies) === stableJson(stack.data.customTechnologies)
  )
}
