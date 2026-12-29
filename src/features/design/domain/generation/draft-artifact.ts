import type { DesignScreen, ProjectDesignArtifact } from '@/schemas/design'
import type { ProjectRecord } from '@/schemas/project'
import { computeInitialPositions } from '../canvas-layout'
import { resolveDesignDirection } from '../design-generation'
import { resolveFrameDisplaySize } from '../frame-document'
import { resolveDraftEdits, type DesignDraftChanges } from './draft-changes'
import type { DesignPlannedFrame, DesignProvisionalDocument } from './provisional-design'

function plannedScreen(frame: DesignPlannedFrame, timestamp: string): DesignScreen {
  return {
    id: frame.id,
    name: frame.name,
    description: frame.description,
    featureIds: frame.featureIds,
    acceptanceCriterionIds: frame.acceptanceCriterionIds,
    screenType: frame.screenType,
    viewport: frame.viewport,
    device: frame.device,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

/** Artifact and version identity of a project's draft; constant across retries. */
export function designDraftId(projectId: string): string {
  return `draft_${projectId}`
}

/**
 * Canvas view of a design that is not accepted yet. Every planned frame is
 * present from the start, in plan order and at the position the accepted design
 * will use, so frames fill in place and never move. Its identity is constant:
 * a retry continues the same canvas. Changes the user already made are shown on
 * top of the generated content.
 */
export function buildDraftDesignArtifact(
  project: ProjectRecord,
  draft: DesignProvisionalDocument | undefined,
  changes?: DesignDraftChanges,
): ProjectDesignArtifact {
  const direction = resolveDesignDirection(project)
  const timestamp = draft?.updatedAt ?? project.updatedAt
  const ready = new Map(draft?.screens.map((screen) => [screen.id, screen]) ?? [])
  const screens: DesignScreen[] =
    draft?.frames?.map((frame) => ready.get(frame.id) ?? plannedScreen(frame, timestamp)) ??
    draft?.screens ??
    []
  const positions = computeInitialPositions(
    screens.map((screen) => ({
      id: screen.id,
      ...resolveFrameDisplaySize(screen, screen.html ?? ''),
      groupKey: screen.name,
    })),
  )
  const edited = new Map(
    changes ? resolveDraftEdits(changes, screens).map((edit) => [edit.id, edit.html]) : [],
  )
  return {
    id: designDraftId(project.id),
    projectId: project.id,
    versionId: designDraftId(project.id),
    sourceReferences: {
      specificationVersionId: project.prdWorkspaceState?.document.documentRevision ?? 'draft',
      acceptanceCriteriaVersionId: project.acWorkspaceState?.revision ?? 'draft',
      designDirectionId: direction.id,
    },
    designDirection: direction,
    screens: screens.map((screen) => {
      const layout = changes?.frames[screen.id]
      const position = layout?.position ?? positions.get(screen.id)
      const html = edited.get(screen.id)
      return {
        ...screen,
        ...(position ? { position } : {}),
        ...(layout?.device ? { device: layout.device } : {}),
        ...(html ? { html } : {}),
      }
    }),
    ...(changes?.canvasState ? { canvasState: changes.canvasState } : {}),
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}
