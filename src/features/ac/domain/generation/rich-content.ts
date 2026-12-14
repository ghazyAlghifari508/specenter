import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  factsForFeature,
  type ConfirmedDiscoveryFact,
  type ResolvedPrdContext,
} from '@/features/prd/domain/generation/project-context'
import { resolveFeatureAction } from '@/features/prd/domain/generation/feature-spec'
import type { AcBlock, AcGeneratedDocument, AcListItem } from '@/schemas/ac'

/**
 * Deterministic, context-derived rich content for the adaptive Acceptance
 * Criteria document.
 *
 * Everything here is derived from the confirmed project context (Discovery,
 * Tech Stack, Feature Canvas, PRD). It is a mock specification builder, not a
 * language model: it only prefers a rich format when the confirmed text carries
 * the structure that format needs, and it never fails the generation.
 */

const RULE_HINTS =
  /\b(must|shall|should|only|cannot|can't|never|reject|prevent|required|requires|greater than|at least|at most|unique)\b/i

const ENUMERATION_PATTERN =
  /\b(?:must|should|shall|needs? to|has to|can)\s+(?:include|contain|accept|support|capture|record)\s+(.+)$/i

const FIELD_CONSTRAINT_PATTERN =
  /^(.+?)\s+(greater than|at least|at most|no more than|less than|more than|up to)\s+(.+)$/i

const STATE_TRANSITIONS: Record<string, ReadonlyArray<readonly [string, string]>> = {
  pending: [
    ['confirm', 'confirmed'],
    ['approve', 'approved'],
    ['reject', 'rejected'],
    ['cancel', 'cancelled'],
  ],
  confirmed: [
    ['complete', 'completed'],
    ['cancel', 'cancelled'],
  ],
  paid: [['complete', 'completed']],
  approved: [['complete', 'completed']],
  active: [['deactivate', 'inactive']],
  draft: [['publish', 'published']],
}

const FINANCIAL_LIMIT_HINT = /\blimits?\b/i
const FINANCIAL_AMOUNT_HINT = /\b(spending|expense|expenses|income|total)\b/i

export function isRuleStatement(statement: string): boolean {
  return RULE_HINTS.test(statement)
}

function sentence(value: string): string {
  const normalized = value.trim().replace(/\s+/g, ' ')
  if (!normalized) return ''
  const capitalized = normalized.charAt(0).toLocaleUpperCase() + normalized.slice(1)
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`
}

function titleCaseFirst(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return trimmed
  return trimmed.charAt(0).toLocaleUpperCase() + trimmed.slice(1)
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))]
}

function featureText(feature: FeatureHierarchyNode, context: ResolvedPrdContext): string {
  const children = context.subfeaturesByFeature.get(feature.id) ?? []
  return [
    feature.title,
    feature.description,
    ...children.map((child) => `${child.title} ${child.description}`),
  ]
    .join('. ')
    .trim()
}

function splitEnumeration(tail: string): string[] {
  const cleaned = tail.replace(/[.!;]+$/, '').trim()
  if (!cleaned) return []
  const parts = cleaned
    .split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)
    .map((part) => part.trim())
    .filter(Boolean)
  return parts.length >= 2 && parts.length <= 8 ? parts : []
}

interface FieldEntry {
  field: string
  requirement: string
}

function parseFieldEntry(entry: string): FieldEntry | null {
  const trimmed = entry
    .replace(/^(?:a|an|the|its|their)\s+/i, '')
    .replace(/[.!;]+$/, '')
    .trim()
  if (!trimmed) return null
  const constraint = trimmed.match(FIELD_CONSTRAINT_PATTERN)
  if (constraint) {
    return {
      field: titleCaseFirst(constraint[1]!),
      requirement: titleCaseFirst(`${constraint[2]} ${constraint[3]}`),
    }
  }
  if (trimmed.length > 60) return null
  return { field: titleCaseFirst(trimmed), requirement: 'Required' }
}

function buildFieldTable(
  feature: FeatureHierarchyNode,
  statements: readonly string[],
  context: ResolvedPrdContext,
): AcBlock | null {
  for (const statement of statements) {
    const match = statement.match(ENUMERATION_PATTERN)
    if (!match) continue
    const entries = splitEnumeration(match[1]!)
    const rows = entries
      .map(parseFieldEntry)
      .filter((entry): entry is FieldEntry => entry !== null)
      .map((entry) => [entry.field, entry.requirement])
    if (rows.length >= 2) {
      return {
        kind: 'table',
        caption: `${feature.title} input fields and validation`,
        headers: ['Input', 'Requirement'],
        rows,
      }
    }
  }

  const describedChildren = (context.subfeaturesByFeature.get(feature.id) ?? []).filter((child) =>
    child.description.trim(),
  )
  if (describedChildren.length >= 2) {
    return {
      kind: 'table',
      caption: `${feature.title} confirmed steps`,
      headers: ['Step', 'Confirmed detail'],
      rows: describedChildren.map((child) => [child.title, sentence(child.description)]),
    }
  }

  return null
}

function buildStateTransitionTable(
  feature: FeatureHierarchyNode,
  context: ResolvedPrdContext,
): AcBlock | null {
  const text = featureText(feature, context).toLocaleLowerCase()
  const rows: string[][] = []
  for (const [state, transitions] of Object.entries(STATE_TRANSITIONS)) {
    if (!new RegExp(`\\b${state}\\b`, 'i').test(text)) continue
    for (const [action, nextState] of transitions) {
      if (!new RegExp(`\\b${action}`, 'i').test(text)) continue
      rows.push([titleCaseFirst(state), titleCaseFirst(action), titleCaseFirst(nextState)])
    }
  }
  if (rows.length === 0) return null
  return {
    kind: 'table',
    caption: `${feature.title} state transitions`,
    headers: ['Current state', 'Action', 'Next state'],
    rows,
  }
}

/** True when the confirmed canvas describes a limit together with spending/income totals. */
export function hasFinancialConcepts(context: ResolvedPrdContext): boolean {
  const text = context.features.map((feature) => featureText(feature, context)).join(' ')
  return FINANCIAL_LIMIT_HINT.test(text) && FINANCIAL_AMOUNT_HINT.test(text)
}

function buildFinancialExample(feature: FeatureHierarchyNode): AcBlock[] | null {
  if (!FINANCIAL_LIMIT_HINT.test(`${feature.title} ${feature.description}`)) return null
  return [
    {
      kind: 'paragraph',
      text: 'Proposed calculation behaviour. The illustrative values below are examples, not confirmed user data or configured thresholds.',
    },
    {
      kind: 'table',
      caption: 'Calculation rules',
      headers: ['Metric', 'Formula'],
      rows: [
        ['Total spending', 'Sum of eligible expenses within the budget period'],
        ['Remaining budget', 'Budget limit − total spending'],
        ['Budget utilization', 'Total spending ÷ budget limit × 100%'],
      ],
    },
    {
      kind: 'paragraph',
      text: 'Budget utilization must only use a valid positive budget limit.',
    },
    {
      kind: 'table',
      caption: 'Worked example',
      headers: ['Item', 'Value'],
      rows: [
        ['Monthly budget', '1,000,000'],
        ['Total spending', '650,000'],
        ['Remaining budget', '350,000'],
        ['Utilization', '65%'],
      ],
    },
    {
      kind: 'table',
      caption: 'Expected behaviour',
      headers: ['Condition', 'Expected result'],
      rows: [
        ['Spending below the limit', 'Display the remaining budget'],
        ['Spending equals the limit', 'Display a fully utilized budget'],
        ['Spending exceeds the limit', 'Display the exceeded amount'],
      ],
    },
  ]
}

function factRules(
  feature: FeatureHierarchyNode,
  context: ResolvedPrdContext,
): ConfirmedDiscoveryFact[] {
  const action = resolveFeatureAction(feature.title)
  return factsForFeature(feature, context, action).filter(
    (fact) => fact.isRule && !fact.isAudience && !fact.isOutcome && !fact.isExclusion,
  )
}

/**
 * Rule statements for one feature: confirmed PRD sentences plus confirmed
 * Discovery rules, excluding sentences already turned into a scenario.
 */
export function collectRuleStatements(args: {
  feature: FeatureHierarchyNode
  context: ResolvedPrdContext
  statements: readonly string[]
  consumedStatements: readonly string[]
}): string[] {
  const consumed = new Set(args.consumedStatements.map((statement) => statement.trim()))
  const fromStatements = args.statements
    .map((statement) => statement.trim())
    .filter((statement) => statement && isRuleStatement(statement) && !consumed.has(statement))
    .map((statement) => sentence(statement))
  const fromFacts = factRules(args.feature, args.context).map((fact) => sentence(fact.value))
  return unique([...fromStatements, ...fromFacts])
}

/** Rich blocks attached to a feature's first criterion. */
export function buildFeatureDetails(args: {
  feature: FeatureHierarchyNode
  context: ResolvedPrdContext
  statements: readonly string[]
  ruleStatements: readonly string[]
  includeFinancialExample: boolean
}): AcBlock[] {
  const blocks: AcBlock[] = []
  const fieldTable = buildFieldTable(
    args.feature,
    [...args.statements, ...args.ruleStatements],
    args.context,
  )
  if (fieldTable) blocks.push(fieldTable)
  const transitions = buildStateTransitionTable(args.feature, args.context)
  if (transitions) blocks.push(transitions)
  if (args.includeFinancialExample) {
    blocks.push(...(buildFinancialExample(args.feature) ?? []))
  }
  return blocks
}

function buildScopeBlocks(context: ResolvedPrdContext): AcBlock[] {
  const blocks: AcBlock[] = []
  const groups =
    context.modules.length > 0
      ? context.modules.map((module) => module.title)
      : context.features.map((feature) => feature.title)
  const listed = groups.slice(0, 6).join(', ')
  const remainder = groups.length > 6 ? ` and ${groups.length - 6} more group(s)` : ''
  blocks.push({
    kind: 'paragraph',
    text: sentence(
      groups.length > 0
        ? `This specification covers the initial release of ${context.projectName}, including ${listed}${remainder}`
        : `This specification covers the confirmed first release of ${context.projectName}`,
    ),
  })

  const excludedFeatureSentences = context.excludedFeatures.map(
    (feature) => `${feature.title} is not part of the first release`,
  )
  const scopeExclusionTitles = context.scopeExclusions.map((exclusion) => exclusion.title)
  const exclusions = unique([
    ...scopeExclusionTitles,
    ...(context.exclusions.length > 0 ? context.exclusions : excludedFeatureSentences),
  ])
  if (exclusions.length > 0) {
    blocks.push({
      kind: 'paragraph',
      text: 'The following are outside the initial release:',
    })
    blocks.push({
      kind: 'list',
      ordered: false,
      items: exclusions.map((item) => ({ text: sentence(item), children: [] })),
    })
  }
  return blocks
}

function buildConfirmedDecisions(context: ResolvedPrdContext): AcBlock | null {
  const rows: string[][] = []
  const persistence = context.capabilities.persistence
  if (persistence.length > 0) {
    rows.push([
      'Persistence',
      persistence
        .map(
          (item) =>
            `${item.technology?.technologyName ?? item.kind} (${item.scope === 'device' ? 'device' : 'server'})`,
        )
        .join(', '),
    ])
  }
  for (const integration of context.capabilities.integrations) {
    rows.push([
      'Integration',
      `${integration.technologyName}${integration.description ? `: ${sentence(integration.description)}` : ''}`,
    ])
  }
  rows.push([
    'Account boundary',
    context.capabilities.authentication
      ? 'Confirmed signed-in account boundary; product data is scoped to the account.'
      : 'No account boundary in the first release.',
  ])
  if (rows.length < 2) return null
  return {
    kind: 'table',
    caption: 'Confirmed project decisions',
    headers: ['Decision', 'Confirmed outcome'],
    rows,
  }
}

function buildCalculationReference(context: ResolvedPrdContext): AcBlock | null {
  if (!hasFinancialConcepts(context)) return null
  return {
    kind: 'table',
    caption: 'Calculation reference',
    headers: ['Quantity', 'Calculation', 'Applicable scope'],
    rows: [
      ['Spending total', 'Sum of eligible expenses', 'Selected period'],
      ['Budget limit', 'Confirmed spending limit', 'Budget period'],
      ['Remaining budget', 'Budget limit - spending total', 'Budget period'],
      ['Budget utilization', 'Spending total / Budget limit x 100%', 'Budget period'],
    ],
  }
}

function buildGlossary(context: ResolvedPrdContext): AcBlock | null {
  if (!hasFinancialConcepts(context)) return null
  return {
    kind: 'table',
    caption: 'Glossary and conventions',
    headers: ['Term', 'Meaning'],
    rows: [
      ['Budget period', 'The configured period used for spending calculations.'],
      ['Eligible expense', 'An expense included in the relevant spending total.'],
      ['Remaining budget', 'The unused amount of the configured spending limit.'],
      ['Budget utilization', 'The share of the budget limit used by spending, as a percentage.'],
    ],
  }
}

function buildNonFunctional(context: ResolvedPrdContext): AcBlock[] {
  const items: AcListItem[] = []
  const capabilities = context.capabilities
  // Only capability-derived requirements with verifiable behaviour are listed.
  // The absence of a capability is scope, not a non-functional requirement,
  // and generic platform statements are filler; with no such items the
  // section is omitted entirely by the caller.
  if (capabilities.persistence.some((item) => item.kind === 'browser-local-storage')) {
    items.push({
      text: 'Confirmed persisted state must survive a page refresh and be readable after the application reloads.',
      children: [],
    })
  }
  if (capabilities.authentication) {
    items.push({
      text: 'Product data must be scoped to the confirmed signed-in account before it is read or written.',
      children: [],
    })
  }
  for (const fact of context.facts) {
    if (!fact.isConstraint || fact.isIntegration) continue
    items.push({ text: sentence(fact.value), children: [] })
  }
  const seen = new Set<string>()
  const uniqueItems = items.filter((item) => {
    if (seen.has(item.text)) return false
    seen.add(item.text)
    return true
  })
  return uniqueItems.length > 0 ? [{ kind: 'list', ordered: false, items: uniqueItems }] : []
}

function buildDefinitionOfDone(context: ResolvedPrdContext): AcBlock[] {
  if (context.features.length < 4) return []
  return [
    {
      kind: 'list',
      ordered: false,
      items: [
        {
          text: `Acceptance criteria for the ${context.features.length} confirmed feature${context.features.length === 1 ? '' : 's'} are implemented and verified.`,
          children: [],
        },
        {
          text: 'Supported user workflows behave as specified, including the confirmed validation and error states.',
          children: [],
        },
        {
          text: 'Implementation stays within the confirmed project scope and supported platforms.',
          children: [],
        },
      ],
    },
  ]
}

/** Builds the conditional sections of an adaptive AC document. */
export function buildAcDocument(context: ResolvedPrdContext): AcGeneratedDocument {
  return {
    scope: buildScopeBlocks(context),
    glossary: buildGlossary(context),
    calculationReference: buildCalculationReference(context),
    confirmedDecisions: buildConfirmedDecisions(context),
    nonFunctional: buildNonFunctional(context),
    definitionOfDone: buildDefinitionOfDone(context),
  }
}
