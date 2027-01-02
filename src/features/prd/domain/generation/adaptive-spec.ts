import type { ConfirmedDiscoveryContext } from '@/schemas/discovery'
import type { ProjectTechStackDraft } from '@/schemas/tech-stack'
import type { ProjectPlatform } from '@/schemas/project'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import { resolveConfirmedTechnologyContext } from '@/features/tech-stack/domain/stack-capabilities'
import type { SpecSectionCategory, SpecTableRepresentation } from '@/schemas/prd'
import type { SpecModelDocument, SpecModelBlock } from './model-document'
import { validateDiagramRelationships } from '../spec-diagrams'
import {
  SPEC_TABLE_COLUMNS,
  SPEC_TABLE_CATEGORY,
  validateSpecTableRows,
} from '../structured-tables'

type DataRepresentation = Extract<
  SpecTableRepresentation,
  | 'relational-fields'
  | 'document-fields'
  | 'local-storage'
  | 'indexeddb'
  | 'local-database'
  | 'api-contracts'
  | 'static-content'
  | 'application-state'
  | 'other-data'
>

export interface SpecCapabilityPlan {
  requiredCategories: SpecSectionCategory[]
  requiredData: DataRepresentation[]
  allowedData: DataRepresentation[]
  architectureBoundaries: string[]
  authentication: 'selected' | 'in-scope' | 'not-established'
  managedServices: string[]
  confirmedTechnologies: string[]
}

/** A conservative capability projection. Product semantics remain in the original
 * Discovery and Scope, while the chosen stack constrains infrastructure. */
export function resolveSpecCapabilityPlan(input: {
  platform: ProjectPlatform
  discovery: ConfirmedDiscoveryContext
  draft: ProjectTechStackDraft
  nodes: readonly FeatureHierarchyNode[]
}): SpecCapabilityPlan {
  const technology = resolveConfirmedTechnologyContext({
    techStackDraft: input.draft,
    featureCanvasState: undefined,
    platform: input.platform,
  })
  const selected = technology?.selected ?? []
  const requiredData = new Set<DataRepresentation>()
  const allowedData = new Set<DataRepresentation>()
  const boundaries = new Set<string>(['build'])
  const scopeText = input.nodes
    .filter((node) => node.kind !== 'project')
    .map((node) => `${node.title} ${node.description}`)
    .join('\n')
  const decisions = [
    input.discovery.ideaText,
    ...input.discovery.items.map((item) => item.displayValue),
  ]
  const productText = [scopeText, ...decisions].join('\n')
  const explicitApi =
    /\b(?:external|third[- ]party|public|remote)\s+(?:\w+\s+){0,2}apis?\b|\b(?:consume|fetch|call|use|using|integrate with|retrieve)\s+[^.!?\n]{0,60}\bapi\b/i.test(
      productText,
    ) && !/\b(?:no|without)\s+(?:external|third[- ]party)\s+apis?\b/i.test(productText)
  const explicitPersistence =
    /\b(?:persistent|persist(?:ed|ence)?|sav(?:e|ed|ing)|stor(?:e|ed|age)|database|sync(?:ed|hronize)?)\b/i.test(
      productText,
    ) &&
    !/\b(?:no|without)\s+(?:any\s+)?(?:persistent data|persistence|data storage|database)\b/i.test(
      productText,
    )
  const localPersistence =
    selected.some((item) => item.categoryId === 'local-storage') ||
    /\b(?:localstorage|local storage|indexeddb|on-device database)\b/i.test(productText)
  const remotePersistence =
    /\b(?:cloud|remote|server)\s+(?:sync|storage|database|persistence)\b/i.test(productText)
  const excludesRemote =
    /\b(?:no|without)\s+(?:a\s+)?(?:remote|server|cloud)\s+(?:database|storage|persistence)\b/i.test(
      productText,
    )
  const authSelected = selected.some((item) => item.categoryId === 'authentication')
  const authInScope =
    /\b(?:sign[- ]?in|log[- ]?in|login|authentication|sign[- ]?up|user accounts?|role-based access)\b/i.test(
      scopeText,
    ) ||
    decisions.some(
      (value) =>
        !/\b(?:no|without|skip)\s+(?:user\s+)?(?:login|authentication|accounts?)\b/i.test(value) &&
        /\b(?:authentication|login|sign[- ]?in|user accounts?|role-based access)\b/i.test(value),
    )
  const hasClient = technology?.architectureMode !== 'backend-only'
  if (hasClient) {
    boundaries.add('client')
    boundaries.add('device')
    allowedData.add('static-content')
    allowedData.add('application-state')
    // Explicit confirmed on-device requirements can precede a dedicated stack
    // selection. They are not evidence of a remote database.
    const localDecisions = decisions
      .filter(
        (value) =>
          !/\b(?:no|without|avoid)\s+(?:any\s+)?(?:local storage|localstorage|indexeddb|local database)\b/i.test(
            value,
          ),
      )
      .join('\n')
    if (/\b(?:localstorage|local storage|asyncstorage|async storage)\b/i.test(localDecisions))
      requiredData.add('local-storage')
    if (/\bindexed\s?db\b/i.test(localDecisions)) requiredData.add('indexeddb')
    if (/\b(?:local database|on-device database)\b/i.test(localDecisions))
      requiredData.add('local-database')
  }
  let server =
    technology?.architectureMode === 'backend-only' ||
    selected.some((item) => item.categoryId === 'backend-framework')
  if (
    technology?.architectureMode === 'full-stack-framework' &&
    (authSelected ||
      authInScope ||
      /\b(?:server[- ]side|server API|application server)\b/i.test(scopeText))
  )
    server = true
  const managedServices: string[] = []
  for (const item of selected) {
    const definition = resolveTechnology(item.technologyId, input.draft.customTechnologies)
    const evidence = `${item.name} ${item.description}`
    if (item.categoryId === 'local-storage') {
      const kind: DataRepresentation = /indexed\s?db|dexie/i.test(evidence)
        ? 'indexeddb'
        : /sqlite|realm|room|local database/i.test(evidence)
          ? 'local-database'
          : 'local-storage'
      requiredData.add(kind)
    }
    if (item.categoryId === 'database') {
      const kind = definition?.databaseKind
      requiredData.add(
        kind === 'relational'
          ? 'relational-fields'
          : kind === 'document'
            ? 'document-fields'
            : 'other-data',
      )
      if (!selected.some((candidate) => candidate.categoryId === 'backend-service')) server = true
    }
    if (item.categoryId === 'backend-service') {
      if (!item.baasCapabilities?.length && !item.responsibilities.includes('baas')) {
        boundaries.add('external')
        allowedData.add('api-contracts')
        if (/\bapi\b/i.test(evidence)) requiredData.add('api-contracts')
        continue
      }
      boundaries.add('managed')
      managedServices.push(item.name)
      if (item.baasCapabilities?.includes('database') && !excludesRemote) {
        const kind =
          definition?.databaseKind ??
          (/postgres|sqlite|relational/i.test(evidence) && !/document/i.test(evidence)
            ? 'relational'
            : /firestore|document|nosql/i.test(evidence)
              ? 'document'
              : undefined)
        const representation =
          kind === 'relational'
            ? 'relational-fields'
            : kind === 'document'
              ? 'document-fields'
              : 'other-data'
        allowedData.add(representation)
        // Provider support alone does not establish that its database is used.
        if (explicitPersistence && (!localPersistence || remotePersistence))
          requiredData.add(representation)
      }
      if (item.baasCapabilities?.includes('api') || item.baasCapabilities?.includes('functions'))
        allowedData.add('api-contracts')
    }
    if (
      item.categoryId === 'file-storage' ||
      (item.categoryId === 'authentication' && /hosted|managed|cloud/i.test(evidence))
    )
      boundaries.add('managed')
  }
  if (server) {
    boundaries.add('server')
    allowedData.add('api-contracts')
    allowedData.add('application-state')
  }
  if (explicitApi) {
    boundaries.add('external')
    requiredData.add('api-contracts')
  }
  if (
    selected.some(
      (item) =>
        item.isCustom &&
        /\b(?:api|integration|external service)\b/i.test(
          `${item.categoryName} ${item.description}`,
        ),
    ) ||
    /\b(?:external service|third[- ]party integration|webhook)\b/i.test(scopeText)
  ) {
    boundaries.add('external')
    allowedData.add('api-contracts')
  }
  if (technology?.architectureMode === 'backend-only') requiredData.add('api-contracts')
  for (const kind of requiredData) allowedData.add(kind)
  const requiredCategories: SpecSectionCategory[] = [
    'overview',
    'scope',
    'functional',
    'non-functional',
    'architecture',
  ]
  if (requiredData.size) requiredCategories.push('data')
  if (selected.length) requiredCategories.push('technology-stack')
  return {
    requiredCategories,
    requiredData: [...requiredData],
    allowedData: [...allowedData],
    architectureBoundaries: [...boundaries],
    authentication: authSelected ? 'selected' : authInScope ? 'in-scope' : 'not-established',
    managedServices,
    confirmedTechnologies: [...new Set(selected.map((item) => item.name))],
  }
}

type Table = Extract<SpecModelBlock, { kind: 'table' }>

/** Checks the machine-addressable portion of the generation contract. The
 * provider must still interpret domain intent and refine actual behavior. */
export function validateAdaptiveSpec(
  model: SpecModelDocument,
  plan: SpecCapabilityPlan,
  features: readonly Pick<FeatureHierarchyNode, 'id' | 'title'>[],
): string[] {
  const errors: string[] = []
  const categories = new Set(model.sections.flatMap((section) => section.categories ?? []))
  const functionalFeatures = new Set<string>()
  const tables = new Map<SpecTableRepresentation, Table[]>()
  const requirements = new Set<string>()
  const validFeatureIds = new Set(features.map((feature) => feature.id))
  const seenHeadings = new Set<string>()
  for (const section of model.sections) {
    const heading = section.heading.trim().toLowerCase()
    if (seenHeadings.has(heading)) errors.push('Section headings must be unique.')
    seenHeadings.add(heading)
    if (section.featureRefs.some((id) => !validFeatureIds.has(id)))
      errors.push('A section references an unknown feature id.')
    if (!section.categories?.length)
      errors.push(`Classify section "${section.heading}" using categories.`)
    if (section.categories?.includes('functional')) {
      section.featureRefs.forEach((id) => functionalFeatures.add(id))
      for (const block of section.blocks) {
        const statements =
          block.kind === 'paragraph' ? [block.text] : block.kind === 'list' ? block.items : []
        for (const statement of statements) {
          const normalized = statement
            .toLowerCase()
            .replace(/\*\*/g, '')
            .replace(/\s+/g, ' ')
            .trim()
          if (requirements.has(normalized))
            errors.push('Repeated functional requirement. State each behavior once.')
          requirements.add(normalized)
        }
      }
    }
    for (const block of section.blocks) {
      if (block.kind !== 'table' || !block.representation) continue
      const type = block.representation
      if (!section.categories?.includes(SPEC_TABLE_CATEGORY[type]))
        errors.push(`Place ${type} in its corresponding semantic category.`)
      if (block.headers.join('\n') !== SPEC_TABLE_COLUMNS[type].join('\n'))
        errors.push(`Use the specified columns for ${type}.`)
      errors.push(...validateSpecTableRows(type, block.rows))
      tables.set(type, [...(tables.get(type) ?? []), block])
    }
    const sectionRows = (type: SpecTableRepresentation) =>
      section.blocks.flatMap((block) =>
        block.kind === 'table' && block.representation === type ? block.rows : [],
      )
    for (const [kind, nodes, edges] of [
      ['user-flow', 'flow-nodes', 'flow-edges'],
      ['architecture', 'architecture-components', 'architecture-edges'],
      ['erd', 'relational-fields', 'relational-relationships'],
      ['state', 'state-nodes', 'state-transitions'],
      ['sequence', 'sequence-participants', 'sequence-messages'],
    ] as const) {
      const nodeRows = sectionRows(nodes)
      const edgeRows = sectionRows(edges)
      if (nodeRows.length || edgeRows.length)
        errors.push(...validateDiagramRelationships(kind, nodeRows, edgeRows))
    }
    if (
      /^\s*(?:\d+[.)]?\s+)?database schema\s*$/i.test(section.heading) &&
      !section.blocks.some(
        (block) => block.kind === 'table' && block.representation === 'relational-fields',
      )
    ) {
      errors.push('Database Schema requires an applicable relational data model.')
    }
  }
  for (const category of plan.requiredCategories) {
    if (!categories.has(category)) errors.push(`Missing applicable content category: ${category}.`)
  }
  for (const feature of features) {
    if (!functionalFeatures.has(feature.id))
      errors.push(`Describe functional behavior for ${feature.title} (${feature.id}).`)
  }
  const dataTables = [...tables.keys()].filter((kind) => SPEC_TABLE_CATEGORY[kind] === 'data')
  for (const kind of plan.requiredData) {
    if (!tables.has(kind)) errors.push(`Missing applicable data representation: ${kind}.`)
  }
  for (const kind of dataTables) {
    if (
      kind === 'relational-relationships'
        ? !plan.allowedData.includes('relational-fields')
        : !plan.allowedData.some((allowed) => allowed === kind)
    ) {
      errors.push(
        `Unsupported data representation: ${kind}. Respect the confirmed persistence model.`,
      )
    }
  }
  if (categories.has('data') && dataTables.length === 0)
    errors.push('Data content needs an applicable structured data table.')
  const rows = (kind: SpecTableRepresentation) =>
    (tables.get(kind) ?? []).flatMap((table) => table.rows)
  const components = rows('architecture-components')
  if (!components.length) errors.push('Describe architecture using architecture-components.')
  for (const component of components) {
    if (!plan.architectureBoundaries.includes(component[1] ?? ''))
      errors.push(`Unsupported architecture boundary: ${component[1]}.`)
  }
  const validateEdges = (nodes: string[][], edges: string[][], label: string) => {
    const names = new Set(nodes.map((row) => row[0]))
    if (names.size !== nodes.length) errors.push(`Duplicate ${label} node names.`)
    if (names.size > 1 && !edges.length)
      errors.push(`Describe relationships between ${label} nodes.`)
    if (edges.some((row) => !names.has(row[0]) || !names.has(row[1])))
      errors.push(`Unknown endpoint in ${label} relationship.`)
  }
  validateEdges(components, rows('architecture-edges'), 'architecture')
  if (categories.has('user-flow')) {
    const nodes = rows('flow-nodes')
    if (nodes.length < 2) errors.push('A meaningful user flow needs at least two steps.')
    validateEdges(nodes, rows('flow-edges'), 'flow')
  }
  const entities = new Set(rows('relational-fields').map((row) => row[0]))
  if (
    rows('relational-relationships').some((row) => !entities.has(row[0]) || !entities.has(row[1]))
  )
    errors.push('Unknown entity in relational relationship.')
  for (const entity of entities) {
    if (!rows('relational-fields').some((row) => row[0] === entity && row[3] === 'primary'))
      errors.push(`Entity ${entity} needs a primary identifier.`)
  }
  const actualTechnologies = rows('technology-stack').map((row) => row[0])
  if (new Set(actualTechnologies).size !== actualTechnologies.length)
    errors.push('Describe each confirmed technology once.')
  for (const name of plan.confirmedTechnologies) {
    if (!actualTechnologies.includes(name))
      errors.push(`Technology table must include selected technology ${name}.`)
  }
  if (actualTechnologies.some((name) => !plan.confirmedTechnologies.includes(name ?? '')))
    errors.push('Technology table contains an unselected technology.')
  return [...new Set(errors)]
}
