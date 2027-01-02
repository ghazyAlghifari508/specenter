import {
  hasRelationalKey,
  readExactCardinality,
  readRelationalCardinality,
  type SpecCardinalityRange,
} from './structured-tables'

interface RelationalField {
  entity: string
  field: string
  row: readonly string[]
}

interface ForeignKey {
  entity: string
  group: string
  fields: RelationalField[]
  targets: RelationalField[]
}

export interface ResolvedRelationship {
  row: readonly string[]
  cardinality: [SpecCardinalityRange, SpecCardinalityRange] | null
  foreignKey: ForeignKey | null
  identifying: boolean
}

interface RelationalModel {
  errors: string[]
  relationships: ResolvedRelationship[]
}

function key(entity: string, field: string): string {
  return JSON.stringify([entity, field])
}

function uniqueFields(
  fields: readonly RelationalField[],
  group: readonly RelationalField[],
): boolean {
  if (group.some((field) => hasRelationalKey(field.row, 'unique'))) return true
  const primary = fields.filter((field) => hasRelationalKey(field.row, 'primary'))
  return primary.length > 0 && primary.every((field) => group.includes(field))
}

function referenceKey(
  fields: readonly RelationalField[],
  group: readonly RelationalField[],
): boolean {
  const primary = fields.filter((field) => hasRelationalKey(field.row, 'primary'))
  return (
    (group.length === 1 && group.some((field) => hasRelationalKey(field.row, 'unique'))) ||
    (primary.length > 0 &&
      primary.length === group.length &&
      primary.every((field) => group.includes(field)))
  )
}

function legacyTarget(field: RelationalField, fields: readonly RelationalField[]) {
  // Historical tables express references only in the constraint cell. Accept
  // an explicit, unambiguous existing entity/field spelling; never guess it.
  const text = field.row[5] ?? ''
  const match = /^references\s+/i.exec(text)
  if (!match) return undefined
  const target = text.slice(match[0].length)
  const candidates = fields.filter((item) => {
    const name = `${item.entity}.${item.field}`
    return target.startsWith(name) && /^(?:$|[\s;,)]|\.(?:$|\s))/.test(target.slice(name.length))
  })
  return candidates.length === 1 ? candidates[0] : undefined
}

function relates(foreign: ForeignKey, from: string, to: string): boolean {
  const target = foreign.targets[0]?.entity
  return (foreign.entity === from && target === to) || (foreign.entity === to && target === from)
}

/** Validate the editable relational tables together. No database or additional
 * schema is inferred from a relationship label, a name or an old cardinality. */
export function resolveRelationalModel(
  nodes: readonly string[][],
  edges: readonly string[][],
): RelationalModel {
  const errors: string[] = []
  const fields: RelationalField[] = nodes.map((row) => ({
    entity: row[0] ?? '',
    field: row[1] ?? '',
    row,
  }))
  const entities = new Map<string, RelationalField[]>()
  const lookup = new Map<string, RelationalField>()
  for (const field of fields) {
    const id = key(field.entity, field.field)
    if (lookup.has(id)) errors.push(`Duplicate field ${field.entity}.${field.field}.`)
    lookup.set(id, field)
    const sameEntity = entities.get(field.entity) ?? []
    sameEntity.push(field)
    entities.set(field.entity, sameEntity)
  }
  for (const [entity, entityFields] of entities) {
    if (!entityFields.some((field) => hasRelationalKey(field.row, 'primary')))
      errors.push(`Entity ${entity} requires a primary identifier.`)
    if (
      entityFields.some((field) => hasRelationalKey(field.row, 'primary') && field.row[4] !== 'yes')
    )
      errors.push(`Entity ${entity} has an optional primary identifier.`)
  }

  const foreignKeys = new Map<string, ForeignKey>()
  for (const field of fields) {
    if (!hasRelationalKey(field.row, 'foreign')) continue
    const current = field.row.length >= 9
    const target = current
      ? lookup.get(key(field.row[6] ?? '', field.row[7] ?? ''))
      : legacyTarget(field, fields)
    if (!target) {
      errors.push(
        `Foreign key ${field.entity}.${field.field} references an unknown or ambiguous target field.`,
      )
      continue
    }
    if (
      current &&
      /^references\s+/i.test(field.row[5] ?? '') &&
      legacyTarget(field, fields) !== target
    )
      errors.push(
        `Foreign key ${field.entity}.${field.field} has a constraint note that conflicts with its declared target.`,
      )
    if (current && field.row[2]?.trim().toLowerCase() !== target.row[2]?.trim().toLowerCase())
      errors.push(
        `Foreign key ${field.entity}.${field.field} must match the referenced field type.`,
      )
    const group = current ? (field.row[8] ?? '') : field.field
    const id = key(field.entity, group)
    const foreign = foreignKeys.get(id) ?? { entity: field.entity, group, fields: [], targets: [] }
    foreign.fields.push(field)
    foreign.targets.push(target)
    foreignKeys.set(id, foreign)
  }
  for (const foreign of foreignKeys.values()) {
    const target = foreign.targets[0]
    if (!target) continue
    if (
      foreign.targets.some((field) => field.entity !== target.entity) ||
      new Set(foreign.targets).size !== foreign.targets.length ||
      !referenceKey(entities.get(target.entity) ?? [], foreign.targets)
    )
      errors.push(
        `Foreign key ${foreign.entity}.${foreign.group} must reference one entity's unique identifier or complete primary key.`,
      )
  }

  const relationships: ResolvedRelationship[] = []
  const represented = new Set<ForeignKey>()
  for (const row of edges) {
    const [from = '', to = '', cardinalityText = ''] = row
    const cardinality = readExactCardinality(cardinalityText)
    const statedCardinality = readRelationalCardinality(cardinalityText)
    if (!statedCardinality) errors.push('A relationship has an unsupported cardinality.')
    if (!entities.has(from) || !entities.has(to)) {
      errors.push('A relationship references an unknown endpoint.')
      continue
    }
    const current = row.length >= 6
    const conceptual = current && row[4] === 'none' && row[5] === 'none'
    const candidates = [...foreignKeys.values()].filter((foreign) => relates(foreign, from, to))
    const foreignKey = current
      ? conceptual
        ? null
        : (foreignKeys.get(key(row[4] ?? '', row[5] ?? '')) ?? null)
      : candidates.length === 1
        ? (candidates[0] ?? null)
        : null
    if (current && !conceptual && (!foreignKey || !relates(foreignKey, from, to))) {
      errors.push('A relationship references an unknown foreign key or mismatched entities.')
      continue
    }
    if (foreignKey) {
      if (current && represented.has(foreignKey))
        errors.push(
          `Foreign key ${foreignKey.entity}.${foreignKey.group} has duplicate relationship declarations.`,
        )
      represented.add(foreignKey)
      if (statedCardinality) {
        const self = from === to
        // The FK group determines the child/dependent side. For a self
        // relationship the source entity is by convention the referenced
        // role and the target entity is the referencing role.
        const foreignOnFrom = !self && foreignKey.entity === from
        const [referenceRange, foreignRange] = foreignOnFrom
          ? [statedCardinality[1], statedCardinality[0]]
          : statedCardinality
        const required = foreignKey.fields.every((field) => field.row[4] === 'yes')
        const expectedReference = required ? '1..1' : '0..1'
        if (
          !referenceRange.endsWith('1') ||
          (!referenceRange.startsWith('?') && referenceRange !== expectedReference)
        )
          errors.push(
            `Relationship cardinality conflicts with nullability of ${foreignKey.entity}.${foreignKey.group}; the referenced side must be ${expectedReference}.`,
          )
        const unique = uniqueFields(entities.get(foreignKey.entity) ?? [], foreignKey.fields)
        if (foreignRange.endsWith('1') !== unique)
          errors.push(
            `Relationship cardinality conflicts with uniqueness of ${foreignKey.entity}.${foreignKey.group}.`,
          )
      }
    }
    relationships.push({
      row,
      cardinality,
      foreignKey,
      identifying: Boolean(
        foreignKey && foreignKey.fields.every((field) => hasRelationalKey(field.row, 'primary')),
      ),
    })
  }
  for (const foreign of foreignKeys.values()) {
    if (represented.has(foreign)) continue
    if (foreign.fields.some((field) => field.row.length >= 9)) {
      errors.push(
        `Foreign key ${foreign.entity}.${foreign.group} needs a matching relationship row.`,
      )
      continue
    }
    if (edges.some((edge) => relates(foreign, edge[0] ?? '', edge[1] ?? ''))) continue
    // Legacy documents may have an explicit FK field but no relationship
    // row. Project only what the validated field itself establishes.
    const target = foreign.targets[0]
    if (!target) continue
    const required = foreign.fields.every((field) => field.row[4] === 'yes')
    const unique = uniqueFields(entities.get(foreign.entity) ?? [], foreign.fields)
    relationships.push({
      row: [
        target.entity,
        foreign.entity,
        `${required ? '1..1' : '0..1'}:${unique ? '?..1' : '?..N'}`,
        `Foreign key ${foreign.group}`,
      ],
      cardinality: null,
      foreignKey: foreign,
      identifying: foreign.fields.every((field) => hasRelationalKey(field.row, 'primary')),
    })
  }
  return { errors: [...new Set(errors)], relationships }
}
