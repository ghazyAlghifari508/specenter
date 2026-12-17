import type { AcceptanceCriterion } from '@/schemas/ac'
import type { DesignScreen, ProjectDesignArtifact } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import { createAcWorkspaceFromGeneration } from '@/features/ac/domain/criteria'
import { resolveScreenHtml } from './frame-document'
import { buildScreenNavigation } from './prototype-navigation'

/**
 * Materializes canonical HTML for every Design screen, matching the Design
 * canvas and assistant request paths. Legacy screens without stored HTML are
 * rebuilt deterministically from the Direction and app-shell navigation.
 */
export function resolveDesignArtifactScreens(artifact: ProjectDesignArtifact): DesignScreen[] {
  const navigation = buildScreenNavigation(artifact.screens)
  return artifact.screens.map((screen) => ({
    ...screen,
    html: resolveScreenHtml({
      screen,
      direction: artifact.designDirection,
      featureTitles: [screen.name],
      criteriaTitles: [],
      navigation,
    }),
  }))
}

export function resolveProjectCriteria(project: ProjectRecord): AcceptanceCriterion[] {
  if (project.acWorkspaceState) return project.acWorkspaceState.criteria
  if (project.acceptanceCriteriaGenerationResult) {
    return createAcWorkspaceFromGeneration(
      project.id,
      project.acceptanceCriteriaGenerationResult,
      undefined,
      project.featureCanvasState?.nodes ?? [],
    ).criteria
  }
  return []
}

export function resolveProjectSourceDocument(project: ProjectRecord) {
  return project.prdWorkspaceState?.document ?? null
}
