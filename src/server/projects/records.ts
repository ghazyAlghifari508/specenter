import '@tanstack/react-start/server-only'
import { ARTIFACT_DISPLAY_LABELS } from '@/lib/artifact-display'
import {
  ConfirmedDiscoveryContextSchema,
  DiscoveryDraftSchema,
  repairDraftDeclineCoherence,
} from '@/schemas/discovery'
import type { ConfirmedDiscoveryContext, DiscoveryDraft } from '@/schemas/discovery'
import {
  AssistantWorkspaceStateSchema,
  CanonicalProjectRecordSchema,
  type AssistantWorkspaceState,
  type CanonicalProjectRecord,
  type ProjectMainPreview,
  type ProjectPlatform,
} from '@/schemas/project'
import { resolveLegacyProjectPlatform } from '@/features/projects/domain/project-platform'
import {
  FeatureGenerationHandoffSchema,
  ProjectTechStackDraftSchema,
  type FeatureGenerationHandoff,
  type ProjectTechStackDraft,
} from '@/schemas/tech-stack'
import type { ProjectRow } from './store'

export function parseStoredDiscoveryDraft(row: ProjectRow): DiscoveryDraft | null {
  if (row.discoveryDraft === null || row.discoveryDraft === undefined) {
    return null
  }
  const parsed = DiscoveryDraftSchema.safeParse(row.discoveryDraft)
  if (!parsed.success) {
    throw new Error('Stored project discovery draft is invalid')
  }
  // Legacy drafts can carry required questions that also allowed "nothing
  // else". Readers must agree with the repaired client view so a persisted
  // question keeps one canonical definition.
  return repairDraftDeclineCoherence(parsed.data)
}

export function parseStoredConfirmedDiscovery(row: ProjectRow): ConfirmedDiscoveryContext | null {
  if (row.confirmedDiscovery === null || row.confirmedDiscovery === undefined) {
    return null
  }
  const parsed = ConfirmedDiscoveryContextSchema.safeParse(row.confirmedDiscovery)
  if (!parsed.success || parsed.data.projectId !== row.id) {
    throw new Error('Stored project confirmed discovery context is invalid')
  }
  return parsed.data
}

export function parseStoredTechStackDraft(row: ProjectRow): ProjectTechStackDraft | null {
  if (row.techStackDraft === null || row.techStackDraft === undefined) {
    return null
  }
  const parsed = ProjectTechStackDraftSchema.safeParse(row.techStackDraft)
  if (!parsed.success || parsed.data.projectId !== row.id) {
    throw new Error('Stored project tech stack draft is invalid')
  }
  return parsed.data
}

export function parseStoredAssistantState(row: ProjectRow): AssistantWorkspaceState | null {
  if (row.assistantState === null || row.assistantState === undefined) return null
  const parsed = AssistantWorkspaceStateSchema.safeParse(row.assistantState)
  if (!parsed.success) {
    throw new Error('Stored Workspace Assistant state is invalid')
  }
  return parsed.data
}

export function parseStoredFeatureGenerationHandoff(
  row: ProjectRow,
): FeatureGenerationHandoff | null {
  if (row.featureGenerationHandoff === null || row.featureGenerationHandoff === undefined) {
    return null
  }
  const parsed = FeatureGenerationHandoffSchema.safeParse(row.featureGenerationHandoff)
  if (
    !parsed.success ||
    parsed.data.projectId !== row.id ||
    parsed.data.confirmedDiscovery.projectId !== row.id
  ) {
    throw new Error('Stored project feature generation handoff is invalid')
  }
  return parsed.data
}

function deriveMainPreview(
  row: ProjectRow,
  discoveryDraft: DiscoveryDraft | null,
  confirmedDiscovery: ConfirmedDiscoveryContext | null,
  techStackDraft: ProjectTechStackDraft | null,
  handoff: FeatureGenerationHandoff | null,
): ProjectMainPreview {
  if (row.planningStage === 'workspace') {
    return {
      kind: 'prd',
      documentLabel: ARTIFACT_DISPLAY_LABELS.prd.label,
      overviewHeading: row.initialPrdHandoff?.sections[0]?.heading ?? 'Product overview',
      featureItems: row.initialPrdHandoff?.featureTraceability
        .slice(0, 4)
        .map((feature) => feature.title),
      guidanceText:
        row.initialPrdHandoff?.summary ||
        confirmedDiscovery?.analysisSummary ||
        discoveryDraft?.analysisSummary ||
        row.description ||
        'Project workspace',
    }
  }

  if (row.planningStage === 'features' && row.featureCanvasState) {
    const modules = row.featureCanvasState.nodes.filter((node) => node.kind === 'module')
    const count = row.featureCanvasState.nodes.filter((node) => node.kind === 'feature').length
    return {
      kind: 'features',
      documentLabel: 'Feature Canvas',
      overviewHeading: `${modules.length} modules - ${count} features`,
      featureItems: modules.slice(0, 4).map(({ title }) => title),
      guidanceText: `${count} top-level features organized across ${modules.length} modules.`,
    }
  }

  if (handoff) {
    const moduleTitles = handoff.seedNodes
      .filter((node) => node.kind === 'module')
      .map((node) => node.title)
      .slice(0, 4)
    return {
      kind: 'features',
      documentLabel: 'Feature Seed',
      overviewHeading: 'Prepared modules',
      featureItems: moduleTitles,
      guidanceText: `${handoff.seedNodes.length} hierarchy nodes prepared for Feature Canvas.`,
    }
  }

  if (techStackDraft) {
    const selectedCount = techStackDraft.selections.filter(
      (item) => item.technologyId !== null,
    ).length
    const totalCount = techStackDraft.categories.length
    return {
      kind: 'brief',
      documentLabel: 'Tech Stack Brief',
      overviewHeading: 'Tech stack selection',
      guidanceText: `${selectedCount} of ${totalCount} categories selected`,
    }
  }

  if (confirmedDiscovery) {
    return {
      kind: 'brief',
      documentLabel: 'Discovery Brief',
      overviewHeading: 'Confirmed discovery scope',
      guidanceText: confirmedDiscovery.analysisSummary,
    }
  }

  if (discoveryDraft && row.discoveryWriteRevision > 0) {
    const total = discoveryDraft.questions.length
    const questionPos = Math.min(discoveryDraft.currentQuestionIndex + 1, total)
    const stageGuidance =
      discoveryDraft.viewMode === 'review'
        ? 'Discovery answers ready for review'
        : `Question ${questionPos} of ${total} in progress`
    return {
      kind: 'brief',
      documentLabel: 'Discovery Brief',
      overviewHeading: 'Discovery progress',
      guidanceText: stageGuidance,
    }
  }

  return {
    kind: 'brief',
    documentLabel: 'Idea Brief',
    overviewHeading: 'Idea summary',
    guidanceText: discoveryDraft?.analysisSummary || row.description,
  }
}

/**
 * Maps a canonical database row into the validated, client-safe project
 * contract. P04 project fields and P05 planning artifacts are canonical
 * PostgreSQL state; deferred P07-P10 workspace artifacts stay in the
 * transitional browser overlay.
 */
function resolveStoredProjectPlatform(
  row: ProjectRow,
  confirmedDiscovery: ConfirmedDiscoveryContext | null,
  discoveryDraft: DiscoveryDraft | null,
  techStackDraft: ProjectTechStackDraft | null,
): ProjectPlatform {
  if (row.platform === 'web' || row.platform === 'mobile') {
    return row.platform
  }
  return resolveLegacyProjectPlatform({
    name: row.name,
    description: row.description,
    confirmedDiscovery,
    discoveryDraft,
    techStackDraft,
  })
}

export function toProjectRecord(row: ProjectRow): CanonicalProjectRecord {
  const discoveryDraft = parseStoredDiscoveryDraft(row)
  const confirmedDiscovery = parseStoredConfirmedDiscovery(row)
  const techStackDraft = parseStoredTechStackDraft(row)
  const featureGenerationHandoff = parseStoredFeatureGenerationHandoff(row)
  const assistantState = parseStoredAssistantState(row)
  return CanonicalProjectRecordSchema.parse({
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    description: row.description,
    platform: resolveStoredProjectPlatform(row, confirmedDiscovery, discoveryDraft, techStackDraft),
    lifecycle: row.lifecycle,
    planningStage: row.planningStage,
    isDraft: row.isDraft,
    revision: row.revision,
    discoveryWriteRevision: row.discoveryWriteRevision,
    techStackWriteRevision: row.techStackWriteRevision,
    assistantWriteRevision: row.assistantWriteRevision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    mainPreview: deriveMainPreview(
      row,
      discoveryDraft,
      confirmedDiscovery,
      techStackDraft,
      featureGenerationHandoff,
    ),
    acceptancePreview: null,
    taskGraphPreview: null,
    discoveryDraft,
    confirmedDiscovery,
    techStackDraft,
    featureGenerationHandoff,
    featureCanvasState:
      row.planningStage === 'features' || row.planningStage === 'workspace'
        ? row.featureCanvasState
        : null,
    initialPrdHandoff: row.initialPrdHandoff,
    projectAssistantState: assistantState?.projectAssistantState ?? null,
  })
}
