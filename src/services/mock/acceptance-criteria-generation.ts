import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  buildAcDocument,
  buildFeatureDetails,
  collectRuleStatements,
  hasFinancialConcepts,
} from '@/features/ac/domain/generation/rich-content'
import { extractPlainText, extractTocHeadings } from '@/features/prd/domain/document-identity'
import {
  resolvePrdContext,
  significantTokens,
} from '@/features/prd/domain/generation/project-context'
import type {
  AcceptanceCriteriaGenerationResult,
  AcceptanceCriterionSeed,
  PrdJsonNode,
} from '@/schemas/prd'
import {
  AcGenerationError,
  type AcGenerationServiceResult,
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

/**
 * Meta-statements about missing confirmed detail (from the PRD generator's
 * pending/proposed fallbacks). These describe the generator's limitations, not
 * product behaviour, so they must never become acceptance criteria.
 */
const GENERATOR_COMMENTARY_PATTERN =
  /not confirmed yet|details require confirmation|no feature behavior|not described in the confirmed feature canvas|are not itemised|not itemised in the confirmed feature canvas|does not describe its behaviour yet|no confirmed .* decision describes/i

function filterFeatureStatements(statements: readonly string[]): string[] {
  const result: string[] = []
  let skipping = false
  for (const statement of statements) {
    const label = statement.replace(/\*+/g, '').trim().toLocaleLowerCase()
    if (/^(capabilities|proposed behaviour \(pending confirmation\)|pending detail)$/.test(label)) {
      skipping = true
      continue
    }
    if (label === 'confirmed rules and decisions') {
      skipping = false
      continue
    }
    if (/^(priority|group)\b/.test(label) || label.endsWith(':')) {
      continue
    }
    if (skipping || GENERATOR_COMMENTARY_PATTERN.test(statement)) continue
    result.push(statement)
  }
  return result
}

export function createMockAcceptanceCriteriaGenerationService(): AcceptanceCriteriaGenerationService {
  return {
    async generateAcceptanceCriteria(
      request: GenerateAcceptanceCriteriaRequest,
    ): Promise<AcGenerationServiceResult> {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new AcGenerationError(
          'offline',
          'Connection interrupted. Your Spec content and history remain preserved.',
        )
      }

      const delayMs = request.delayMs ?? 750
      if (request.simulateOutcome && request.simulateOutcome !== 'ready') {
        await waitWithAbort(delayMs, request.signal)
        if (request.signal?.aborted) {
          throw new AcGenerationError('cancelled', 'AC generation cancelled.')
        }
        if (request.simulateOutcome === 'offline' || request.simulateOutcome === 'failed') {
          throw new AcGenerationError(
            request.simulateOutcome,
            'Your Spec content and revision history are preserved.',
          )
        }
        const isFree = (request.planTier ?? 'free').toLowerCase() === 'free'
        throw new AcGenerationError(
          'insufficient-usage',
          isFree
            ? 'Not enough AI usage remaining on your Free plan to generate acceptance criteria.'
            : 'Usage limit reached for this billing window. Your Spec remains saved.',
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
        scopeExclusions: [],
        updatedAt: '',
      }
      const hierarchyNodes = canvasState.nodes
      const nodeById = new Map(hierarchyNodes.map((n) => [n.id, n]))

      const context = resolvePrdContext(request.project, canvasState)
      const contentNodes = request.document.content.content ?? []
      const statementsByFeature = new Map<string, string[]>()
      const mappedSectionByFeature = new Map<string, string>()
      for (const mapping of mappedSections) {
        const heading = headingBySection.get(mapping.sectionId)
        if (!heading || heading.level < 2) continue
        const statements = readSectionStatements(contentNodes, mapping.sectionId)
        const requirementText = statements.join('\n') || heading.text
        if (!requirementText.trim()) continue
        const featureStatements = filterFeatureStatements(
          statements.filter(
            (statement) =>
              !/^\d+(?:\.\d+)*\s/.test(statement) &&
              !/^supported actions:?$/i.test(statement) &&
              !GENERATOR_COMMENTARY_PATTERN.test(statement),
          ),
        )
        for (const featureId of mapping.sourceFeatureIds) {
          if (mapping.level < (deepestMappingByFeature.get(featureId) ?? mapping.level)) continue
          const featureNode = nodeById.get(featureId)
          if (!featureNode || featureNode.kind !== 'feature') continue
          statementsByFeature.set(featureId, [
            ...(statementsByFeature.get(featureId) ?? []),
            ...featureStatements,
          ])
          mappedSectionByFeature.set(featureId, mapping.sectionId)
        }
      }

      const featureTokensById = new Map(
        context.features.map((feature) => [
          feature.id,
          significantTokens(
            [
              feature.title,
              feature.description,
              ...(context.subfeaturesByFeature.get(feature.id) ?? []).map(
                (child) => `${child.title} ${child.description}`,
              ),
            ].join(' '),
          ),
        ]),
      )
      const ruleOwner = new Map<string, { featureId: string; score: number }>()
      for (const feature of context.features) {
        const tokens = featureTokensById.get(feature.id) ?? []
        const candidates = collectRuleStatements({
          feature,
          context,
          statements: statementsByFeature.get(feature.id) ?? [],
          consumedStatements: [],
        })
        for (const rule of candidates) {
          const key = rule.toLocaleLowerCase()
          const ruleTokens = new Set(significantTokens(rule))
          const score = tokens.filter((token) => ruleTokens.has(token)).length
          const current = ruleOwner.get(key)
          if (!current || score > current.score) {
            ruleOwner.set(key, { featureId: feature.id, score })
          }
        }
      }

      const criteria: AcceptanceCriterionSeed[] = []
      const seenPairs = new Set<string>()
      const withFinancialExample = hasFinancialConcepts(context)
      let acCounter = 1

      const pushCriterion = (
        featureId: string,
        moduleTitle: string,
        sourceRequirementIds: string[],
        partial: Omit<
          AcceptanceCriterionSeed,
          'id' | 'featureId' | 'moduleTitle' | 'sourceRequirementIds' | 'order'
        >,
      ) => {
        criteria.push({
          id: `AC-${String(acCounter).padStart(2, '0')}`,
          featureId,
          moduleTitle,
          sourceRequirementIds,
          order: criteria.length,
          ...partial,
        })
        acCounter += 1
      }

      for (const feature of context.features) {
        const moduleNode = feature.parentId ? nodeById.get(feature.parentId) : null
        const moduleTitle = moduleNode?.kind === 'module' ? moduleNode.title : 'Ungrouped features'
        const statements = statementsByFeature.get(feature.id) ?? []
        const mappedSectionId = mappedSectionByFeature.get(feature.id)
        const requirementIds = mappedSectionId
          ? [mappedSectionId]
          : deepestSectionByFeature.has(feature.id)
            ? [deepestSectionByFeature.get(feature.id)!.sectionId]
            : []
        const firstIndex = criteria.length
        const consumedStatements: string[] = []

        for (const statement of statements) {
          const action = buildActionScenario(statement, feature.title, moduleTitle)
          if (action) {
            const pair = `${feature.id}:${action.title}`
            if (!seenPairs.has(pair)) {
              seenPairs.add(pair)
              consumedStatements.push(statement)
              pushCriterion(feature.id, moduleTitle, requirementIds, {
                title: action.title,
                criterionKind: 'scenario',
                statement: null,
                details: [],
                givenText: action.givenText,
                whenText: action.whenText,
                thenText: action.thenText,
                additionalConditions: [],
                scenarioType: action.scenarioType,
              })
            }
          }
          for (const scenario of buildValidationScenarios(statement, feature.title, moduleTitle)) {
            const pair = `${feature.id}:${scenario.title}`
            if (seenPairs.has(pair)) continue
            seenPairs.add(pair)
            consumedStatements.push(statement)
            pushCriterion(feature.id, moduleTitle, requirementIds, {
              title: scenario.title,
              criterionKind: 'scenario',
              statement: null,
              details: [],
              givenText: scenario.givenText,
              whenText: scenario.whenText,
              thenText: scenario.thenText,
              additionalConditions: [],
              scenarioType: scenario.scenarioType,
            })
          }
        }

        const ruleStatements = collectRuleStatements({
          feature,
          context,
          statements,
          consumedStatements,
        })
        const ownsRule = (rule: string) =>
          (ruleOwner.get(rule.toLocaleLowerCase())?.featureId ?? feature.id) === feature.id
        let ruleCriterionIndex = -1
        for (const rule of ruleStatements) {
          if (!ownsRule(rule)) continue
          const pair = `${feature.id}:rule:${rule}`
          if (seenPairs.has(pair)) continue
          seenPairs.add(pair)
          if (ruleCriterionIndex === -1) ruleCriterionIndex = criteria.length
          pushCriterion(feature.id, moduleTitle, requirementIds, {
            title: titleCase(feature.title),
            criterionKind: 'rule',
            statement: rule,
            details: [],
            givenText: `The ${moduleTitle.toLocaleLowerCase()} workflow is available to the user.`,
            whenText: `The user works with ${feature.title.toLocaleLowerCase()}.`,
            thenText: rule,
            additionalConditions: [],
            scenarioType: null,
          })
        }

        if (criteria.length === firstIndex) {
          const scenario = buildFallbackScenario(
            feature,
            moduleTitle,
            context.subfeaturesByFeature.get(feature.id) ?? [],
          )
          pushCriterion(feature.id, moduleTitle, requirementIds, {
            title: scenario.title,
            criterionKind: 'scenario',
            statement: null,
            details: [],
            givenText: scenario.givenText,
            whenText: scenario.whenText,
            thenText: scenario.thenText,
            additionalConditions: [],
            scenarioType: scenario.scenarioType,
          })
        }

        const details = buildFeatureDetails({
          feature,
          context,
          statements,
          ruleStatements: ruleStatements.filter(ownsRule),
          includeFinancialExample: withFinancialExample,
        })
        if (details.length > 0) {
          const targetIndex = ruleCriterionIndex === -1 ? firstIndex : ruleCriterionIndex
          const target = criteria[targetIndex]
          if (target) {
            criteria[targetIndex] = { ...target, details }
          }
        }
      }

      if (criteria.length === 0) {
        throw new AcGenerationError(
          'failed',
          'No confirmed feature or requirement is available to turn into acceptance criteria. Confirm at least one feature on the Feature Canvas and try again.',
        )
      }

      const result: AcceptanceCriteriaGenerationResult = {
        operationId: request.operationId,
        projectId: request.project.id,
        projectName: request.project.name,
        sourcePrdRevision: request.document.documentRevision,
        sourceMeaningfulPrdRevision: request.document.meaningfulRevision,
        sourceFeatureRevision: request.document.sourceFeatureRevision,
        criteria,
        document: buildAcDocument(context),
        generatedAt: new Date().toISOString(),
      }
      if (delayMs > 0 && request.onProgress) {
        await waitWithAbort(delayMs * 0.5, request.signal)
        if (request.signal?.aborted) {
          throw new AcGenerationError('cancelled', 'AC generation cancelled.')
        }
        const partialCount = Math.max(1, Math.ceil(result.criteria.length * 0.5))
        request.onProgress({
          ...result,
          criteria: result.criteria.slice(0, partialCount),
          document: partialCount >= result.criteria.length ? result.document : null,
        })
        await waitWithAbort(delayMs * 0.5, request.signal)
      } else {
        await waitWithAbort(delayMs, request.signal)
      }
      if (request.signal?.aborted) {
        throw new AcGenerationError('cancelled', 'AC generation cancelled.')
      }
      return { mode: 'result', result }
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
