import type {
  FeatureHierarchyNode,
  ProjectFeatureCanvasState,
  ScopeExclusion,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import type { ProjectRecord } from '@/schemas/project'
import {
  getSavedWireframeScreens,
  type SavedWireframeScreen,
} from '@/features/wireframe/domain/wireframe-source'
import {
  resolveConfirmedCapabilities,
  resolveConfirmedTechnologySelections,
  type ConfirmedCapabilities,
  type ConfirmedPersistence,
  type ConfirmedTechnology,
  type PersistenceKind,
} from '@/features/tech-stack/domain/stack-capabilities'

/**
 * Resolved project context for PRD generation.
 *
 * This is a derived, in-memory projection of the confirmed planning artifacts
 * (idea, Discovery answers, Tech Stack selections, Feature Canvas). It is never
 * persisted and never replaces the canonical project record: every consumer can
 * rebuild it from `ProjectRecord` + the addressed canvas state.
 */

export type ResolvedSelection = ConfirmedTechnology

export type ResolvedPersistenceKind = PersistenceKind

export type ResolvedPersistence = ConfirmedPersistence

export interface ConfirmedDiscoveryFact {
  id: string
  questionId: string
  sectionTitle: string
  prompt: string
  value: string
  isExclusion: boolean
  isRule: boolean
  isConstraint: boolean
  isIntegration: boolean
  isAudience: boolean
  isOutcome: boolean
}

export type ResolvedCapabilities = ConfirmedCapabilities

export interface ResolvedPrdContext {
  projectName: string
  projectSummary: string
  ideaText: string
  ideaSource: 'confirmed-discovery' | 'draft-discovery' | 'project-description' | 'project-name'
  discoveryCategory: string | null
  discoveryAnalysis: string | null
  facts: ConfirmedDiscoveryFact[]
  selections: ResolvedSelection[]
  unconfirmedCategoryNames: string[]
  capabilities: ResolvedCapabilities
  modules: FeatureHierarchyNode[]
  features: FeatureHierarchyNode[]
  excludedFeatures: FeatureHierarchyNode[]
  scopeExclusions: ScopeExclusion[]
  subfeaturesByFeature: Map<string, FeatureHierarchyNode[]>
  /** Saved Wireframe screen/section structure when the project has one. */
  wireframeScreens: SavedWireframeScreen[]
  exclusions: string[]
  unresolved: string[]
}

const NEGATED_DECISION_HINTS =
  /^(?:no|none|not|never|without|skip|skipped|drop|dropped|exclude|excluded|excluding|defer|deferred)\b/i
const POSITIVE_EXCLUSION_HINTS =
  /\b(not in scope|out of scope|outside the scope|not included|exclude\w*|defer\w*|deferred\w*|removed from the first release)\b/i
const RULE_HINTS =
  /\b(must|shall|should|only|cannot|can't|never|reject|prevent|unique|duplicate|validate|validation|greater than|at least|at most|maximum|minimum|limited to)\b/i
const CONSTRAINT_HINTS =
  /\b(privacy|secure|security|performance|responsive|accessib\w*|offline|reliab\w*|scalab\w*|availability target|deadline|must support|load time|screen size|viewport)\b/i
const INTEGRATION_HINTS =
  /\b(payment|payments|stripe|midtrans|paypal|email|sms|whatsapp|maps?|calendar|oauth|api|webhook|cdn|storage bucket|third[- ]party|integration)\b/i

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function normalizeForMatch(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9\s]/g, ' ')
}

/**
 * Generic words that must not be enough on their own to attach a confirmed fact
 * to a feature or to treat a feature as excluded.
 */
const GENERIC_MATCH_TOKENS = new Set([
  'account',
  'accounts',
  'app',
  'application',
  'available',
  'book',
  'booking',
  'bookings',
  'category',
  'categories',
  'create',
  'customer',
  'customers',
  'data',
  'details',
  'feature',
  'features',
  'information',
  'item',
  'items',
  'list',
  'manage',
  'management',
  'new',
  'page',
  'pages',
  'product',
  'profile',
  'project',
  'record',
  'records',
  'review',
  'screen',
  'screens',
  'service',
  'settings',
  'support',
  'supported',
  'system',
  'update',
  'user',
  'users',
  'view',
])

export function significantTokens(value: string): string[] {
  return Array.from(
    new Set(
      normalizeForMatch(value)
        .split(' ')
        .map((token) => token.trim())
        .filter((token) => token.length >= 4 && !GENERIC_MATCH_TOKENS.has(token)),
    ),
  )
}

function classifyDiscoveryFact(
  item: NonNullable<ProjectRecord['confirmedDiscovery']>['items'][number],
  index: number,
): ConfirmedDiscoveryFact {
  const value = normalizeText(item.displayValue)
  const prompt = normalizeText(item.prompt)
  const haystack = `${prompt} ${value}`
  const questionId = item.questionId || item.code
  const denies = POSITIVE_EXCLUSION_HINTS.test(haystack) || NEGATED_DECISION_HINTS.test(value)
  return {
    id: `${questionId || 'fact'}_${index}`,
    questionId,
    sectionTitle: normalizeText(item.sectionTitle),
    prompt,
    value,
    isExclusion:
      denies &&
      !/who|audience|target user|for whom/i.test(`${prompt} ${questionId}`) &&
      !/outcome|goal|objective|should the app deliver/i.test(`${prompt} ${questionId}`),
    isRule: RULE_HINTS.test(haystack),
    isConstraint: CONSTRAINT_HINTS.test(haystack),
    isIntegration:
      INTEGRATION_HINTS.test(haystack) && !denies && !/\bmanually\b|\bmanual\b/i.test(value),
    isAudience: /who|audience|target user|for whom/i.test(`${prompt} ${questionId}`),
    isOutcome: /outcome|goal|objective|should the app deliver/i.test(`${prompt} ${questionId}`),
  }
}

function resolveIdea(project: ProjectRecord): {
  ideaText: string
  source: ResolvedPrdContext['ideaSource']
} {
  const confirmed = project.confirmedDiscovery?.ideaText?.trim()
  if (confirmed) {
    return { ideaText: normalizeText(confirmed), source: 'confirmed-discovery' }
  }
  const draft = project.discoveryDraft?.ideaText?.trim()
  if (draft) {
    return { ideaText: normalizeText(draft), source: 'draft-discovery' }
  }
  const description = project.description.trim()
  if (description) {
    return { ideaText: normalizeText(description), source: 'project-description' }
  }
  return { ideaText: project.name, source: 'project-name' }
}

/**
 * Resolves the confirmed implementation capabilities of the project from the
 * structured planning data only: Tech Stack selections, confirmed Discovery
 * answers and the Feature Canvas. Framework capability never implies a server,
 * database or authentication requirement on its own.
 */
export function resolvePrdContext(
  project: ProjectRecord,
  canvasState: ProjectFeatureCanvasState,
): ResolvedPrdContext {
  const nodes = canvasState.nodes
  const projectNode = nodes.find((node) => node.kind === 'project')
  const projectName = projectNode?.title.trim() || project.name
  const projectSummary =
    projectNode?.description.trim() ||
    project.description.trim() ||
    `${projectName} product specification derived from the confirmed feature hierarchy.`

  const { ideaText, source: ideaSource } = resolveIdea(project)

  const facts = (project.confirmedDiscovery?.items ?? []).map(classifyDiscoveryFact)

  // Explicit confirmed exclusions take precedence over audience/outcome
  // answers that describe the excluded subject (for example an audience
  // inferred from a prompt that also excludes that subject). Conflicting
  // facts are dropped here and surfaced as open questions instead of being
  // restated as confirmed scope.
  const exclusionFacts = facts.filter((fact) => fact.isExclusion)
  const conflicts: string[] = []
  const resolvedFacts = facts.filter((fact) => {
    if (!fact.isAudience && !fact.isOutcome) {
      return true
    }
    const factTokens = new Set(significantTokens(fact.value))
    const conflicting = exclusionFacts.find(
      (exclusion) =>
        significantTokens(exclusion.value).filter((token) => factTokens.has(token)).length >= 2 ||
        factTokens.has(normalizeForMatch(exclusion.value).trim()) ||
        normalizeForMatch(exclusion.value).includes(normalizeForMatch(fact.value).trim()),
    )
    if (!conflicting) {
      return true
    }
    const kind = fact.isAudience ? 'audience' : 'outcome'
    conflicts.push(
      `${kind === 'audience' ? 'Audience' : 'Outcome'} conflict: the confirmed ${kind} (${fact.value}) overlaps the confirmed exclusion (${conflicting.value}); confirm the intended ${kind} for the first release.`,
    )
    return false
  })

  const capabilitiesResolved = resolveConfirmedCapabilities(project, nodes)
  const selections = resolveConfirmedTechnologySelections(project)
  const unconfirmedCategoryNames = capabilitiesResolved.unconfirmedCategoryNames

  const moduleOrderById = new Map(
    nodes.filter((node) => node.kind === 'module').map((node) => [node.id, node.order]),
  )
  const allFeatures = nodes
    .filter((node) => node.kind === 'feature')
    .sort(
      (a, b) =>
        (moduleOrderById.get(a.parentId ?? '') ?? Number.MAX_SAFE_INTEGER) -
          (moduleOrderById.get(b.parentId ?? '') ?? Number.MAX_SAFE_INTEGER) ||
        a.order - b.order ||
        a.id.localeCompare(b.id),
    )
  const subfeaturesByFeature = new Map<string, FeatureHierarchyNode[]>()
  for (const node of nodes) {
    if (node.kind !== 'subfeature' || !node.parentId) {
      continue
    }
    const bucket = subfeaturesByFeature.get(node.parentId) ?? []
    bucket.push(node)
    bucket.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    subfeaturesByFeature.set(node.parentId, bucket)
  }

  const { features, excludedFeatures, exclusions } = applyConfirmedExclusions(
    allFeatures,
    subfeaturesByFeature,
    resolvedFacts,
  )

  const moduleIds = new Set(features.map((feature) => feature.parentId).filter(Boolean))
  const modules = nodes
    .filter((node) => node.kind === 'module' && moduleIds.has(node.id))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))

  const unresolved: string[] = []
  unresolved.push(...conflicts)
  if (unconfirmedCategoryNames.length > 0) {
    unresolved.push(`Technology selection pending: ${unconfirmedCategoryNames.join(', ')}.`)
  }
  if (capabilitiesResolved.platform === 'unconfirmed') {
    unresolved.push('The target platform has not been confirmed in the selected stack.')
  }
  const hasStatefulFeatures = allFeatures.some((feature) =>
    /^(?:add|assign|book|configure|capture|create|customize|define|edit|enter|import|load|log|maintain|manage|order|persist|post|purchase|record|register|reserve|restore|save|schedule|set|store|submit|sync|update|upload)\b/i.test(
      feature.title.trim(),
    ),
  )
  if (
    capabilitiesResolved.persistence.length === 0 &&
    selections.length > 0 &&
    hasStatefulFeatures
  ) {
    unresolved.push(
      'No persistence capability is confirmed by the selected stack; confirm whether data is stored on a server, on the device, or not at all.',
    )
  }
  if (selections.length === 0) {
    unresolved.push('The technology stack has not been selected yet.')
  }
  if (
    capabilitiesResolved.persistence.some((item) => item.scope === 'server') &&
    !capabilitiesResolved.serverApplication &&
    !capabilitiesResolved.managedBackend
  ) {
    unresolved.push(
      'A server database is selected without a confirmed application server, so the access and authorization boundary must be resolved before implementation.',
    )
  }
  if (!capabilitiesResolved.deployment) {
    unresolved.push('Deployment is not confirmed and remains an open decision.')
  }

  return {
    projectName,
    projectSummary,
    ideaText,
    ideaSource,
    discoveryCategory: project.confirmedDiscovery?.categoryKey ?? null,
    discoveryAnalysis: project.confirmedDiscovery?.analysisSummary?.trim() || null,
    facts: resolvedFacts,
    selections,
    unconfirmedCategoryNames,
    capabilities: capabilitiesResolved,
    modules,
    features,
    excludedFeatures,
    scopeExclusions: canvasState.scopeExclusions ?? [],
    subfeaturesByFeature,
    wireframeScreens: getSavedWireframeScreens(project),
    exclusions,
    unresolved,
  }
}

/**
 * Confirmed exclusions are honoured: a feature is dropped only when a Discovery
 * decision explicitly excludes its subject, and each dropped feature is
 * reported so the document can state the exclusion instead of silently ignoring
 * the confirmed decision.
 */
function applyConfirmedExclusions(
  features: readonly FeatureHierarchyNode[],
  subfeaturesByFeature: ReadonlyMap<string, readonly FeatureHierarchyNode[]>,
  facts: readonly ConfirmedDiscoveryFact[],
): {
  features: FeatureHierarchyNode[]
  excludedFeatures: FeatureHierarchyNode[]
  exclusions: string[]
} {
  const exclusionFacts = facts.filter((fact) => fact.isExclusion)
  if (exclusionFacts.length === 0) {
    return { features: [...features], excludedFeatures: [], exclusions: [] }
  }

  const excludedFeatures: FeatureHierarchyNode[] = []
  const exclusions: string[] = exclusionFacts.map((fact) =>
    normalizeText(fact.value).replace(/[.!?]+$/, ''),
  )
  const kept: FeatureHierarchyNode[] = []

  for (const feature of features) {
    const childTitles = (subfeaturesByFeature.get(feature.id) ?? []).map((child) => child.title)
    const featureTokens = significantTokens(`${feature.title} ${childTitles.join(' ')}`)
    const matchedFact = exclusionFacts.find((fact) => {
      const factText = `${fact.prompt} ${fact.value}`.toLocaleLowerCase()
      if (factText.includes(feature.title.toLocaleLowerCase())) {
        return true
      }
      const factTokens = significantTokens(factText)
      const overlap = factTokens.filter((token) => featureTokens.includes(token))
      // One generic subject word is not enough evidence to drop a feature.
      return overlap.length >= 2
    })

    if (matchedFact) {
      excludedFeatures.push(feature)
    } else {
      kept.push(feature)
    }
  }

  return { features: kept, excludedFeatures, exclusions }
}

/**
 * Attaches confirmed Discovery statements to a feature when their significant
 * terms overlap. Used to keep feature behaviour contextual instead of falling
 * back to one shared sentence.
 */
export function factsForFeature(
  feature: FeatureHierarchyNode,
  context: ResolvedPrdContext,
  action:
    | 'capture'
    | 'configure'
    | 'review'
    | 'produce'
    | 'coordinate'
    | 'interact'
    | 'persistence'
    | 'unspecified',
): ConfirmedDiscoveryFact[] {
  const children = context.subfeaturesByFeature.get(feature.id) ?? []
  const featureTokens = significantTokens(
    `${feature.title} ${children.map((child) => child.title).join(' ')}`,
  )
  if (featureTokens.length === 0) {
    return []
  }
  const actionAcceptsRules = action === 'capture' || action === 'configure'
  return context.facts.filter((fact) => {
    if (fact.isAudience || fact.isOutcome || fact.isExclusion || fact.isIntegration) {
      return false
    }
    if (fact.isRule && !actionAcceptsRules) {
      return false
    }
    const factTokens = significantTokens(`${fact.prompt} ${fact.value}`)
    const overlap = factTokens.filter((token) => featureTokens.includes(token))
    // A rule that shares one subject term with a capturing feature owns that rule;
    // any other statement needs broader evidence before it is attached.
    if (actionAcceptsRules && fact.isRule) {
      return overlap.length >= 1
    }
    return overlap.length >= 2
  })
}

export function selectCategory(
  context: ResolvedPrdContext,
  categoryId: string,
): ResolvedSelection | null {
  return context.selections.find((selection) => selection.categoryId === categoryId) ?? null
}

export function persistenceOfKind(
  context: ResolvedPrdContext,
  kind: ResolvedPersistenceKind,
): ResolvedPersistence | null {
  return context.capabilities.persistence.find((item) => item.kind === kind) ?? null
}
