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
  'flow-nodes': ['Step', 'Action or outcome'],
  'flow-edges': ['From', 'To', 'Condition'],
  'state-nodes': ['State', 'Kind', 'Meaning'],
  'state-transitions': ['From', 'To', 'Condition'],
  'sequence-participants': ['Participant', 'Responsibility'],
  'sequence-messages': ['From', 'To', 'Message', 'Condition'],
  'architecture-components': ['Component', 'Boundary', 'Responsibility'],
  'architecture-edges': ['From', 'To', 'Interaction'],
  'relational-fields': ['Entity', 'Field', 'Type', 'Key', 'Required', 'Constraint or lifecycle'],
  'relational-relationships': [
    'From entity',
    'To entity',
    'Cardinality',
    'Relationship or ownership',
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

export function validateSpecTableRows(
  type: SpecTableRepresentation,
  rows: readonly string[][],
): string[] {
  const errors: string[] = []
  if (
    !rows.length ||
    rows.some(
      (row) => row.length !== SPEC_TABLE_COLUMNS[type].length || row.some((cell) => !cell.trim()),
    )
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
    if (type === 'state-nodes' && !['initial', 'active', 'terminal'].includes(row[1] ?? ''))
      errors.push('State Kind must be initial, active or terminal.')
    if (
      type === 'relational-fields' &&
      !['primary', 'foreign', 'unique', 'none'].includes(row[3] ?? '')
    )
      errors.push('Relational field Key must be primary, foreign, unique or none.')
    if (
      (type === 'relational-fields' && !['yes', 'no'].includes(row[4] ?? '')) ||
      (type === 'document-fields' && !['yes', 'no'].includes(row[3] ?? ''))
    )
      errors.push('Required must be yes or no.')
    if (type === 'relational-relationships' && !['1:1', '1:N', 'N:1', 'N:N'].includes(row[2] ?? ''))
      errors.push('Relationship cardinality must be 1:1, 1:N, N:1 or N:N.')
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
    if (!headers || headers.join('\n') !== SPEC_TABLE_COLUMNS[representation.data].join('\n'))
      continue
    if (validateSpecTableRows(representation.data, rows).length) continue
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
