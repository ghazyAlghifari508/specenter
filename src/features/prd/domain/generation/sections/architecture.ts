import type { ResolvedPrdContext, ResolvedSelection } from '../project-context'

/**
 * Architecture: how the confirmed components interact. Technologies are not
 * merely listed here — each component states its responsibility in this project,
 * and no server, database or authentication layer is added unless it is
 * confirmed by the structured planning data.
 */

function safeDiagramLabel(value: string): string {
  return (
    value
      .replace(/[\r\n"<>[\]{}|\\`]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 52) || 'Confirmed component'
  )
}

function slugifyDirectory(value: string): string {
  return (
    value
      .toLocaleLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'feature'
  )
}

function implementationScopeParagraph(context: ResolvedPrdContext): string {
  const capabilities = context.capabilities
  const client = context.selections.find((selection) =>
    ['frontend', 'mobile-framework', 'framework'].includes(selection.categoryId),
  )
  const platformLabel =
    capabilities.platform === 'web'
      ? 'browser-based client'
      : capabilities.platform === 'mobile'
        ? 'mobile client'
        : capabilities.platform === 'cross-platform'
          ? 'cross-platform client'
          : 'client whose target platform is not confirmed'
  const statements = [
    `The product is delivered through a ${platformLabel}${client ? ` built with ${client.technologyName}` : ''}.`,
  ]

  if (capabilities.serverApplication) {
    statements.push(
      'A confirmed server-side application layer owns request handling and the business rules that must not run in the client.',
    )
  } else if (capabilities.managedBackend) {
    statements.push(
      `${capabilities.managedBackend.technologyName} provides the confirmed managed backend capability; no custom server application is part of the scope.`,
    )
  } else {
    statements.push(
      'No server-side application layer is confirmed, so product logic, validation, and state handling stay in the client.',
    )
  }

  if (context.capabilities.persistence.length > 0) {
    statements.push(
      `Data is stored through the confirmed persistence capability: ${context.capabilities.persistence
        .map((item) => item.technology?.technologyName ?? item.kind.replace(/-/g, ' '))
        .join(', ')}.`,
    )
  } else {
    statements.push(
      'No persistence capability is confirmed; the document therefore describes no storage layer.',
    )
  }

  if (context.capabilities.authentication) {
    statements.push(
      'An account boundary is confirmed and must be enforced wherever confirmed data is read or written.',
    )
  }
  if (context.capabilities.integrations.length > 0) {
    statements.push(
      `External integration is limited to the confirmed services: ${context.capabilities.integrations
        .map((item) => item.technologyName)
        .join(', ')}.`,
    )
  }
  return statements.join(' ')
}

function selectionForCategory(
  context: ResolvedPrdContext,
  categoryIds: readonly string[],
): ResolvedSelection | null {
  return context.selections.find((selection) => categoryIds.includes(selection.categoryId)) ?? null
}

function componentLines(context: ResolvedPrdContext): string[] {
  const capabilities = context.capabilities
  const lines: string[] = []
  const client = selectionForCategory(context, ['frontend', 'mobile-framework', 'framework'])
  if (client) {
    lines.push(
      `- **Client application — ${client.technologyName}:** presents the confirmed feature areas and owns the interaction state described in Core Features.`,
    )
  } else if (capabilities.clientRendering) {
    lines.push(
      '- **Client application:** presents the confirmed feature areas; the client technology selection is still pending.',
    )
  }
  const framework = selectionForCategory(context, ['framework'])
  if (framework && framework.technologyId !== client?.technologyId) {
    lines.push(
      `- **Application framework — ${framework.technologyName}:** provides routing and the application rendering model for the confirmed surfaces.`,
    )
  }
  if (capabilities.serverApplication) {
    const backend =
      selectionForCategory(context, ['backend-framework']) ??
      selectionForCategory(context, ['backend-runtime'])
    lines.push(
      `- **Server application — ${backend?.technologyName ?? 'confirmed backend'}:** receives application requests and enforces the confirmed business rules before anything is persisted.`,
    )
  }
  if (capabilities.managedBackend) {
    lines.push(
      `- **Managed backend — ${capabilities.managedBackend.technologyName}:** provides the confirmed managed services; their contract still has to be confirmed for each product capability.`,
    )
  }
  for (const persistence of capabilities.persistence) {
    lines.push(
      `- **${persistence.scope === 'server' ? 'Server persistence' : 'Device persistence'} — ${
        persistence.technology?.technologyName ?? persistence.kind.replace(/-/g, ' ')
      }:** ${persistence.scope === 'server' ? 'stores confirmed application records' : 'keeps confirmed state available on the client device'}. ${
        persistence.basis ? `Confirmed basis: ${persistence.basis.replace(/[.!?]+$/, '')}.` : ''
      }`,
    )
  }
  if (capabilities.authentication) {
    const auth = selectionForCategory(context, ['authentication'])
    lines.push(
      `- **Account boundary${auth ? ` — ${auth.technologyName}` : ''}:** scopes confirmed product data to its owner. ${
        auth
          ? 'Credential handling stays with the selected provider.'
          : 'The sign-in mechanism has not been selected yet, so credential handling must not be implemented ad hoc.'
      }`,
    )
  }
  for (const integration of capabilities.integrations) {
    lines.push(
      `- **External service — ${integration.technologyName}:** serves the confirmed integration purpose (${integration.description || 'contract to be confirmed'}).`,
    )
  }
  if (capabilities.fileStorage) {
    lines.push(
      `- **File storage — ${capabilities.fileStorage.technologyName}:** stores confirmed uploads outside the application database.`,
    )
  }
  if (capabilities.deployment) {
    lines.push(
      `- **Delivery — ${capabilities.deployment.technologyName}:** runs the confirmed application in its target environment.`,
    )
  } else {
    lines.push(
      '- **Delivery:** deployment is not confirmed yet; hosting remains an open decision rather than an assumed default.',
    )
  }
  return lines
}

function architectureDiagram(context: ResolvedPrdContext): string {
  const capabilities = context.capabilities
  const client = selectionForCategory(context, ['frontend', 'mobile-framework', 'framework'])
  const server =
    selectionForCategory(context, ['backend-framework']) ??
    selectionForCategory(context, ['backend-runtime'])
  const lines = ['flowchart LR', '  user([User])']
  if (!client && !capabilities.clientRendering) {
    lines.push(
      '  user --> pending["Architecture awaits a confirmed platform and technology selection"]',
    )
    return lines.join('\n')
  }
  lines.push(
    `  user --> client["${safeDiagramLabel(client ? `${client.categoryName}: ${client.technologyName}` : 'Client application')}"]`,
  )
  if (capabilities.serverApplication) {
    lines.push(
      `  client --> api["${safeDiagramLabel(server ? `${server.categoryName}: ${server.technologyName}` : 'Server application')}"]`,
      '  api --> rules["Confirmed business rules"]',
    )
  }
  const serverPersistence = capabilities.persistence.filter((item) => item.scope === 'server')
  const devicePersistence = capabilities.persistence.filter((item) => item.scope === 'device')
  for (const persistence of serverPersistence) {
    const source = capabilities.serverApplication ? 'api' : 'client'
    lines.push(
      `  ${source} --> store${serverPersistence.indexOf(persistence) + 1}["${safeDiagramLabel(
        `Persistence: ${persistence.technology?.technologyName ?? persistence.kind.replace(/-/g, ' ')}`,
      )}"]`,
    )
  }
  for (const persistence of devicePersistence) {
    lines.push(
      `  client --> device${devicePersistence.indexOf(persistence) + 1}["${safeDiagramLabel(
        `Device storage: ${persistence.technology?.technologyName ?? persistence.kind.replace(/-/g, ' ')}`,
      )}"]`,
    )
  }
  if (capabilities.managedBackend) {
    const source = capabilities.serverApplication ? 'api' : 'client'
    lines.push(
      `  ${source} --> managed["${safeDiagramLabel(`Managed backend: ${capabilities.managedBackend.technologyName}`)}"]`,
    )
  }
  for (const integration of capabilities.integrations) {
    const source = capabilities.serverApplication ? 'api' : 'client'
    lines.push(
      `  ${source} --> external${capabilities.integrations.indexOf(integration) + 1}["${safeDiagramLabel(
        `External service: ${integration.technologyName}`,
      )}"]`,
    )
  }
  return lines.join('\n')
}

function folderStructure(context: ResolvedPrdContext): string {
  const categories = new Set(context.selections.map((selection) => selection.categoryId))
  const technologyIds = new Set(
    context.selections.map((selection) => selection.technologyId.toLocaleLowerCase()),
  )
  const directories = [
    ...new Set(context.features.map((feature) => slugifyDirectory(feature.title))),
  ]
  if (directories.length === 0) {
    return 'Confirm the target platform and framework before proposing source directories.'
  }
  if (categories.has('mobile-framework') || technologyIds.has('flutter')) {
    return [
      'lib/',
      '├── features/',
      ...directories.flatMap((directory, index) => [
        `${index === directories.length - 1 ? '│   └── ' : '│   ├── '}${directory}/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}├── data/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}├── domain/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}└── presentation/`,
      ]),
      '└── shared/',
    ].join('\n')
  }
  if (categories.has('backend-framework') || categories.has('backend-runtime')) {
    return [
      'src/',
      '├── api/',
      '│   ├── routes/',
      '│   └── schemas/',
      '├── features/',
      ...directories.flatMap((directory, index) => [
        `${index === directories.length - 1 ? '│   └── ' : '│   ├── '}${directory}/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}├── models/`,
        `│   ${index === directories.length - 1 ? '    ' : '│   '}└── services/`,
      ]),
      '└── shared/',
    ].join('\n')
  }
  return [
    'src/',
    '├── app/',
    '├── components/',
    '│   └── ui/',
    '├── features/',
    ...directories.flatMap((directory, index) => [
      `${index === directories.length - 1 ? '│   └── ' : '│   ├── '}${directory}/`,
      `│   ${index === directories.length - 1 ? '    ' : '│   '}├── components/`,
      `│   ${index === directories.length - 1 ? '    ' : '│   '}├── domain/`,
      `│   ${index === directories.length - 1 ? '    ' : '│   '}└── services/`,
    ]),
    '├── lib/',
    '└── types/',
  ].join('\n')
}

export function buildArchitectureContent(
  context: ResolvedPrdContext,
  sectionNumber: number,
): string {
  const scripts = context.selections
  const components = componentLines(context)
  const scriptsNote =
    scripts.length === 0
      ? 'No technology has been confirmed yet, so the architecture can only describe the confirmed responsibilities.'
      : ''
  return [
    `### ${sectionNumber}.1 Implementation scope`,
    [implementationScopeParagraph(context), scriptsNote].filter(Boolean).join(' '),
    `### ${sectionNumber}.2 Component responsibilities`,
    components.join('\n'),
    `### ${sectionNumber}.3 Architecture diagram`,
    '```mermaid',
    architectureDiagram(context),
    '```',
    `### ${sectionNumber}.4 Proposed source structure`,
    'Suggested structure based on the confirmed platform and framework. These directories are a planning proposal, not a claim about an existing codebase.',
    '```text',
    folderStructure(context),
    '```',
  ].join('\n\n')
}
