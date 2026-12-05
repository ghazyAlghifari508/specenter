import { extractPlainText, extractTocHeadings } from '@/features/prd/domain/document-identity'
import type {
  AcceptanceCriteriaGenerationResult,
  AcceptanceCriterionSeed,
  PrdJsonNode,
} from '@/schemas/prd'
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
      const headingBySection = new Map(headings.map((heading) => [heading.sectionId, heading]))
      const mappedSections = request.document.sectionMappings.filter(
        (mapping) => mapping.sourceFeatureIds.length > 0,
      )
      const deepestMappingByFeature = new Map<string, number>()
      for (const mapping of mappedSections) {
        for (const featureId of mapping.sourceFeatureIds) {
          deepestMappingByFeature.set(
            featureId,
            Math.max(deepestMappingByFeature.get(featureId) ?? 0, mapping.level),
          )
        }
      }
      const hierarchyNodes = request.project.featureCanvasState?.nodes ?? []
      const nodeById = new Map(hierarchyNodes.map((n) => [n.id, n]))

      const criteria: AcceptanceCriterionSeed[] = []
      let acCounter = 1
      const seenPairs = new Set<string>()

      for (const mapping of mappedSections) {
        const heading = headingBySection.get(mapping.sectionId)
        if (!heading || heading.level < 2) continue
        const sectionText = readSectionText(
          request.document.content.content ?? [],
          mapping.sectionId,
        )
        const requirementText = sectionText || heading.text
        if (!requirementText.trim()) continue

        for (const featureId of mapping.sourceFeatureIds) {
          if (mapping.level < (deepestMappingByFeature.get(featureId) ?? mapping.level)) continue
          const featureNode = nodeById.get(featureId)
          if (!featureNode || featureNode.kind !== 'feature') continue
          if (
            /not confirmed yet|details require confirmation|no feature behavior/i.test(
              requirementText,
            )
          ) {
            continue
          }
          const pair = `${featureId}:${mapping.sectionId}`
          if (seenPairs.has(pair)) continue
          seenPairs.add(pair)
          const moduleNode = featureNode.parentId ? nodeById.get(featureNode.parentId) : null
          const code = `AC-${String(acCounter).padStart(2, '0')}`
          acCounter += 1
          criteria.push({
            id: code,
            featureId,
            moduleTitle: moduleNode?.kind === 'module' ? moduleNode.title : heading.text,
            sourceRequirementIds: [mapping.sectionId],
            title: featureNode.title,
            givenText: `The user is working in the ${moduleNode?.kind === 'module' ? moduleNode.title : 'confirmed'} area.`,
            whenText: `The user uses ${featureNode.title.toLocaleLowerCase()}.`,
            thenText: requirementText,
            additionalConditions: [],
            scenarioType: null,
            order: criteria.length,
          })
        }
      }

      if (criteria.length === 0) {
        throw new AcGenerationError(
          'failed',
          'The confirmed PRD has no specific, feature-linked requirement details to turn into testable acceptance criteria. Add concrete behavior to a feature requirement and try again.',
        )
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

function readSectionText(content: readonly PrdJsonNode[], sectionId: string): string {
  const start = content.findIndex(
    (node) => node.type === 'heading' && node.attrs?.blockId === sectionId,
  )
  if (start < 0) return ''
  const startLevel = Number(content[start]?.attrs?.level ?? 2)
  const blocks: string[] = []
  for (let index = start + 1; index < content.length; index += 1) {
    const node = content[index]!
    if (node.type === 'heading' && Number(node.attrs?.level ?? 2) <= startLevel) break
    const text = extractPlainText(node).trim()
    if (text) blocks.push(text)
  }
  return blocks.join('\n')
}

export const mockAcceptanceCriteriaGenerationService: AcceptanceCriteriaGenerationService =
  createMockAcceptanceCriteriaGenerationService()
