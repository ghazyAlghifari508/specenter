import { buildFeatureSpecifications } from '../feature-spec'
import {
  buildProposedDataModel,
  renderErd,
  resolveSqlTypeMap,
  type ProposedDataModel,
  type ProposedEntity,
  type ProposedField,
} from '../data-model'
import type { ResolvedPrdContext } from '../project-context'

/**
 * Conditional data sections. Each renderer uses one shared proposed model, so a
 * relational document and a local-storage document describe the same confirmed
 * records with storage-appropriate terminology. Nothing is invented when the
 * confirmed capability cannot justify a data section.
 */

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function technologyName(context: ResolvedPrdContext, kind: string): string {
  const persistence = context.capabilities.persistence.find((item) => item.kind === kind)
  return (
    persistence?.technology?.technologyName ??
    persistence?.kind.replace(/-/g, ' ') ??
    'confirmed storage'
  )
}

function fieldTypeFor(
  field: ProposedField,
  kind: 'sql' | 'document' | 'indexeddb',
  dialectId: string | null,
): string {
  if (kind === 'sql') {
    const map = resolveSqlTypeMap(dialectId)
    if (field.name === 'id' || field.referenceTo) {
      return map.id
    }
    return field.type === 'timestamp' ? map.timestamp : map[field.type]
  }
  if (kind === 'indexeddb') {
    switch (field.type) {
      case 'decimal':
      case 'integer':
        return 'number'
      case 'boolean':
        return 'boolean'
      case 'date':
      case 'time':
      case 'timestamp':
        return 'string (ISO 8601)'
      case 'text':
      case 'string':
        return 'string'
      default:
        return 'string'
    }
  }
  switch (field.type) {
    case 'decimal':
      return 'number'
    case 'integer':
      return 'number'
    case 'boolean':
      return 'boolean'
    case 'date':
    case 'time':
    case 'timestamp':
      return 'ISO 8601 string'
    default:
      return 'string'
  }
}

function entityTable(
  entity: ProposedEntity,
  kind: 'sql' | 'document' | 'indexeddb',
  dialectId: string | null,
): string {
  const rows = entity.fields.map(
    (field) =>
      `| ${escapeCell(field.name)} | ${escapeCell(fieldTypeFor(field, kind, dialectId))} | ${escapeCell(field.note)} |`,
  )
  return [
    `#### ${entity.name}`,
    entity.purpose,
    `| Field | ${kind === 'document' ? 'Document type' : 'Type'} | Constraint |\n| --- | --- | --- |\n${rows.join('\n')}`,
  ].join('\n\n')
}

function modelIntro(context: ResolvedPrdContext, storageLabel: string): string {
  const count = buildProposedDataModel(context).entities.length
  return `Proposed ${storageLabel} for ${context.projectName}, derived from ${count} record-producing feature${
    count === 1 ? '' : 's'
  } in the confirmed feature canvas. Field names and types are proposals; they follow the confirmed inputs rather than an assumed domain model.`
}

function integrityNotes(model: ProposedDataModel, sectionNumber: number, index: number): string {
  const relationshipLines = model.entities.flatMap((entity) => entity.relationships)
  return [
    `### ${sectionNumber}.${index} Integrity, ownership, and unresolved data decisions`,
    relationshipLines.length > 0
      ? `**Relationships**\n${Array.from(new Set(relationshipLines))
          .map((line) => `- ${line}`)
          .join('\n')}`
      : '**Relationships**\n- No relationship between the proposed records is confirmed yet.',
    `**Constraints**\n- Uniqueness, nullability beyond the listed constraints, and retention rules are only proposed where a confirmed rule states them; anything else stays open.`,
    model.notes.length > 0
      ? `**Open data decisions**\n${model.notes.map((note) => `- ${note}`).join('\n')}`
      : '**Open data decisions**\n- No additional open data decision is recorded.',
  ].join('\n\n')
}

export function buildRelationalSchemaContent(
  context: ResolvedPrdContext,
  sectionNumber: number,
): string {
  const model = buildProposedDataModel(context)
  const dialectId =
    context.capabilities.persistence.find((item) => item.kind === 'relational')?.technology
      ?.technologyId ?? null
  const tables =
    model.entities.length > 0
      ? model.entities.map((entity) => entityTable(entity, 'sql', dialectId)).join('\n\n')
      : 'No table is proposed: the confirmed features do not describe persistable records yet.'
  return [
    `### ${sectionNumber}.1 Tables and relationships`,
    modelIntro(context, `${technologyName(context, 'relational')} schema`),
    tables,
    `### ${sectionNumber}.2 Entity relationship diagram`,
    '```mermaid',
    renderErd(model),
    '```',
    integrityNotes(model, sectionNumber, 3),
  ].join('\n\n')
}

export function buildDocumentModelContent(
  context: ResolvedPrdContext,
  sectionNumber: number,
): string {
  const model = buildProposedDataModel(context)
  const collectionRows =
    model.entities.length > 0
      ? model.entities
          .map(
            (entity) =>
              `| ${escapeCell(entity.name)} | ${escapeCell(
                entity.fields
                  .map((field) => `${field.name}: ${fieldTypeFor(field, 'document', null)}`)
                  .join(', '),
              )} | ${escapeCell(
                entity.fields.some((field) => field.referenceTo)
                  ? `References ${Array.from(
                      new Set(
                        entity.fields.flatMap((field) =>
                          field.referenceTo ? [field.referenceTo] : [],
                        ),
                      ),
                    ).join(', ')}`
                  : 'Owner-scoped collection',
              )} |`,
          )
          .join('\n')
      : '| No collection proposed | No persistable field is confirmed yet | Confirm collection boundaries before implementation |'
  const flowLines = ['flowchart LR', `  app["${escapeCell(context.projectName)}"]`]
  flowLines.push(`  app --> store["${escapeCell(technologyName(context, 'document'))}"]`)
  model.entities.forEach((entity, index) => {
    flowLines.push(
      `  store --> collection${index + 1}["${escapeCell(`${entity.name} collection`)}"]`,
    )
  })
  return [
    `### ${sectionNumber}.1 Collections and document shape`,
    modelIntro(context, `${technologyName(context, 'document')} document model`),
    `| Collection | Document fields | Access boundary |\n| --- | --- | --- |\n${collectionRows}`,
    'Collections and field types follow the confirmed document database; no SQL tables or foreign-key terminology are assumed.',
    `### ${sectionNumber}.2 Data flow diagram`,
    '```mermaid',
    flowLines.join('\n'),
    '```',
    integrityNotes(model, sectionNumber, 3),
  ].join('\n\n')
}

interface StorageKeyShape {
  key: string
  purpose: string
  fields: ProposedField[]
}

function storageKeyShapes(context: ResolvedPrdContext): StorageKeyShape[] {
  const specs = buildFeatureSpecifications(context).filter(
    (spec) =>
      spec.action === 'capture' || spec.action === 'configure' || spec.action === 'persistence',
  )
  const keys = new Map<string, StorageKeyShape>()
  const moduleById = new Map(context.modules.map((module) => [module.id, module]))
  for (const spec of specs) {
    const module = spec.node.parentId ? moduleById.get(spec.node.parentId) : undefined
    const key =
      (module?.title ?? spec.node.title)
        .toLocaleLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 40) || 'appState'
    const existing = keys.get(key) ?? {
      key,
      purpose: module
        ? `Persists the confirmed ${module.title} state for the device.`
        : `Persists the confirmed ${spec.node.title} state for the device.`,
      fields: [],
    }
    for (const child of spec.children) {
      const name = child.title
        .replace(/^(?:enter|select|choose|add|set|specify|input|provide|capture|update)\s+/i, '')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .toLocaleLowerCase()
      if (!name || existing.fields.some((field) => field.name === name)) {
        continue
      }
      const type = /amount|price|cost|total|limit/.test(name)
        ? 'decimal'
        : /date|time/.test(name)
          ? 'string'
          : /count|duration|quantity/.test(name)
            ? 'integer'
            : /enabled|sound|visible/.test(name)
              ? 'boolean'
              : 'string'
      existing.fields.push({ name, type, note: 'Confirmed input', referenceTo: null })
    }
    keys.set(key, existing)
  }
  return Array.from(keys.values())
}

function exampleValueFor(field: ProposedField): string | number | boolean {
  switch (field.type) {
    case 'decimal':
    case 'integer':
      return 0
    case 'boolean':
      return false
    case 'date':
      return '2026-01-01'
    case 'time':
      return '12:00'
    case 'timestamp':
      return '2026-01-01T12:00:00.000Z'
    default:
      return field.type
  }
}

export function buildLocalStorageContent(
  context: ResolvedPrdContext,
  sectionNumber: number,
): string {
  const keys = storageKeyShapes(context)
  const tableRows =
    keys.length > 0
      ? keys
          .map(
            (shape) => `| ${escapeCell(shape.key)} | JSON object | ${escapeCell(shape.purpose)} |`,
          )
          .join('\n')
      : `| appState | JSON object | Persists the confirmed client state for the device. |`
  const primary = keys[0] ?? {
    key: 'appState',
    purpose: 'Persists the confirmed client state for the device.',
    fields: [] as ProposedField[],
  }
  const example: Record<string, string | number | boolean> = {}
  for (const field of primary.fields) {
    example[field.name] = exampleValueFor(field)
  }
  example.lastSaved = '2026-01-01T12:00:00.000Z'
  const shape = JSON.stringify(example, null, 2)
  return [
    `### ${sectionNumber}.1 Storage keys`,
    `${technologyName(context, 'browser-local-storage')} stores serialized strings, operates synchronously, and is limited to the current browser profile. The proposed keys come from the confirmed client-side features.`,
    `| Storage key | Data type | Purpose |\n| --- | --- | --- |\n${tableRows}`,
    `### ${sectionNumber}.2 State shape`,
    `\`\`\`json\n${shape}\n\`\`\``,
    `### ${sectionNumber}.3 Save and restore behaviour`,
    [
      '- Save after a confirmed state change (for example when a record is committed or a setting is applied), not on every render or animation frame.',
      '- Read the stored value when the application starts and restore the confirmed state before the first interactive frame.',
      '- Use explicit defaults when a key is absent, and ignore stored values that do not match the confirmed shape instead of failing the application.',
      '- Write through the confirmed client persistence module so every feature uses the same key and serialization rules.',
    ].join('\n'),
    `### ${sectionNumber}.4 Persistence limitations`,
    [
      '- Browser storage is per device and per browser profile; it is not shared between devices and is cleared when the user clears site data.',
      '- Stored values are not protected by server-side access control, so the document does not treat them as a security boundary.',
      '- Large payloads are not appropriate for this storage capability; confirm a different persistence choice if the confirmed state grows beyond simple records.',
    ].join('\n'),
  ].join('\n\n')
}

export function buildIndexedDbContent(context: ResolvedPrdContext, sectionNumber: number): string {
  const model = buildProposedDataModel(context)
  const rows =
    model.entities.length > 0
      ? model.entities
          .map(
            (entity) =>
              `| ${escapeCell(entity.name)} | ${escapeCell('id')} | ${escapeCell(
                entity.fields
                  .filter((field) => field.name !== 'id')
                  .map((field) => `${field.name}: ${fieldTypeFor(field, 'indexeddb', null)}`)
                  .join(', '),
              )} | ${escapeCell(
                entity.fields
                  .filter((field) => field.referenceTo)
                  .map((field) => field.name)
                  .join(', ') || 'None confirmed',
              )} |`,
          )
          .join('\n')
      : '| No object store proposed | — | No persistable field is confirmed yet | — |'
  return [
    `### ${sectionNumber}.1 Object stores`,
    `${technologyName(context, 'browser-indexeddb')} stores structured records in object stores on the device. Store names and key paths follow the proposed data model.`,
    `| Object store | Key path | Fields | Indexes |\n| --- | --- | --- | --- |\n${rows}`,
    `### ${sectionNumber}.2 Transaction behaviour`,
    [
      '- Open one versioned database and create missing object stores in the upgrade transaction.',
      '- Write related records in a single read/write transaction so a partial update cannot be observed.',
      '- Read through the confirmed indexes instead of scanning every record, and keep the confirmed key path stable across versions.',
    ].join('\n'),
    `### ${sectionNumber}.3 Persistence limitations`,
    [
      '- IndexedDB is asynchronous and device-local; the document does not treat it as a server persistence or security boundary.',
      '- Confirm schema versioning and data migration rules before the first release.',
    ].join('\n'),
  ].join('\n\n')
}

export function buildLocalDatabaseContent(
  context: ResolvedPrdContext,
  sectionNumber: number,
): string {
  const model = buildProposedDataModel(context)
  const dialectId =
    context.capabilities.persistence.find((item) => item.kind === 'native-local-database')
      ?.technology?.technologyId ?? 'sqlite-local'
  const tables =
    model.entities.length > 0
      ? model.entities.map((entity) => entityTable(entity, 'sql', dialectId)).join('\n\n')
      : 'No table is proposed: the confirmed features do not describe persistable records yet.'
  return [
    `### ${sectionNumber}.1 Local tables`,
    `${technologyName(context, 'native-local-database')} keeps the confirmed records in a database on the device. The proposed tables follow the confirmed feature data.`,
    tables,
    `### ${sectionNumber}.2 Relationship and ownership rules`,
    model.entities
      .flatMap((entity) => entity.relationships)
      .map((relationship) => `- ${relationship}`)
      .join('\n') || '- No relationship is confirmed between the local tables yet.',
    `### ${sectionNumber}.3 Local database limitations`,
    [
      '- The database lives on the device; it is not synchronized with a server unless a confirmed integration says so.',
      '- Confirm initialization defaults and invalid-data handling before the first release.',
    ].join('\n'),
  ].join('\n\n')
}

export function buildApiContractsContent(
  context: ResolvedPrdContext,
  sectionNumber: number,
): string {
  const integrations = context.capabilities.integrations
  const blocks = integrations.map((integration, index) => {
    const prefix = `${sectionNumber}.${index + 1}`
    return [
      `### ${prefix} ${integration.technologyName}`,
      `**Purpose:** ${integration.description || `Confirmed integration for ${context.projectName}.`}`,
      integration.rationale
        ? `**Confirmed rationale:** ${integration.rationale.replace(/[.!?]+$/, '')}.`
        : '',
      integration.description &&
      /api|http|rest|graphql/i.test(`${integration.description} ${integration.technologyName}`)
        ? '**Known operation:** the confirmed selection names an HTTP-style API; the exact endpoint and method are not recorded yet.'
        : '**Known operation:** the exact endpoint or SDK operation is not recorded in the confirmed planning artifacts.',
      '**Input and output data:** unresolved — mark the request and response shape as proposed until the integration contract is confirmed.',
      '**Error handling:** unresolved — confirm timeout, retry, and user-facing failure behavior with the integration contract.',
      '**Authentication:** only required when the confirmed integration contract requires it; no credential is assumed here.',
    ]
      .filter(Boolean)
      .join('\n\n')
  })
  if (context.capabilities.fileStorage) {
    blocks.push(
      [
        `### ${sectionNumber}.${integrations.length + 1} ${context.capabilities.fileStorage.technologyName}`,
        '**Purpose:** confirmed external file storage.',
        '**Input and output data:** unresolved — confirm accepted content types, size limits, and returned file references.',
        '**Error handling:** unresolved — confirm partial upload and retry behavior.',
        '**Authentication:** follows the confirmed storage provider contract; no credential is assumed here.',
      ].join('\n\n'),
    )
  }
  return [
    ...blocks,
    `### ${sectionNumber}.${blocks.length + 1} Integration behaviour`,
    [
      '- Show a loading state while a confirmed integration request is in flight.',
      '- Keep the user-facing error explicit when the integration fails, and do not fabricate a successful result.',
      '- Transform integration responses into the confirmed data model before the product reads them.',
      '- No proprietary backend or database is introduced by this section; only the confirmed external service is described.',
    ].join('\n'),
  ].join('\n\n')
}

export function buildMockStateContent(context: ResolvedPrdContext, sectionNumber: number): string {
  const specs = buildFeatureSpecifications(context)
  const stateRows = specs
    .filter((spec) => spec.children.length > 0)
    .map(
      (spec) =>
        `| ${escapeCell(spec.node.title)} | ${escapeCell(
          spec.children.map((child) => child.title).join(', '),
        )} | In-memory mock state used by the frontend prototype |`,
    )
    .join('\n')
  return [
    `### ${sectionNumber}.1 Mock state shapes`,
    'The confirmed scope has no persistence capability, so this section describes mock client state only. It does not imply production persistence, shared storage, or server security.',
    `| Feature | State fields | Purpose |\n| --- | --- | --- |\n${
      stateRows ||
      '| No feature state | No field is confirmed | Confirm the prototype state before implementation |'
    }`,
    `### ${sectionNumber}.2 Behaviour`,
    [
      '- Seed the mock state from confirmed sample data and replace it with the confirmed integration or storage contract when one is selected.',
      '- Reset mock state on reload unless a persistence capability is confirmed later.',
    ].join('\n'),
  ].join('\n\n')
}
