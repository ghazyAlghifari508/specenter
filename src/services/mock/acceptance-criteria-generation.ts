import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import { extractPlainText, extractTocHeadings } from '@/features/prd/domain/document-identity'
import { resolvePrdContext } from '@/features/prd/domain/generation/project-context'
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
      // Deepest PRD requirement section each feature is linked to. Fallback
      // criteria cite it so every criterion keeps a real heading reference
      // instead of a fabricated requirement id.
      const deepestSectionByFeature = new Map<string, { sectionId: string; level: number }>()
      for (const mapping of mappedSections) {
        for (const featureId of mapping.sourceFeatureIds) {
          deepestMappingByFeature.set(
            featureId,
            Math.max(deepestMappingByFeature.get(featureId) ?? 0, mapping.level),
          )
          const current = deepestSectionByFeature.get(featureId)
          if (!current || mapping.level > current.level) {
            deepestSectionByFeature.set(featureId, {
              sectionId: mapping.sectionId,
              level: mapping.level,
            })
          }
        }
      }
      const canvasState: ProjectFeatureCanvasState = request.project.featureCanvasState ?? {
        projectId: request.project.id,
        hierarchyRevision: '',
        discoveryRevision: '',
        stackRevision: '',
        nodes: [],
        positions: {},
        hasInitialLayout: false,
        collapsedIds: [],
        updatedAt: '',
      }
      const hierarchyNodes = canvasState.nodes
      const nodeById = new Map(hierarchyNodes.map((n) => [n.id, n]))

      const criteria: AcceptanceCriterionSeed[] = []
      let acCounter = 1
      const seenPairs = new Set<string>()
      const coveredFeatureIds = new Set<string>()

      for (const mapping of mappedSections) {
        const heading = headingBySection.get(mapping.sectionId)
        if (!heading || heading.level < 2) continue
        const statements = readSectionStatements(
          request.document.content.content ?? [],
          mapping.sectionId,
        )
        const requirementText = statements.join('\n') || heading.text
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
          const moduleNode = featureNode.parentId ? nodeById.get(featureNode.parentId) : null
          const featureStatements = statements.filter(
            (statement) =>
              !/^\d+(?:\.\d+)*\s/.test(statement) &&
              !/^supported actions:?$/i.test(statement) &&
              !/not confirmed yet|details require confirmation|no feature behavior/i.test(
                statement,
              ),
          )
          const actionScenarios = featureStatements.flatMap((statement) => {
            const scenario = buildActionScenario(statement, featureNode.title, moduleNode?.title)
            if (!scenario) return []
            const pair = `${featureId}:${mapping.sectionId}:${scenario.title}`
            if (seenPairs.has(pair)) return []
            seenPairs.add(pair)
            return [scenario]
          })
          const validationScenarios = featureStatements.flatMap((statement) =>
            buildValidationScenarios(statement, featureNode.title, moduleNode?.title),
          )

          for (const scenario of [...actionScenarios, ...validationScenarios]) {
            const code = `AC-${String(acCounter).padStart(2, '0')}`
            acCounter += 1
            coveredFeatureIds.add(featureId)
            criteria.push({
              id: code,
              featureId,
              moduleTitle: moduleNode?.kind === 'module' ? moduleNode.title : heading.text,
              sourceRequirementIds: [mapping.sectionId],
              title: scenario.title,
              givenText: scenario.givenText,
              whenText: scenario.whenText,
              thenText: scenario.thenText,
              additionalConditions: [],
              scenarioType: scenario.scenarioType,
              order: criteria.length,
            })
          }
        }
      }

      // Tolerant fallback: features whose PRD statements did not match the
      // narrow sentence/verb patterns still receive contextual criteria built
      // from their confirmed Feature Canvas data, so a normal project always
      // reaches the Acceptance Criteria workspace.
      const context = resolvePrdContext(request.project, canvasState)
      for (const feature of context.features) {
        if (coveredFeatureIds.has(feature.id)) continue
        const moduleNode = feature.parentId ? nodeById.get(feature.parentId) : null
        const moduleTitle = moduleNode?.kind === 'module' ? moduleNode.title : 'Ungrouped features'
        const scenario = buildFallbackScenario(
          feature,
          moduleTitle,
          context.subfeaturesByFeature.get(feature.id) ?? [],
        )
        const pair = `${feature.id}:fallback:${scenario.title}`
        if (seenPairs.has(pair)) continue
        seenPairs.add(pair)
        const requirement = deepestSectionByFeature.get(feature.id)
        const code = `AC-${String(acCounter).padStart(2, '0')}`
        acCounter += 1
        criteria.push({
          id: code,
          featureId: feature.id,
          moduleTitle,
          sourceRequirementIds: requirement ? [requirement.sectionId] : [],
          title: scenario.title,
          givenText: scenario.givenText,
          whenText: scenario.whenText,
          thenText: scenario.thenText,
          additionalConditions: [],
          scenarioType: scenario.scenarioType,
          order: criteria.length,
        })
      }

      if (criteria.length === 0) {
        throw new AcGenerationError(
          'failed',
          'No confirmed feature or requirement is available to turn into acceptance criteria. Confirm at least one feature on the Feature Canvas and try again.',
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

interface GeneratedScenario {
  title: string
  givenText: string
  whenText: string
  thenText: string
  scenarioType: 'happy-path' | 'validation'
}

const ACTION_VERBS = new Set([
  'add',
  'book',
  'cancel',
  'choose',
  'compare',
  'configure',
  'create',
  'delete',
  'edit',
  'enter',
  'export',
  'manage',
  'open',
  'record',
  'request',
  'reserve',
  'review',
  'save',
  'select',
  'set',
  'submit',
  'update',
  'upload',
  'verify',
  'view',
])

function sentenceStatements(value: string): string[] {
  return value
    .replace(/\r/g, '')
    .split(/\n+|(?<=[.!?])\s+/)
    .map((statement) => statement.replace(/^[-*]\s*/, '').trim())
    .filter((statement) => statement.length > 0)
}

function collectRequirementText(node: PrdJsonNode): string[] {
  if (node.type === 'heading' || node.type === 'codeBlock') return []
  if (node.type === 'text') return node.text?.trim() ? [node.text.trim()] : []
  if (node.type === 'paragraph') return [extractPlainText(node).trim()].filter(Boolean)
  if (node.type === 'table') return []
  return (node.content ?? []).flatMap(collectRequirementText)
}

function readSectionStatements(content: readonly PrdJsonNode[], sectionId: string): string[] {
  const start = content.findIndex(
    (node) => node.type === 'heading' && node.attrs?.blockId === sectionId,
  )
  if (start < 0) return []
  const startLevel = Number(content[start]?.attrs?.level ?? 2)
  const blocks: string[] = []
  for (let index = start + 1; index < content.length; index += 1) {
    const node = content[index]!
    if (node.type === 'heading' && Number(node.attrs?.level ?? 2) <= startLevel) break
    blocks.push(...collectRequirementText(node))
  }
  return blocks.flatMap(sentenceStatements)
}

function conjugateForUser(verb: string): string {
  const irregular: Record<string, string> = {
    choose: 'chooses',
    have: 'has',
    try: 'tries',
  }
  if (irregular[verb]) return irregular[verb]
  if (verb.endsWith('s') || verb.endsWith('sh') || verb.endsWith('ch') || verb.endsWith('x')) {
    return `${verb}es`
  }
  if (verb.endsWith('y') && !/[aeiou]y$/.test(verb)) return `${verb.slice(0, -1)}ies`
  return `${verb}s`
}

function titleCase(value: string): string {
  return value.replace(/\b[a-z]/g, (character) => character.toLocaleUpperCase())
}

function featureEntityName(featureTitle: string): string {
  const withoutAction = featureTitle
    .replace(
      /^(?:add|book|cancel|create|delete|edit|manage|record|reserve|save|submit|update|verify)\s+/i,
      '',
    )
    .replace(/^(?:a|an|the)\s+/i, '')
    .trim()
  if (/^(?:court|appointment|reservation)$/i.test(withoutAction)) return 'reservation'
  return withoutAction.toLocaleLowerCase() || 'requested record'
}

function buildActionScenario(
  statement: string,
  featureTitle: string,
  moduleTitle?: string,
): GeneratedScenario | null {
  const actionMatch = statement.match(
    /^(?:the\s+)?(?:users?|customers?|venue operators?|owners?|administrators?)\s+(?:(?:can|will|may|should)\s+)?([a-z]+)\s+(.+)$/i,
  )
  if (!actionMatch) return null
  const suppliedVerb = actionMatch[1]!.toLocaleLowerCase()
  const verb = ACTION_VERBS.has(suppliedVerb)
    ? suppliedVerb
    : ([...ACTION_VERBS].find((candidate) => conjugateForUser(candidate) === suppliedVerb) ??
      suppliedVerb)
  if (!ACTION_VERBS.has(verb)) return null

  const object = actionMatch[2]!.replace(/[.!?]+$/, '').trim()
  if (!object) return null

  const explicitOutcome = object.match(/\b(?:so that|so|in order to)\s+(.+)$/i)?.[1]
  const historyMatch = object.match(/\b(?:in|to) (?:their |the )?([a-z ]*history|[a-z ]*list)\b/i)
  const outcomeSubject = object.match(/\btransaction history\b/i)
    ? 'transaction'
    : featureEntityName(featureTitle)
  let thenText: string
  if (explicitOutcome) {
    thenText = `${explicitOutcome.replace(/[.!?]+$/, '')}.`
  } else if (historyMatch) {
    thenText = `The ${outcomeSubject} is saved and appears in the ${historyMatch[1]!.trim()}.`
  } else if (/^(?:add|create|record|save|submit|book|reserve)$/.test(verb)) {
    const destination = moduleTitle
      ? `the ${moduleTitle.toLocaleLowerCase()} list`
      : 'the relevant list'
    thenText = `The ${featureEntityName(featureTitle)} is saved with the submitted details and appears in ${destination}.`
  } else if (/^(?:review|view|compare)$/.test(verb)) {
    thenText = `The requested ${object.replace(/[.!?]+$/, '')} is displayed with its available details.`
  } else if (/^(?:select|choose|assign)$/.test(verb)) {
    thenText = `The selected ${object.replace(/[.!?]+$/, '')} is applied to the ${featureEntityName(featureTitle)}.`
  } else if (verb === 'enter' && /\bbefore saving\b/i.test(object)) {
    const saveTarget = object.match(/\bbefore saving (?:a|an|the )?(.+)$/i)?.[1]?.trim()
    const enteredFields = object
      .replace(/\bbefore saving\b.*$/i, '')
      .replace(/^(?:a|an|the)\s+/i, '')
      .trim()
    if (!saveTarget || !enteredFields) return null
    thenText = `The ${saveTarget.replace(/[.!?]+$/, '')} is saved with the entered ${enteredFields}.`
  } else {
    return null
  }

  const cleanObject = object
    .replace(/\b(?:so that|so|in order to)\s+.+$/i, '')
    .replace(/\b(?:for review in|for review|in order to)\b.*$/i, '')
    .replace(/[.!?]+$/, '')
    .trim()
  const whenVerb = conjugateForUser(verb)
  const givenLocation = moduleTitle?.trim() || featureTitle.toLocaleLowerCase()
  return {
    title: titleCase(`${verb} ${cleanObject}`),
    givenText: `The ${givenLocation.toLocaleLowerCase()} workflow is available to the user.`,
    whenText: `The user ${whenVerb} ${cleanObject}.`,
    thenText,
    scenarioType: 'happy-path',
  }
}

function buildValidationScenarios(
  statement: string,
  featureTitle: string,
  moduleTitle?: string,
): GeneratedScenario[] {
  const match = statement.match(/^([a-z][a-z ]*?)\s+must\s+be\s+greater than zero\.?$/i)
  if (!match) return []
  const field = match[1]!.trim().toLocaleLowerCase()
  if (!/amount|quantity|duration|price|limit|total/.test(field)) return []
  const fieldTitle = field.replace(/\s+/g, ' ')
  const noun = featureEntityName(featureTitle)
  return [
    {
      title: `Reject ${fieldTitle} at or below zero`,
      givenText: `The ${moduleTitle?.toLocaleLowerCase() || featureTitle.toLocaleLowerCase()} workflow is open.`,
      whenText: `The user submits a ${fieldTitle} of zero or less.`,
      thenText: `The ${noun} is not saved and the ${fieldTitle} is marked invalid.`,
      scenarioType: 'validation',
    },
  ]
}

/** Normalizes a confirmed canvas description into one readable sentence. */
function ensureSentence(value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ')
  if (!normalized) return ''
  const capitalized = normalized.charAt(0).toLocaleUpperCase() + normalized.slice(1)
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`
}

/**
 * Contextual fallback criterion for a confirmed feature whose PRD statements did
 * not match the narrow sentence/verb patterns. It reuses the confirmed canvas
 * description (or the subfeature capability titles) so the criterion still
 * describes the actual project instead of a generic template.
 */
function buildFallbackScenario(
  feature: FeatureHierarchyNode,
  moduleTitle: string,
  children: readonly FeatureHierarchyNode[],
): GeneratedScenario {
  const title = titleCase(feature.title)
  const description = feature.description.trim()
  const capabilityTitles = children
    .map((child) => child.title.trim())
    .filter((capability) => capability.length > 0)
  const moduleLabel = moduleTitle.toLocaleLowerCase()
  const thenText =
    ensureSentence(description) ||
    (capabilityTitles.length > 0
      ? `The confirmed steps are available: ${capabilityTitles.join(', ').toLocaleLowerCase()}.`
      : `${title} is available and responds to the confirmed input for the ${moduleLabel} group.`)
  return {
    title,
    givenText: `The ${moduleLabel} workflow is available to the user.`,
    whenText: `The user opens ${title}.`,
    thenText,
    scenarioType: 'happy-path',
  }
}

export const mockAcceptanceCriteriaGenerationService: AcceptanceCriteriaGenerationService =
  createMockAcceptanceCriteriaGenerationService()
