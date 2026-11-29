import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import type { AcceptanceCriteriaGenerationResult, AcceptanceCriterionSeed } from '@/schemas/prd'
import {
  AcGenerationError,
  type AcceptanceCriteriaGenerationService,
  type GenerateAcceptanceCriteriaRequest,
} from '@/services/acceptance-criteria-generation'

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new AcGenerationError('cancelled', 'AC generation cancelled.'))
      : Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AcGenerationError('cancelled', 'AC generation cancelled.'))
      return
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    function onAbort() {
      clearTimeout(timer)
      reject(new AcGenerationError('cancelled', 'AC generation cancelled.'))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function createMockAcceptanceCriteriaGenerationService(): AcceptanceCriteriaGenerationService {
  return {
    async generateAcceptanceCriteria(
      request: GenerateAcceptanceCriteriaRequest,
    ): Promise<AcceptanceCriteriaGenerationResult> {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new AcGenerationError(
          'offline',
          'Connection interrupted. Your PRD content and history remain preserved.',
        )
      }

      await waitWithAbort(request.delayMs ?? 750, request.signal)

      if (request.signal?.aborted) {
        throw new AcGenerationError('cancelled', 'AC generation cancelled.')
      }

      if (request.simulateOutcome === 'offline' || request.simulateOutcome === 'failed') {
        throw new AcGenerationError(
          request.simulateOutcome,
          'Your PRD content and revision history are preserved.',
        )
      }

      if (request.simulateOutcome === 'insufficient-usage') {
        const isFree = (request.planTier ?? 'free').toLowerCase() === 'free'
        throw new AcGenerationError(
          'insufficient-usage',
          isFree
            ? 'Not enough AI usage remaining on your Free plan to generate acceptance criteria.'
            : 'Usage limit reached for this billing window. Your PRD remains saved.',
          isFree,
        )
      }

      const headings = extractTocHeadings(request.document.content)
      const mappingBySection = new Map(
        request.document.sectionMappings.map((m) => [m.sectionId, m]),
      )

      const hierarchyNodes = request.project.featureCanvasState?.nodes ?? []
      const nodeById = new Map(hierarchyNodes.map((n) => [n.id, n]))

      const criteria: AcceptanceCriterionSeed[] = []
      let acCounter = 1

      for (const h of headings) {
        // Focus concrete criteria generation on requirement headings (level 3 or non-overview headings)
        if (h.level === 1) {
          continue
        }
        const mapping = mappingBySection.get(h.sectionId)
        const featureIds = mapping?.sourceFeatureIds ?? []

        if (featureIds.length > 0) {
          for (const fid of featureIds) {
            const featureNode = nodeById.get(fid)
            const moduleNode = featureNode?.parentId ? nodeById.get(featureNode.parentId) : null
            const code = `AC-${String(acCounter).padStart(2, '0')}`
            acCounter += 1
            criteria.push({
              id: code,
              featureId: fid,
              moduleTitle: moduleNode?.title ?? h.text,
              sourceRequirementIds: [h.sectionId],
              title: featureNode ? `Verify ${featureNode.title}` : `Verify ${h.text}`,
              givenText: `the user has access to ${request.project.name} and opens ${h.text}`,
              whenText: `valid input is submitted for ${featureNode?.title ?? h.text}`,
              thenText: 'the action persists cleanly and displays accurate confirmation',
              additionalConditions: [],
              scenarioType: null,
            })
          }
        } else if (!h.text.toLowerCase().includes('functional requirements')) {
          const code = `AC-${String(acCounter).padStart(2, '0')}`
          acCounter += 1
          criteria.push({
            id: code,
            featureId: null,
            moduleTitle: h.text,
            sourceRequirementIds: [h.sectionId],
            title: `Verify ${h.text}`,
            givenText: `the user is in ${request.project.name}`,
            whenText: `requirements under "${h.text}" are exercised`,
            thenText: 'expected behavior matches the committed PRD specification',
            additionalConditions: [],
            scenarioType: null,
          })
        }
      }

      if (criteria.length === 0) {
        criteria.push({
          id: 'AC-01',
          featureId: null,
          moduleTitle: request.project.name,
          sourceRequirementIds: [],
          title: `Core workflow for ${request.project.name}`,
          givenText: 'an authenticated user opens the workspace',
          whenText: 'the primary capability is invoked',
          thenText: 'state persists reliably across sessions',
          additionalConditions: [],
          scenarioType: null,
        })
      }

      return {
        operationId: request.operationId,
        projectId: request.project.id,
        projectName: request.project.name,
        sourcePrdRevision: request.document.documentRevision,
        sourceMeaningfulPrdRevision: request.document.meaningfulRevision,
        sourceFeatureRevision: request.document.sourceFeatureRevision,
        criteria,
        generatedAt: new Date().toISOString(),
      }
    },
  }
}

export const mockAcceptanceCriteriaGenerationService: AcceptanceCriteriaGenerationService =
  createMockAcceptanceCriteriaGenerationService()
