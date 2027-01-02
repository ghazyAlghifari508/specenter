import {
  SpecTableRepresentationSchema,
  type PrdJsonNode,
  type SpecSectionCategory,
  type SpecTableRepresentation,
} from '@/schemas/prd'
import { extractPlainText } from './document-identity'

/** The editable table cells are the canonical representation. A semantic tag
 * identifies each table's contract independently of its section heading. */
export const SPEC_TABLE_COLUMNS: Record<SpecTableRepresentation, readonly string[]> = {
  'flow-nodes': ['Step', 'Action or outcome', 'Kind'],
  'flow-edges': ['From', 'To', 'Condition'],
  'state-nodes': ['State', 'Kind', 'Meaning'],
  'state-transitions': ['From', 'To', 'Condition'],
  'sequence-participants': ['Participant', 'Responsibility'],
  'sequence-messages': ['From', 'To', 'Message', 'Condition'],
  'architecture-components': ['Component', 'Boundary', 'Responsibility'],
  'architecture-edges': ['From', 'To', 'Interaction'],
  'relational-fields': [
    'Entity',
    'Field',
    'Type',
    'Key',
    'Required',
    'Constraint or lifecycle',
    'Referenced entity',
    'Referenced field',
    'Foreign key group',
  ],
  'relational-relationships': [
    'From entity',
    'To entity',
    'Cardinality',
    'Relationship or ownership',
    'Foreign entity',
    'Foreign key group',
  ],
  'document-fields': ['Collection', 'Field', 'Type', 'Required', 'Reference or access rule'],
  'local-storage': ['Storage key', 'Value structure', 'Lifecycle and recovery'],
  indexeddb: ['Object store', 'Key and indexes', 'Value structure', 'Lifecycle and recovery'],
  'local-database': ['Record', 'Key', 'Fields and constraints', 'Lifecycle and recovery'],
  'api-contracts': ['Operation', 'Provider or boundary', 'Input', 'Output', 'Failure behavior'],
  'static-content': ['Content type', 'Fields', 'Source and lifecycle'],
  'application-state': ['State', 'Structure', 'Transitions and lifetime'],
  'other-data': ['Data item', 'Representation', 'Ownership and lifecycle'],
  'technology-stack': ['Technology', 'Responsibility and constraints'],
}

export const SPEC_TABLE_CATEGORY: Record<SpecTableRepresentation, SpecSectionCategory> = {
  'flow-nodes': 'user-flow',
  'flow-edges': 'user-flow',
  'state-nodes': 'business-rules',
  'state-transitions': 'business-rules',
  'sequence-participants': 'architecture',
  'sequence-messages': 'architecture',
  'architecture-components': 'architecture',
  'architecture-edges': 'architecture',
  'relational-fields': 'data',
  'relational-relationships': 'data',
  'document-fields': 'data',
  'local-storage': 'data',
  indexeddb: 'data',
  'local-database': 'data',
  'api-contracts': 'data',
  'static-content': 'data',
  'application-state': 'data',
  'other-data': 'data',
  'technology-stack': 'technology-stack',
}

// Read the original P1/P2 tables without changing historical content.
const LEGACY_COLUMNS: Partial<Record<SpecTableRepresentation, readonly string[]>> = {
  'flow-nodes': ['Step', 'Action or outcome'],
  'relational-fields': ['Entity', 'Field', 'Type', 'Key', 'Required', 'Constraint or lifecycle'],
  'relational-relationships': [
    'From entity',
    'To entity',
    'Cardinality',
    'Relationship or ownership',
  ],
}

export const SPEC_CARDINALITY_RANGES = ['0..1', '1..1', '0..N', '1..N'] as const
export type SpecCardinalityRange = (typeof SPEC_CARDINALITY_RANGES)[number]
type PartialCardinalityRange = SpecCardinalityRange | '?..1' | '?..N'
const PARTIAL_RANGES: readonly PartialCardinalityRange[] = [
  ...SPEC_CARDINALITY_RANGES,
  '?..1',
  '?..N',
]

/** A legacy 1:N is only maximum cardinality. A question mark explicitly
 * records an unknown minimum without asserting optional or required. */
export function readRelationalCardinality(
  value: string,
): [PartialCardinalityRange, PartialCardinalityRange] | null {
  const normalized = /^[1N]:[1N]$/.test(value)
    ? value
        .split(':')
        .map((side) => `?..${side}`)
        .join(':')
    : value
  for (const from of PARTIAL_RANGES) {
    for (const to of PARTIAL_RANGES) {
      if (normalized === `${from}:${to}`) return [from, to]
    }
  }
  return null
}

export function readExactCardinality(
  value: string,
): [SpecCardinalityRange, SpecCardinalityRange] | null {
  for (const from of SPEC_CARDINALITY_RANGES) {
    for (const to of SPEC_CARDINALITY_RANGES) {
      if (value === `${from}:${to}`) return [from, to]
    }
  }
  return null
}

export function relationalKeyKinds(value: string): string[] {
  return value.split(',').map((kind) => kind.trim())
}

export function hasRelationalKey(row: readonly string[], key: string): boolean {
  return relationalKeyKinds(row[3] ?? '').includes(key)
}

export function matchesSpecTableColumns(
  type: SpecTableRepresentation,
  headers: readonly string[],
  allowLegacy = false,
): boolean {
  const columns = headers.join('\n')
  return (
    columns === SPEC_TABLE_COLUMNS[type].join('\n') ||
    (allowLegacy && columns === LEGACY_COLUMNS[type]?.join('\n'))
  )
}

export function validateSpecTableRows(
  type: SpecTableRepresentation,
  rows: readonly string[][],
  headers: readonly string[] = SPEC_TABLE_COLUMNS[type],
): string[] {
  const errors: string[] = []
  if (
    !rows.length ||
    rows.some((row) => row.length !== headers.length || row.some((cell) => !cell.trim()))
  ) {
    errors.push(`${type} requires complete, non-empty rows matching its columns.`)
  }
  const rowKeys = new Set<string>()
  for (const row of rows) {
    const identity =
      type === 'relational-fields' || type === 'document-fields' ? row.slice(0, 2) : row
    const key = JSON.stringify(identity.map((cell) => cell.trim().toLowerCase()))
    if (rowKeys.has(key)) errors.push(`${type} has duplicate rows.`)
    rowKeys.add(key)
    if (
      type === 'flow-nodes' &&
      headers.length === SPEC_TABLE_COLUMNS[type].length &&
      !['entry', 'action', 'decision', 'terminal'].includes(row[2] ?? '')
    )
      errors.push('Flow step Kind must be entry, action, decision or terminal.')
    if (type === 'state-nodes' && !['initial', 'active', 'terminal'].includes(row[1] ?? ''))
      errors.push('State Kind must be initial, active or terminal.')
    if (type === 'relational-fields') {
      const keys = relationalKeyKinds(row[3] ?? '')
      if (
        keys.some((key) => !['primary', 'foreign', 'unique', 'none'].includes(key)) ||
        new Set(keys).size !== keys.length ||
        (keys.includes('none') && keys.length > 1)
      )
        errors.push(
          'Relational field Key must be primary, foreign, unique, none or a comma-separated combination of primary, foreign and unique.',
        )
      if (keys.includes('primary') && row[4] !== 'yes')
        errors.push('Primary identifiers must be required.')
      if (headers.length === SPEC_TABLE_COLUMNS[type].length) {
        const referenceEntity = row[6]
        const referenceField = row[7]
        const group = row[8]
        if (
          keys.includes('foreign')
            ? !referenceEntity ||
              !referenceField ||
              !group ||
              referenceEntity === 'none' ||
              referenceField === 'none' ||
              group === 'none'
            : referenceEntity !== 'none' || referenceField !== 'none' || group !== 'none'
        )
          errors.push(
            'Foreign fields require exact referenced entity, field and foreign key group; use none for all three on other fields.',
          )
      }
    }
    if (
      (type === 'relational-fields' && !['yes', 'no'].includes(row[4] ?? '')) ||
      (type === 'document-fields' && !['yes', 'no'].includes(row[3] ?? ''))
    )
      errors.push('Required must be yes or no.')
    if (type === 'relational-relationships') {
      const cardinality = row[2] ?? ''
      const legacy = headers.length !== SPEC_TABLE_COLUMNS[type].length
      if (!readRelationalCardinality(cardinality) || (!legacy && /^[1N]:[1N]$/.test(cardinality)))
        errors.push(
          'Use cardinality ranges (0..1, 1..1, 0..N, 1..N, ?..1 or ?..N) on both ends, e.g. 1..1:0..N. Use ? when the minimum is unknown.',
        )
      if (!legacy && (row[4] === 'none') !== (row[5] === 'none'))
        errors.push(
          'Specify both the foreign entity and key group, or none for both on a conceptual relationship.',
        )
    }
  }
  return [...new Set(errors)]
}

export interface StructuredSpecTable {
  sectionId: string
  tableId: string
  representation: SpecTableRepresentation
  headers: readonly string[]
  rows: string[][]
}

/** Phase 02 can consume this projection of the current document. An edited
 * table that no longer conforms to its semantic contract is omitted, so stale
 * visualization data cannot survive a content edit separately from the table. */
export function readStructuredSpecTables(content: PrdJsonNode): StructuredSpecTable[] {
  const tables: StructuredSpecTable[] = []
  let sectionId = ''
  for (const block of content.content ?? []) {
    if (block.type === 'heading') sectionId = String(block.attrs?.blockId ?? '')
    if (block.type !== 'table' || !sectionId) continue
    const representation = SpecTableRepresentationSchema.safeParse(block.attrs?.specRepresentation)
    if (!representation.success) continue
    const [headers, ...rows] = (block.content ?? []).map((row) =>
      (row.content ?? []).map((cell) => extractPlainText(cell).trim()),
    )
    if (!headers || !matchesSpecTableColumns(representation.data, headers, true)) continue
    if (validateSpecTableRows(representation.data, rows, headers).length) continue
    tables.push({
      sectionId,
      tableId: String(block.attrs?.blockId ?? ''),
      representation: representation.data,
      headers,
      rows,
    })
  }
  return tables
}
