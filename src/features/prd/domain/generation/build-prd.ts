import type {
  InitialPrdHandoff,
  PrdFeatureTraceability,
  PrdSectionSeed,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectRecord } from '@/schemas/project'
import { numberSectionPlan, planPrdSections, type PrdSectionKind } from './document-plan'
import { resolvePrdContext, type ResolvedPrdContext } from './project-context'
import { validatePrdDraft, type PrdValidationResult } from './validate'
import { buildOverviewContent } from './sections/overview'
import { buildRequirementsContent } from './sections/requirements'
import { buildCoreFeaturesContent } from './sections/core-features'
import { buildUserFlowContent } from './sections/user-flow'
import { buildArchitectureContent } from './sections/architecture'
import { buildTechStackContent } from './sections/tech-stack'
import {
  buildApiContractsContent,
  buildDocumentModelContent,
  buildIndexedDbContent,
  buildLocalDatabaseContent,
  buildLocalStorageContent,
  buildMockStateContent,
  buildRelationalSchemaContent,
} from './sections/data'

/**
 * Adaptive PRD generation pipeline:
 *
 * resolved project context -> resolved capabilities -> adaptive section plan ->
 * contextual section content -> structural validation -> canonical PRD handoff.
 *
 * The pipeline is deterministic and stays compatible with a future real AI
 * provider: the same resolved context and section contract can be handed to a
 * model instead of these builders.
 */

export interface BuildAdaptivePrdInput {
  project: ProjectRecord
  canvasState: ProjectFeatureCanvasState
  operationId: string
  generatedAt?: string
}

export interface AdaptivePrdBuilt {
  handoff: InitialPrdHandoff
  context: ResolvedPrdContext
  validation: PrdValidationResult
}

function contentFor(
  kind: PrdSectionKind,
  context: ResolvedPrdContext,
  sectionNumber: number,
): string {
  switch (kind) {
    case 'overview':
      return buildOverviewContent(context, sectionNumber)
    case 'requirements':
      return buildRequirementsContent(context, sectionNumber)
    case 'core-features':
      return buildCoreFeaturesContent(context, sectionNumber)
    case 'user-flow':
      return buildUserFlowContent(context, sectionNumber)
    case 'architecture':
      return buildArchitectureContent(context, sectionNumber)
    case 'relational-schema':
      return buildRelationalSchemaContent(context, sectionNumber)
    case 'document-model':
      return buildDocumentModelContent(context, sectionNumber)
    case 'local-storage-schema':
      return buildLocalStorageContent(context, sectionNumber)
    case 'indexeddb-schema':
      return buildIndexedDbContent(context, sectionNumber)
    case 'local-database-schema':
      return buildLocalDatabaseContent(context, sectionNumber)
    case 'api-contracts':
      return buildApiContractsContent(context, sectionNumber)
    case 'mock-state':
      return buildMockStateContent(context, sectionNumber)
    case 'tech-stack':
      return buildTechStackContent(context, sectionNumber)
  }
}

export function buildAdaptivePrd(input: BuildAdaptivePrdInput): AdaptivePrdBuilt {
  const { project, canvasState, operationId } = input
  const context = resolvePrdContext(project, canvasState)
  const plan = numberSectionPlan(planPrdSections(context))

  const sections: PrdSectionSeed[] = plan.map((entry, index) => ({
    id: entry.id,
    heading: entry.heading,
    content: contentFor(entry.kind, context, index + 1),
    featureIds: entry.featureIds,
  }))

  const featureTraceability: PrdFeatureTraceability[] = canvasState.nodes
    .filter((node) => node.kind === 'feature')
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((node) => ({
      featureId: node.id,
      moduleId: node.parentId,
      title: node.title,
      priority: node.priority,
    }))

  const validation = validatePrdDraft({ context, plan, sections })

  const handoff: InitialPrdHandoff = {
    operationId,
    projectId: project.id,
    projectName: context.projectName,
    hierarchyRevision: canvasState.hierarchyRevision,
    discoveryRevision: canvasState.discoveryRevision,
    stackRevision: canvasState.stackRevision,
    status: 'ready',
    summary: `${context.projectName} Spec generated from ${context.modules.length} confirmed group${
      context.modules.length === 1 ? '' : 's'
    } and ${context.features.length} confirmed feature${
      context.features.length === 1 ? '' : 's'
    } across ${plan.length} adaptive sections.`,
    sections,
    featureTraceability,
    scopeExclusions: context.scopeExclusions.map((exclusion) => ({
      id: exclusion.id,
      title: exclusion.title,
      reason: exclusion.reason,
    })),
    generatedAt: input.generatedAt ?? new Date().toISOString(),
  }

  return { handoff, context, validation }
}
