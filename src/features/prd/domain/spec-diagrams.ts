import type { PrdJsonNode, SpecTableRepresentation } from '@/schemas/prd'
import { SpecTableRepresentationSchema } from '@/schemas/prd'
import { extractPlainText } from './document-identity'
import {
  hasRelationalKey,
  readStructuredSpecTables,
  type SpecCardinalityRange,
} from './structured-tables'
import { resolveRelationalModel } from './relational-diagram'

export type SpecDiagramKind = 'user-flow' | 'architecture' | 'erd' | 'state' | 'sequence'

export interface SpecDiagram {
  id: string
  sectionId: string
  anchorId: string
  kind: SpecDiagramKind
  title: string
  source: string | null
  error: string | null
  details: Array<{ label: string; lines: string[] }>
}

const GRAPH_GROUPS = [
  { kind: 'user-flow', title: 'User flow', nodes: 'flow-nodes', edges: 'flow-edges' },
  {
    kind: 'architecture',
    title: 'System architecture',
    nodes: 'architecture-components',
    edges: 'architecture-edges',
  },
  {
    kind: 'erd',
    title: 'Entity relationships',
    nodes: 'relational-fields',
    edges: 'relational-relationships',
  },
  { kind: 'state', title: 'State transitions', nodes: 'state-nodes', edges: 'state-transitions' },
  {
    kind: 'sequence',
    title: 'Service interactions',
    nodes: 'sequence-participants',
    edges: 'sequence-messages',
  },
] as const satisfies readonly {
  kind: SpecDiagramKind
  title: string
  nodes: SpecTableRepresentation
  edges: SpecTableRepresentation
}[]

/** Decimal entity notation keeps punctuation outside Mermaid's grammar. */
function label(value: string): string {
  return value.replace(/[^\p{L}\p{N} _-]/gu, (character) => `#${character.codePointAt(0)};`)
}

// Quoted ER labels accept ordinary punctuation directly. Only escape
// delimiters and markup characters that could change the grammar or HTML.
function erLabel(value: string): string {
  return value.replace(/["<>&#\r\n]/g, (character) => `#${character.codePointAt(0)};`)
}

function nodeId(name: string): string {
  // Reversible identifiers remain stable if rows are reordered.
  return 'n' + Array.from(name, (character) => character.codePointAt(0)?.toString(16)).join('_')
}

function namesOf(rows: readonly string[][]): string[] {
  return [...new Set(rows.map((row) => row[0] ?? ''))]
}

function flowEntries(nodes: readonly string[][], edges: readonly string[][]): string[] {
  const typed = nodes.some((row) => row.length >= 3)
  if (typed) return nodes.filter((row) => row[2] === 'entry').map((row) => row[0] ?? '')
  const explicitLegacy = nodes.filter((row) =>
    /^(?:entry(?: point)?|start|initial)$/i.test(row[1] ?? ''),
  )
  return explicitLegacy.length
    ? explicitLegacy.map((row) => row[0] ?? '')
    : namesOf(nodes).filter((name) => !edges.some((row) => row[1] === name))
}

function reachableFrom(starts: readonly string[], edges: readonly string[][]): Set<string> {
  const reached = new Set<string>()
  const queue = [...starts]
  for (let index = 0; index < queue.length; index++) {
    const name = queue[index]
    if (!name || reached.has(name)) continue
    reached.add(name)
    for (const row of edges) {
      if (row[0] === name && row[1] && !reached.has(row[1])) queue.push(row[1])
    }
  }
  return reached
}

export function validateDiagramRelationships(
  kind: SpecDiagramKind,
  nodes: readonly string[][],
  edges: readonly string[][],
): string[] {
  const names = namesOf(nodes)
  const known = new Set(names)
  const errors: string[] = []
  if (kind !== 'erd' && names.length !== nodes.length) errors.push('Node names must be unique.')
  if (edges.some((row) => !known.has(row[0] ?? '') || !known.has(row[1] ?? '')))
    errors.push('A relationship references an unknown endpoint.')
  if (!nodes.length || (kind !== 'erd' && names.length > 1 && !edges.length))
    errors.push('The diagram needs its node and relationship tables.')
  if (kind === 'user-flow' || kind === 'state') {
    if (names.some((name) => !edges.some((row) => row[0] === name || row[1] === name)))
      errors.push('A journey or lifecycle contains an isolated step.')
    const outgoing = new Map(names.map((name) => [name, edges.filter((row) => row[0] === name)]))
    const typedFlow = kind === 'user-flow' && nodes.some((row) => row.length >= 3)
    const starts =
      kind === 'state'
        ? nodes.filter((row) => row[1] === 'initial').map((row) => row[0] ?? '')
        : flowEntries(nodes, edges)
    const terminals =
      kind === 'state'
        ? nodes.filter((row) => row[1] === 'terminal').map((row) => row[0] ?? '')
        : typedFlow
          ? nodes.filter((row) => row[2] === 'terminal').map((row) => row[0] ?? '')
          : names.filter((name) => !outgoing.get(name)?.length)
    if (names.length < 2) errors.push('A journey or lifecycle needs meaningful transitions.')
    // Older flow tables did not carry entry roles. A single reachable cyclic
    // journey may have no zero-incoming vertex; keep it readable without
    // pretending that any particular step is its canonical entry.
    const legacyCycle =
      kind === 'user-flow' &&
      !typedFlow &&
      !starts.length &&
      names.some((name) => reachableFrom([name], edges).size === names.length)
    if (!starts.length && !legacyCycle)
      errors.push('A journey or lifecycle needs an identifiable entry state.')
    const reached = reachableFrom(starts, edges)
    if (!legacyCycle && names.some((name) => !reached.has(name)))
      errors.push('A journey or lifecycle contains unreachable steps.')
    if (terminals.some((name) => outgoing.get(name)?.length))
      errors.push('Terminal states cannot have outgoing transitions.')
    if (typedFlow) {
      for (const row of nodes) {
        const count = outgoing.get(row[0] ?? '')?.length ?? 0
        if (row[2] === 'decision' && count < 2)
          errors.push('A decision step must have at least two labelled branches.')
        if (row[2] === 'action' && count > 1)
          errors.push('A branching action needs a decision step.')
        if (row[2] !== 'terminal' && !count)
          errors.push('A step with no outgoing transition must be marked terminal.')
      }
    }
    for (const branches of outgoing.values()) {
      if (
        branches.length > 1 &&
        new Set(branches.map((row) => row[2]?.trim().toLowerCase())).size !== branches.length
      )
        errors.push('Alternative paths need distinct conditions.')
    }
  }
  if (kind === 'erd') errors.push(...resolveRelationalModel(nodes, edges).errors)
  if (kind === 'sequence') {
    if (names.length < 2 || edges.length < 2)
      errors.push('A sequence needs multiple participants and ordered interactions.')
    if (names.some((name) => !edges.some((row) => row[0] === name || row[1] === name)))
      errors.push('A sequence participant must take part in an interaction.')
    if (!edges.some((row) => row[0] !== row[1]))
      errors.push('A sequence needs an interaction between distinct participants.')
  }
  return [...new Set(errors)]
}

function serializeDiagram(
  kind: SpecDiagramKind,
  nodes: string[][],
  edges: string[][],
): string | null {
  const id = nodeId
  const names = namesOf(nodes)
  if (kind === 'erd') {
    const model = resolveRelationalModel(nodes, edges)
    if (model.errors.length) return null
    if (model.relationships.some((relation) => !relation.cardinality || !relation.foreignKey)) {
      // Mermaid ER syntax always specifies a minimum and identifying style.
      // For historical coarse/ambiguous cardinalities, show neutral links
      // with their exact stated values instead of inventing participation.
      return [
        'flowchart LR',
        ...names.map((name) => `  ${id(name)}["${label(name)}"]`),
        ...model.relationships.map(
          ({ row, cardinality }) =>
            `  ${id(row[0] ?? '')} ---|"${label(`${row[2] ?? ''}${cardinality ? '' : ' (minimum unspecified)'}: ${row[3] ?? ''}`)}"| ${id(row[1] ?? '')}`,
        ),
      ].join('\n')
    }
    const lines = ['erDiagram']
    const left: Record<SpecCardinalityRange, string> = {
      '0..1': '|o',
      '1..1': '||',
      '0..N': '}o',
      '1..N': '}|',
    }
    const right: Record<SpecCardinalityRange, string> = {
      '0..1': 'o|',
      '1..1': '||',
      '0..N': 'o{',
      '1..N': '|{',
    }
    for (const name of names) {
      lines.push(`  ${id(name)}["${erLabel(name)}"] {`)
      const used = new Set<string>()
      for (const row of nodes.filter((field) => field[0] === name)) {
        const [, field = '', type = ''] = row
        // Use tokens guaranteed to be ER ATTRIBUTE_WORDs. Grammar keywords
        // and punctuation are preserved in the original field/type comment.
        const safeToken = (value: string) =>
          /^[A-Za-z_][A-Za-z0-9_]*$/.test(value) && !/^(?:PK|FK|UK|ERDIAGRAM)$/i.test(value)
        let fieldToken = safeToken(field) ? field : `field_${id(field)}`
        while (used.has(fieldToken)) fieldToken = `field_${fieldToken}`
        used.add(fieldToken)
        const typeToken = safeToken(type) ? type : 'data'
        const description = [
          fieldToken !== field ? `Field: ${field}` : '',
          typeToken !== type ? `Type: ${type}` : '',
          row[4] === 'yes' ? 'Required' : 'Optional',
          hasRelationalKey(row, 'foreign') && row.length >= 9
            ? `References ${row[6]}.${row[7]} (${row[8]})`
            : '',
        ]
          .filter(Boolean)
          .join('; ')
        const keys = [
          hasRelationalKey(row, 'primary') ? 'PK' : '',
          hasRelationalKey(row, 'foreign') ? 'FK' : '',
          hasRelationalKey(row, 'unique') ? 'UK' : '',
        ].filter(Boolean)
        lines.push(
          `    ${typeToken} ${fieldToken}${keys.length ? ` ${keys.join(', ')}` : ''} "${erLabel(description)}"`,
        )
      }
      lines.push('  }')
    }
    for (const { row, cardinality, identifying } of model.relationships) {
      if (!cardinality) return null
      const [from = '', to = '', , detail = ''] = row
      lines.push(
        `  ${id(from)} ${left[cardinality[0]]}${identifying ? '--' : '..'}${right[cardinality[1]]} ${id(to)} : "${erLabel(detail)}"`,
      )
    }
    return lines.join('\n')
  }
  if (kind === 'sequence') {
    return [
      'sequenceDiagram',
      ...nodes.map(([name = '']) => `  participant ${id(name)} as ${label(name)}`),
      ...edges.flatMap(([from = '', to = '', message = '', condition = '']) => {
        const line = `  ${id(from)}->>${id(to)}: ${label(message)}`
        return condition.trim().toLowerCase() === 'always'
          ? [line]
          : [`  opt ${label(condition)}`, `  ${line}`, '  end']
      }),
    ].join('\n')
  }
  if (kind === 'state') {
    return [
      'stateDiagram-v2',
      ...nodes.map(([name = '']) => `  state "${label(name)}" as ${id(name)}`),
      ...nodes.filter((row) => row[1] === 'initial').map(([name = '']) => `  [*] --> ${id(name)}`),
      ...edges.map(
        ([from = '', to = '', condition = '']) =>
          `  ${id(from)} --> ${id(to)}: ${label(condition)}`,
      ),
      ...nodes.filter((row) => row[1] === 'terminal').map(([name = '']) => `  ${id(name)} --> [*]`),
    ].join('\n')
  }
  return [
    'flowchart TD',
    ...nodes.map(([name = '', boundary = '']) => {
      const text = label(kind === 'architecture' ? `${name} (${boundary})` : name)
      const role = nodes.find((row) => row[0] === name)?.[2]
      const decision =
        kind === 'user-flow' &&
        (role === 'decision' || (!role && edges.filter((row) => row[0] === name).length > 1))
      const terminal =
        kind === 'user-flow' &&
        (role === 'terminal' || (!role && !edges.some((row) => row[0] === name)))
      const entry = kind === 'user-flow' && flowEntries(nodes, edges).includes(name)
      return `  ${id(name)}${decision ? `{"${text}"}` : terminal || entry ? `(["${text}"])` : `["${text}"]`}`
    }),
    ...edges.map(
      ([from = '', to = '', condition = '']) =>
        `  ${id(from)} -->|"${label(condition)}"| ${id(to)}`,
    ),
  ].join('\n')
}

interface DiagramInput {
  group: (typeof GRAPH_GROUPS)[number]
  sectionId: string
  anchorId: string
  nodes: string[][]
  edges: string[][]
  invalidTable: boolean
  signature: string
}

function inputErrors(input: DiagramInput): string[] {
  return [
    ...(input.invalidTable ? ['A tagged diagram table has invalid columns or rows.'] : []),
    ...validateDiagramRelationships(input.group.kind, input.nodes, input.edges),
  ]
}

function makeDiagram(input: DiagramInput): SpecDiagram | null {
  const { group, sectionId, anchorId, nodes, edges, invalidTable } = input
  if (!invalidTable && group.kind === 'architecture' && nodes.length === 1 && !edges.length)
    return null
  const errors = inputErrors(input)
  const details = namesOf(nodes).map((name) => ({
    label: name,
    lines: [
      ...nodes.filter((row) => row[0] === name).map((row) => row.slice(1).join(' | ')),
      ...edges.filter((row) => row[0] === name || row[1] === name).map((row) => row.join(' | ')),
    ],
  }))
  const tooLarge =
    nodes.length > 100 || edges.length > 100 || JSON.stringify([nodes, edges]).length > 24000
  const serialized =
    invalidTable || errors.length || tooLarge ? null : serializeDiagram(group.kind, nodes, edges)
  const sourceTooLarge = Boolean(
    serialized && (serialized.length > 48000 || serialized.split('\n').length > 250),
  )
  const source = sourceTooLarge ? null : serialized
  return {
    id: `${sectionId}:${group.kind}`,
    sectionId,
    anchorId,
    kind: group.kind,
    title: group.title,
    source,
    error:
      invalidTable || errors.length
        ? `The relationship tables contain invalid or incomplete data.${errors.length ? ` ${errors[0]}` : ''}`
        : tooLarge || sourceTooLarge
          ? 'This diagram exceeds the visualization size limit. The complete tables remain available.'
          : !source
            ? 'Some schema types or labels cannot be represented in Mermaid. The complete tables remain available.'
            : null,
    details,
  }
}

/** Gather the canonical table rows even when an edit makes a table invalid.
 * The signatures ignore editor presentation markup and block identity defaults. */
function collectDiagramInputs(content: PrdJsonNode): DiagramInput[] {
  const tables = readStructuredSpecTables(content)
  const sections = new Map<
    string,
    Array<{ id: string; representation: SpecTableRepresentation; rows: string[][] }>
  >()
  let sectionId = ''
  for (const block of content.content ?? []) {
    if (block.type === 'heading') sectionId = String(block.attrs?.blockId ?? '')
    if (block.type !== 'table') continue
    const parsed = SpecTableRepresentationSchema.safeParse(block.attrs?.specRepresentation)
    const id = String(block.attrs?.blockId ?? '')
    if (!parsed.success || !id) continue
    const rows = (block.content ?? []).map((row) =>
      (row.content ?? []).map((cell) => extractPlainText(cell).trim()),
    )
    const owner = sectionId || 'spec-unsectioned'
    const entries = sections.get(owner) ?? []
    entries.push({ id, representation: parsed.data, rows })
    sections.set(owner, entries)
  }
  const inputs: DiagramInput[] = []
  for (const [sectionId, entries] of sections) {
    const section = tables.filter((table) => table.sectionId === sectionId)
    for (const group of GRAPH_GROUPS) {
      const candidates = entries.filter(
        (entry) => entry.representation === group.nodes || entry.representation === group.edges,
      )
      const anchor = candidates.at(-1)
      if (!anchor) continue
      const valid = section.filter(
        (table) => table.representation === group.nodes || table.representation === group.edges,
      )
      inputs.push({
        group,
        sectionId,
        anchorId: anchor.id,
        nodes: valid
          .filter((table) => table.representation === group.nodes)
          .flatMap((table) => table.rows),
        edges: valid
          .filter((table) => table.representation === group.edges)
          .flatMap((table) => table.rows),
        invalidTable: valid.length !== candidates.length,
        signature: JSON.stringify(
          candidates.map(({ representation, rows }) => ({ representation, rows })),
        ),
      })
    }
  }
  return inputs
}

/** Historical semantic issues remain visible to downstream consumers without
 * altering the stored artifact or treating renderer limitations as defects. */
export function specDiagramIssues(content: PrdJsonNode): Map<string, string[]> {
  const issues = new Map<string, string[]>()
  for (const input of collectDiagramInputs(content)) {
    const errors = inputErrors(input)
    if (errors.length)
      issues.set(input.sectionId, [...(issues.get(input.sectionId) ?? []), ...errors])
  }
  return issues
}

/** Reject newly invalid semantic edits at the mutation boundary, without
 * blocking unrelated edits to existing historical records. Renderer limitations
 * such as graph size are deliberately separate from semantic validity. */
export function validateSpecDiagramChanges(
  previous: PrdJsonNode | undefined,
  next: PrdJsonNode,
): string[] {
  const before = new Map(
    previous
      ? collectDiagramInputs(previous).map((input) => [
          `${input.sectionId}:${input.group.kind}`,
          input.signature,
        ])
      : [],
  )
  const errors = collectDiagramInputs(next).flatMap((input) =>
    before.get(`${input.sectionId}:${input.group.kind}`) === input.signature
      ? []
      : inputErrors(input),
  )
  return [...new Set(errors)]
}

/** A projection only: no geometry, duplicate source, or viewport is persisted. */
export function deriveSpecDiagrams(content: PrdJsonNode): SpecDiagram[] {
  return collectDiagramInputs(content).flatMap((input) => {
    const diagram = makeDiagram(input)
    return diagram ? [diagram] : []
  })
}
