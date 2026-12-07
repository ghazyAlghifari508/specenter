import type { ResolvedPrdContext } from './project-context'
import {
  buildFeatureSpecifications,
  recordNounForAction,
  type FeatureSpecification,
} from './feature-spec'

/**
 * Proposed data model derived from the confirmed Feature Canvas.
 *
 * Entities come from record-creating and configuration features, fields come
 * from confirmed subfeatures, and relationships come from statements the canvas
 * actually contains ("each venue belongs to one operator", "contains its own
 * courts"). Sections for relational, document, IndexedDB and local database
 * storage all render this single model with storage-appropriate terminology, so
 * the proposed model never contradicts itself.
 */

export type ProposedFieldType =
  | 'string'
  | 'text'
  | 'decimal'
  | 'integer'
  | 'boolean'
  | 'date'
  | 'time'
  | 'timestamp'

export interface ProposedField {
  name: string
  type: ProposedFieldType
  note: string
  referenceTo: string | null
}

export interface ProposedEntity {
  /** Plural snake_case name, e.g. `transactions`. */
  name: string
  label: string
  purpose: string
  fields: ProposedField[]
  relationships: string[]
  featureIds: string[]
  source: 'feature' | 'owner'
}

export interface ProposedDataModel {
  entities: ProposedEntity[]
  notes: string[]
}

const NON_ENTITY_NOUNS = new Set([
  'analytics',
  'configuration',
  'dashboard',
  'data',
  'details',
  'filters',
  'help',
  'history',
  'home',
  'information',
  'insights',
  'notifications',
  'options',
  'overview',
  'page',
  'preferences',
  'reports',
  'screen',
  'search',
  'settings',
  'summary',
  'support',
])

const TITLE_STOPWORDS = new Set([
  'a',
  'all',
  'an',
  'and',
  'available',
  'by',
  'each',
  'every',
  'existing',
  'for',
  'from',
  'in',
  'into',
  'its',
  'monthly',
  'my',
  'new',
  'of',
  'on',
  'or',
  'our',
  'own',
  'personal',
  'the',
  'their',
  'this',
  'to',
  'weekly',
  'daily',
  'yearly',
  'with',
  'your',
])

const RELATION_VERBS =
  /^(?:select|choose|assign|link|attach|pick|reference)\s+(?:a|an|the)?\s*(.+)$/i
const OWNERSHIP_STATEMENT =
  /\b(belongs? to (?:one|a|an|the)|tenant|tenant[- ]scoped|only (?:access|see|view|manage)\b[^.]*\btheir|scoped to|their own|authorized (?:business|venue|organization))\b/i

function singularize(word: string): string {
  const lower = word.toLocaleLowerCase()
  if (/(?:ies)$/.test(lower)) {
    return `${lower.slice(0, -3)}y`
  }
  if (/(?:ses|xes|zes|ches|shes)$/.test(lower)) {
    return lower.slice(0, -2)
  }
  if (lower.endsWith('s') && !lower.endsWith('ss')) {
    return lower.slice(0, -1)
  }
  return lower
}

function pluralize(word: string): string {
  const lower = word.toLocaleLowerCase()
  if (/[^aeiou]y$/.test(lower)) {
    return `${lower.slice(0, -1)}ies`
  }
  if (/(?:s|x|z|ch|sh)$/.test(lower)) {
    return `${lower}es`
  }
  return `${lower}s`
}

function toSnakeCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLocaleLowerCase()
}

function nounCandidatesFrom(text: string): string[] {
  return text
    .split(/,|\band\b|\bwith\b|\//i)
    .map((phrase) => phrase.trim())
    .filter(Boolean)
    .flatMap((phrase) => {
      const words = phrase
        .split(/\s+/)
        .map((word) => word.replace(/[^a-zA-Z0-9-]/g, '').toLocaleLowerCase())
        .filter((word) => word.length > 1 && !TITLE_STOPWORDS.has(word))
      const head = words[words.length - 1]
      if (!head) {
        return []
      }
      const singular = singularize(head)
      return NON_ENTITY_NOUNS.has(singular) || NON_ENTITY_NOUNS.has(head) ? [] : [singular]
    })
}

function entityNounFor(spec: FeatureSpecification): string | null {
  if (spec.action !== 'capture' && spec.action !== 'configure') {
    return null
  }
  const recordNoun = recordNounForAction(spec.node.title)
  if (recordNoun) {
    return singularize(recordNoun)
  }
  const withoutVerb = spec.node.title.replace(
    /^(?:add|assign|book|capture|configure|create|customize|define|edit|enter|import|log|maintain|manage|order|post|purchase|record|register|reserve|save|schedule|set|store|submit|update|upload)\s+/i,
    '',
  )
  return nounCandidatesFrom(withoutVerb)[0] ?? null
}

function inferFieldType(field: string): ProposedFieldType {
  const name = field.toLocaleLowerCase()
  if (/(?:amount|price|cost|limit|total|fee|budget|balance)/.test(name)) {
    return 'decimal'
  }
  if (/(?:count|quantity|duration|number of|seats?|capacity|minutes|players)/.test(name)) {
    return 'integer'
  }
  if (/(?:date|day)/.test(name)) {
    return 'date'
  }
  if (/(?:time|hour)/.test(name)) {
    return 'time'
  }
  if (/(?:enabled|active|verified|visible|published|completed)/.test(name)) {
    return 'boolean'
  }
  if (/(?:notes?|description|address|text|comment)/.test(name)) {
    return 'text'
  }
  return 'string'
}

function fieldNameFrom(field: string): string {
  return toSnakeCase(
    field
      .replace(/^(?:enter|select|choose|add|set|specify|input|provide|capture|update)\s+/i, '')
      .replace(/\b(?:a|an|the|their|its|your)\b/gi, ' ')
      .trim()
      .toLocaleLowerCase(),
  )
}

function fieldNotes(type: ProposedFieldType): string {
  switch (type) {
    case 'decimal':
      return 'Required; greater than zero'
    case 'integer':
      return 'Required'
    case 'date':
    case 'time':
      return 'Required'
    case 'boolean':
      return 'Defaults to false until confirmed'
    case 'text':
      return 'Optional'
    default:
      return 'Required'
  }
}

interface EntityDraft {
  noun: string
  sourceFeature: FeatureSpecification
  childFields: string[]
}

function splitFieldPhrases(value: string): string[] {
  return value
    .split(/,|\band\b/i)
    .map((phrase) => phrase.trim())
    .filter((phrase) => phrase.length > 2)
}

/**
 * Builds one proposed model for every confirmed record-creating or configuring
 * feature, then adds the relationships and ownership columns that confirmed
 * statements justify.
 */
export function buildProposedDataModel(context: ResolvedPrdContext): ProposedDataModel {
  const specs = buildFeatureSpecifications(context)
  const drafts = new Map<string, EntityDraft>()
  const notes: string[] = []

  for (const spec of specs) {
    const noun = entityNounFor(spec)
    if (!noun) {
      continue
    }
    const name = pluralize(noun)
    const existing = drafts.get(name)
    if (existing) {
      existing.childFields.push(...spec.children.map((child) => child.title))
      continue
    }
    drafts.set(name, {
      noun,
      sourceFeature: spec,
      childFields: spec.children.map((child) => child.title),
    })
  }

  const entities: ProposedEntity[] = []
  for (const [name, draft] of drafts) {
    const spec = draft.sourceFeature
    const fields: ProposedField[] = [
      { name: 'id', type: 'string', note: 'Primary key', referenceTo: null },
      { name: 'created_at', type: 'timestamp', note: 'Required', referenceTo: null },
    ]
    const relationships: string[] = []
    for (const childTitle of draft.childFields) {
      const relation = childTitle.match(RELATION_VERBS)
      const relationNoun = relation?.[1]
        ? singularize(nounCandidatesFrom(relation[1])[0] ?? '')
        : ''
      const referenceTo = relationNoun ? pluralize(relationNoun) : ''
      if (relationNoun && referenceTo !== name && drafts.has(referenceTo)) {
        fields.push({
          name: `${relationNoun}_id`,
          type: 'string',
          note: `Foreign key to ${referenceTo}.id`,
          referenceTo,
        })
        relationships.push(`A ${name} record references one ${referenceTo} record.`)
        continue
      }
      for (const phrase of splitFieldPhrases(childTitle)) {
        const fieldName = fieldNameFrom(phrase)
        if (!fieldName || fields.some((field) => field.name === fieldName)) {
          continue
        }
        const type = inferFieldType(phrase)
        fields.push({ name: fieldName, type, note: fieldNotes(type), referenceTo: null })
      }
    }
    entities.push({
      name,
      label: name.replace(/_/g, ' '),
      purpose: `Holds the records produced by ${spec.node.title} in the ${spec.moduleTitle} group.${spec.node.description.trim() ? ` ${spec.node.description.trim().replace(/[.!?]+$/, '')}.` : ''}`,
      fields,
      relationships,
      featureIds: [spec.node.id],
      source: 'feature',
    })
  }

  // Relationships and ownership stated in confirmed feature descriptions.
  const descriptions = specs
    .map((spec) => ({ spec, text: `${spec.node.title}. ${spec.node.description}` }))
    .filter((entry) => entry.text.trim().length > 0)
  const entityByName = new Map(entities.map((entity) => [entity.name, entity]))

  for (const { text } of descriptions) {
    const belongs = text.match(/\beach\s+(\w+)\s+belongs? to (?:one|a|an|the)\s+(\w+)/i)
    if (belongs?.[1] && belongs[2]) {
      const ownerName = pluralize(singularize(belongs[2]))
      const ownedName = pluralize(singularize(belongs[1]))
      const owned = entityByName.get(ownedName)
      if (owned && !owned.fields.some((field) => field.name === `${singularize(belongs[2]!)}_id`)) {
        owned.fields.push({
          name: `${singularize(belongs[2]!)}_id`,
          type: 'string',
          note: `Required; foreign key to ${ownerName}.id`,
          referenceTo: ownerName,
        })
        owned.relationships.push(`A ${ownedName} record belongs to one ${ownerName} record.`)
      }
    }
    const contains = text.match(/\bcontains?\s+(?:its|their|the|one)?\s*(?:own\s+)?(\w+)/i)
    if (contains?.[1] && belongs?.[1]) {
      const parentName = pluralize(singularize(belongs[1]))
      const childName = pluralize(singularize(contains[1]))
      const parent = entityByName.get(parentName)
      if (parent) {
        parent.relationships.push(`A ${parentName} record contains many ${childName} records.`)
      }
    }
  }

  if (context.capabilities.authentication) {
    const accounts: ProposedEntity = {
      name: 'accounts',
      label: 'accounts',
      purpose:
        'App-level owner record for account-scoped product data. Credential storage stays with the confirmed authentication provider instead of being duplicated here.',
      fields: [
        { name: 'id', type: 'string', note: 'Primary key', referenceTo: null },
        { name: 'created_at', type: 'timestamp', note: 'Required', referenceTo: null },
      ],
      relationships: [],
      featureIds: [],
      source: 'owner',
    }
    if (!entities.some((entity) => entity.name === 'accounts')) {
      entities.unshift(accounts)
    }
    const personalScopeStatement = [
      ...descriptions.map((entry) => entry.text),
      ...context.facts.map((fact) => fact.value),
    ].some((text) =>
      /\b(private (?:financial )?workspace|personal (?:financial )?workspace|their own (?:data|records)|account[- ]scoped|signed-in (?:user|account))\b/i.test(
        text,
      ),
    )
    if (personalScopeStatement) {
      for (const entity of entities) {
        if (
          entity.name !== 'accounts' &&
          !entity.fields.some((field) => field.name === 'account_id')
        ) {
          entity.fields.push({
            name: 'account_id',
            type: 'string',
            note: 'Required; foreign key to accounts.id',
            referenceTo: 'accounts',
          })
          entity.relationships.push(`An accounts record owns many ${entity.name} records.`)
        }
      }
    }
  }

  // Referenced owner entities must exist so every foreign key resolves. Work on a
  // snapshot: resolving one reference may add another owner entity.
  const referenceSources = entities.slice()
  for (const entity of referenceSources) {
    for (const field of entity.fields) {
      if (
        field.referenceTo &&
        !entities.some((candidate) => candidate.name === field.referenceTo)
      ) {
        entities.push({
          name: field.referenceTo,
          label: field.referenceTo.replace(/_/g, ' '),
          purpose: `Proposed owner identity referenced by ${entity.name}.${field.name}. How these owners sign in or are provisioned is not confirmed yet.`,
          fields: [
            { name: 'id', type: 'string', note: 'Primary key', referenceTo: null },
            { name: 'created_at', type: 'timestamp', note: 'Required', referenceTo: null },
          ],
          relationships: [],
          featureIds: [],
          source: 'owner',
        })
      }
    }
  }

  const ownershipStatement = descriptions.some((entry) => OWNERSHIP_STATEMENT.test(entry.text))
  if (entities.length === 0) {
    notes.push(
      'The confirmed features do not describe persistable records or configuration, so no entity is proposed.',
    )
  }
  if (ownershipStatement) {
    notes.push(
      'Ownership rules stated in the feature canvas must be enforced by the application before reads and writes; they are not implied by the schema alone.',
    )
  }
  const relationshipTargets = entities.flatMap((entity) =>
    entity.fields
      .filter((field) => field.referenceTo)
      .map((field) => `${entity.name}.${field.name}`),
  )
  if (relationshipTargets.length === 0 && entities.length > 0) {
    notes.push(
      'No relationship between the proposed records is confirmed yet; confirm whether the records reference each other before implementation.',
    )
  }

  return { entities, notes }
}

export interface StorageTypeMap {
  id: string
  decimal: string
  timestamp: string
  date: string
  time: string
  integer: string
  boolean: string
  string: string
  text: string
}

/** Type mapping for the confirmed database technology (SQL dialects only). */
export function resolveSqlTypeMap(technologyId: string | null): StorageTypeMap {
  const id = (technologyId ?? '').toLocaleLowerCase()
  if (id.includes('sqlite')) {
    return {
      id: 'TEXT',
      decimal: 'INTEGER (minor units)',
      timestamp: 'TEXT (ISO 8601)',
      date: 'TEXT (ISO 8601 date)',
      time: 'TEXT (HH:MM)',
      integer: 'INTEGER',
      boolean: 'INTEGER (0 or 1)',
      string: 'TEXT',
      text: 'TEXT',
    }
  }
  if (id.includes('mysql') || id.includes('maria')) {
    return {
      id: 'CHAR(36)',
      decimal: 'DECIMAL(12,2)',
      timestamp: 'DATETIME',
      date: 'DATE',
      time: 'TIME',
      integer: 'INT',
      boolean: 'TINYINT(1)',
      string: 'VARCHAR(255)',
      text: 'TEXT',
    }
  }
  return {
    id: 'UUID',
    decimal: 'DECIMAL(12,2)',
    timestamp: 'TIMESTAMPTZ',
    date: 'DATE',
    time: 'TIME',
    integer: 'INTEGER',
    boolean: 'BOOLEAN',
    string: 'TEXT',
    text: 'TEXT',
  }
}

/** Mermaid ERD rendering for the proposed relational model. */
export function renderErd(model: ProposedDataModel): string {
  if (model.entities.length === 0) {
    return 'flowchart LR\n  features["Confirmed feature areas"] --> pending["Entity details need confirmation"]'
  }
  const lines = ['erDiagram']
  const seenPairs = new Set<string>()
  for (const entity of model.entities) {
    for (const field of entity.fields) {
      if (!field.referenceTo) {
        continue
      }
      const pair = `${field.referenceTo}->${entity.name}`
      if (seenPairs.has(pair)) {
        continue
      }
      seenPairs.add(pair)
      lines.push(
        `  ${field.referenceTo.toLocaleUpperCase()} ||--o{ ${entity.name.toLocaleUpperCase()} : references`,
      )
    }
  }
  for (const entity of model.entities) {
    lines.push(`  ${entity.name.toLocaleUpperCase()} {`)
    for (const field of entity.fields) {
      const marker = field.name === 'id' ? ' PK' : field.referenceTo ? ' FK' : ''
      lines.push(`    ${field.type} ${field.name}${marker}`)
    }
    lines.push('  }')
  }
  return lines.join('\n')
}
