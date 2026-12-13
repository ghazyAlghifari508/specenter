import {
  buildDesignScreensFromState,
  resolveDesignDirection,
} from '@/features/design/domain/design-generation'
import {
  hasCommittedDesign,
  resolveDesignApplicability,
} from '@/features/projects/domain/artifact-availability'
import { resolveConfirmedCapabilities } from '@/features/tech-stack/domain/stack-capabilities'
import type { DesignScreen } from '@/schemas/design'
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
export function createMockDesignGenerationService(): DesignGenerationService {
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
      if (hasCommittedDesign(project) && !request.regenerate) {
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
      const platform = resolveConfirmedCapabilities(project).platform
      const screens: DesignScreen[] = buildDesignScreensFromState({
        projectId: project.id,
        featureCanvasState: project.featureCanvasState,
        criteria: acWorkspace.criteria,
        platform,
        direction: designDirection,
        nowIso,
        ...(request.regenerate
          ? { previousScreens: project.designGenerationResult?.screens ?? [] }
          : {}),
      })
      if (screens.length === 0) {
        throw new DesignGenerationError(
          'missing-prerequisites',
          'Confirmed features are required before generating design.',
        )
      }

      // Stage 3: assemble the canonical artifact against the exact source
      // versions the controller validated before generation.
      await waitWithAbort(stageMs, signal)
      const existingVersionId = project.designGenerationResult?.versionId
      const existingVersionNumber = existingVersionId
        ? Number.parseInt(existingVersionId.split('_').pop() ?? '1', 10) || 1
        : 1
      const nextVersionNumber =
        request.regenerate && existingVersionId ? existingVersionNumber + 1 : 1
      return {
        id: `design_${project.id}_${request.operationId}`,
        projectId: project.id,
        versionId: `designver_${project.id}_${nextVersionNumber}`,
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
