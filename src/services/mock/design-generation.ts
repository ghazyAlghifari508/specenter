import {
  buildDesignScreensFromState,
  resolveDesignDirection,
} from '@/features/design/domain/design-generation'
import { deviceForViewport } from '@/features/design/domain/canvas-layout'
import { DESIGN_PROGRESS_LIMITS } from '@/features/design/domain/generation/provisional-design'
import {
  hasCommittedDesign,
  resolveDesignApplicability,
} from '@/features/projects/domain/artifact-availability'
import { resolveConfirmedCapabilities } from '@/features/tech-stack/domain/stack-capabilities'
import type { DesignScreen, ProjectDesignArtifact } from '@/schemas/design'
import {
  DesignGenerationError,
  type DesignGenerationService,
  type GenerateDesignRequest,
} from '@/services/design-generation'

const DEFAULT_DESIGN_GENERATION_DELAY_MS = 750

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new DesignGenerationError('cancelled', 'Design generation cancelled.'))
      : Promise.resolve()
  }

  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DesignGenerationError('cancelled', 'Design generation cancelled.'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(new DesignGenerationError('cancelled', 'Design generation cancelled.'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Mock Design generation (R38.33). Runs the real local pipeline in three
 * sequential stages — resolve direction, map feature screens, assemble the
 * artifact — so ordering, gating and failure behaviour match a future real
 * service. Screens derive deterministically from the confirmed feature
 * hierarchy and the live AC snapshot; no HTML is produced (R38.34).
 */
export function createMockDesignGenerationService(): {
  generateDesign: (request: GenerateDesignRequest) => Promise<ProjectDesignArtifact>
} {
  return {
    async generateDesign(request: GenerateDesignRequest) {
      const { project, document, acWorkspace, signal } = request

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new DesignGenerationError(
          'offline',
          'You appear to be offline. Reconnect and try generating the design again.',
        )
      }
      if (signal?.aborted) {
        throw new DesignGenerationError('cancelled', 'Design generation cancelled.')
      }
      if (project.planningStage !== 'workspace' || !project.prdWorkspaceState?.document) {
        throw new DesignGenerationError(
          'missing-prerequisites',
          'A confirmed Spec is required before generating design.',
        )
      }
      if (acWorkspace.criteria.length === 0) {
        throw new DesignGenerationError(
          'missing-prerequisites',
          'Generate acceptance criteria before generating design.',
        )
      }
      if (hasCommittedDesign(project)) {
        throw new DesignGenerationError(
          'existing-artifact',
          'A design artifact already exists for this project.',
        )
      }
      if (resolveDesignApplicability(project) === 'not-applicable') {
        throw new DesignGenerationError(
          'not-applicable',
          'Design is not applicable to this non-UI project.',
        )
      }

      const stageMs = (request.delayMs ?? DEFAULT_DESIGN_GENERATION_DELAY_MS) / 3

      // Stage 1: resolve the Design Direction (recorded selection or
      // the deterministic default — never presented as AI-generated).
      await waitWithAbort(stageMs, signal)
      const designDirection = resolveDesignDirection(project)

      // Stage 2: map confirmed features to structural screens.
      await waitWithAbort(stageMs, signal)
      const nowIso = new Date().toISOString()
      const platform = project.platform ?? resolveConfirmedCapabilities(project).platform
      const screens: DesignScreen[] = buildDesignScreensFromState({
        projectId: project.id,
        featureCanvasState: project.featureCanvasState,
        criteria: acWorkspace.criteria,
        platform,
        direction: designDirection,
        nowIso,
      })
      if (screens.length === 0) {
        throw new DesignGenerationError(
          'missing-prerequisites',
          'Confirmed features are required before generating design.',
        )
      }

      request.onProgress?.({
        provisional: {
          screens: [],
          frames: screens.slice(0, DESIGN_PROGRESS_LIMITS.maxScreens).map((screen) => ({
            id: screen.id,
            key: screen.id.slice(0, 60),
            name: screen.name,
            description: screen.description ?? screen.name,
            screenType: screen.screenType,
            featureIds: screen.featureIds,
            acceptanceCriterionIds: screen.acceptanceCriterionIds,
            interactions: [],
            device: screen.device ?? deviceForViewport(screen.viewport),
            viewport: screen.viewport,
            status: 'generating',
          })),
          totalScreens: screens.length,
          completedScreens: 0,
          updatedAt: nowIso,
        },
      })

      // Stage 3: assemble the canonical artifact against the exact source
      // versions the controller validated before generation.
      await waitWithAbort(stageMs, signal)
      return {
        id: `design_${project.id}_${request.operationId}`,
        projectId: project.id,
        versionId: `designver_${project.id}_1`,
        sourceReferences: {
          specificationVersionId: document.documentRevision,
          acceptanceCriteriaVersionId: acWorkspace.revision,
          designDirectionId: designDirection.id,
        },
        designDirection,
        screens,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
    },
  }
}

export const mockDesignGenerationService: DesignGenerationService =
  createMockDesignGenerationService()
