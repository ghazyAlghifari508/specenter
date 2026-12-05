import {
  type FeaturePriority,
  type FeatureHierarchyNode,
  type InitialPrdHandoff,
  type PrdFeatureTraceability,
  type PrdSectionSeed,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  type GenerateInitialPrdRequest,
  PrdGenerationError,
  type PrdGenerationService,
} from '@/services/prd-generation'
import { resolveTechnology } from '@/features/tech-stack/content/technology-catalog'
import type { ProjectRecord } from '@/schemas/project'

function formatPriorityLabel(priority: FeaturePriority | null): string {
  switch (priority) {
    case 'must-have':
      return 'Must have'
    case 'should-have':
      return 'Should have'
    case 'optional':
      return 'Optional'
    default:
      return 'Undecided'
  }
}

function safeDiagramLabel(value: string): string {
  return (
    value
      .replace(/[\r\n"<>[\]{}|\\]/g, ' ')
      .trim()
      .slice(0, 48) || 'Confirmed feature'
  )
}

interface SelectedTechnology {
  categoryId: string
  categoryName: string
  technologyId: string
  technologyName: string
  rationale: string
}

function getSelectedTechnologies(project: ProjectRecord): SelectedTechnology[] {
  const draft = project.techStackDraft
  if (!draft) return []
  const categoryNames = new Map(draft.categories.map((category) => [category.id, category.name]))
  return draft.selections.flatMap((selection) => {
    if (!selection.technologyId) return []
    const technology = resolveTechnology(selection.technologyId, draft.customTechnologies)
    return [
      {
        categoryId: selection.categoryId,
        categoryName: categoryNames.get(selection.categoryId) ?? selection.categoryId,
        technologyId: selection.technologyId,
        technologyName:
          technology?.name ?? selection.customContext?.trim() ?? selection.technologyId,
        rationale: selection.rationale.trim(),
      },
    ]
  })
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function buildArchitectureDiagram(project: ProjectRecord): string {
  const selected = getSelectedTechnologies(project)
  const byCategory = new Map(selected.map((item) => [item.categoryId, item]))
  const client = byCategory.get('frontend') ?? byCategory.get('mobile-framework')
  const framework = byCategory.get('framework')
  const backend =
    byCategory.get('backend-framework') ??
    byCategory.get('backend-runtime') ??
    byCategory.get('backend-service')
  const database = byCategory.get('database')
  const localStorage = byCategory.get('local-storage')
  const deployment = byCategory.get('deployment')
  const architectureItems = [client, framework, backend, database, localStorage, deployment].filter(
    (item): item is SelectedTechnology => Boolean(item),
  )

  if (architectureItems.length === 0) {
    return 'flowchart LR\n  user([User]) --> pending["Architecture awaits confirmed technology selections"]'
  }

  const labelFor = (item: SelectedTechnology) =>
    safeDiagramLabel(`${item.categoryName}: ${item.technologyName}`)
  const lines = ['flowchart LR', '  user([User])']
  const app = client ?? framework ?? backend
  if (app) {
    lines.push(`  user --> app["${labelFor(app)}"]`)
  }
  if (client && framework && client !== framework) {
    lines.push(`  app --> framework["${labelFor(framework)}"]`)
  }
  const applicationNode = client && framework ? 'framework' : 'app'
  if (backend && backend !== app && backend !== framework) {
    lines.push(`  ${applicationNode} --> backend["${labelFor(backend)}"]`)
  }
  const serviceNode =
    backend && backend !== app && backend !== framework ? 'backend' : applicationNode
  if (database) {
    lines.push(`  ${serviceNode} --> database["${labelFor(database)}"]`)
  }
  if (localStorage) {
    lines.push(`  ${client ? 'app' : applicationNode} --> local["${labelFor(localStorage)}"]`)
  }
  if (deployment) {
    lines.push(`  ${backend ? 'backend' : applicationNode} -.-> deploy["${labelFor(deployment)}"]`)
  }
  return lines.join('\n')
}

function buildStackTable(project: ProjectRecord): string {
  const draft = project.techStackDraft
  const selected = getSelectedTechnologies(project)
  if (selected.length === 0) {
    return 'No technology selections are confirmed. Choose the target platform and stack before finalizing architecture decisions.'
  }
  const rows = selected.map(
    (item) =>
      `| ${escapeMarkdownCell(item.categoryName)} | ${escapeMarkdownCell(item.technologyName)} | ${escapeMarkdownCell(item.rationale || 'Purpose needs confirmation from project requirements.')} |`,
  )
  const unconfirmed = draft?.selections
    .filter((item) => !item.technologyId)
    .map(
      (item) =>
        draft.categories.find((category) => category.id === item.categoryId)?.name ??
        item.categoryId,
    )
  const pendingNote =
    unconfirmed && unconfirmed.length > 0
      ? `\n\nUnconfirmed stack choices: ${unconfirmed.join(', ')}.`
      : ''
  return `| Layer | Confirmed technology | Purpose |\n| --- | --- | --- |\n${rows.join('\n')}${pendingNote}`
}

function buildSuggestedFolderStructure(project: ProjectRecord): string {
  const selected = getSelectedTechnologies(project)
  const technologyIds = new Set(selected.map((item) => item.technologyId.toLocaleLowerCase()))
  const categories = new Set(selected.map((item) => item.categoryId))
  if (technologyIds.has('flutter') || categories.has('mobile-framework')) {
    return 'lib/\n  features/\n    <feature-area>/\n      data/\n      domain/\n      presentation/\n  shared/\n    widgets/\n    utilities/'
  }
  if (technologyIds.has('fastapi') || technologyIds.has('python') || technologyIds.has('django')) {
    return 'app/\n  api/\n    routes/\n    schemas/\n  features/\n    <feature-area>/\n      models/\n      services/\n  shared/'
  }
  if (technologyIds.has('nextjs')) {
    return 'src/\n  app/\n  features/\n    <feature-area>/\n      components/\n      domain/\n      services/\n  shared/'
  }
  if (categories.has('frontend') || categories.has('framework')) {
    return 'src/\n  features/\n    <feature-area>/\n      components/\n      domain/\n      services/\n  shared/\n    components/\n    utilities/'
  }
  if (categories.has('backend-framework') || categories.has('backend-runtime')) {
    return 'src/\n  api/\n    routes/\n    schemas/\n  features/\n    <feature-area>/\n      domain/\n      services/\n  shared/'
  }
  return 'Confirm the target platform and framework before proposing source directories.'
}

function buildFeatureJourney(
  projectName: string,
  feature: FeatureHierarchyNode,
  module: FeatureHierarchyNode | undefined,
  nodes: readonly FeatureHierarchyNode[],
): string {
  const children = getEntityFieldCandidates(feature, nodes).slice(0, 5)
  const lines = ['flowchart TD', `  start(["${safeDiagramLabel(`Open ${projectName}`)}"])`]
  const moduleLabel = module?.title
    ? `Open feature area: ${module.title}`
    : 'Open confirmed feature'
  lines.push(`  start --> area["${safeDiagramLabel(moduleLabel)}"]`)
  lines.push(`  area --> capability["${safeDiagramLabel(feature.title)}"]`)
  children.forEach((child, index) => {
    lines.push(
      `  ${index === 0 ? 'capability' : `step${index}`} --> step${index + 1}["${safeDiagramLabel(child)}"]`,
    )
  })
  return lines.join('\n')
}

function dataEntityCandidate(feature: FeatureHierarchyNode): string | null {
  const title = feature.title.trim()
  const actionMatch = title.match(
    /^(?:add|create|record|manage|edit|update|delete|configure|schedule|book|save|submit)\s+(?:a|an|the)?\s*(.+)$/i,
  )
  const candidate = actionMatch?.[1]?.trim() ?? title
  const normalized = candidate
    .replace(/\b(existing|new|daily|monthly|weekly|personal|financial)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!normalized) return null
  if (
    /^(?:sign in|log in|logout|sign out|search|browse|filter|view|export|report|summary|overview|dashboard|settings)$/i.test(
      normalized,
    )
  ) {
    return null
  }
  if (actionMatch || feature.title.toLocaleLowerCase() !== normalized.toLocaleLowerCase()) {
    return normalized
  }
  if (
    /^(?:transactions?|categories|budgets?|payments?|orders?|products?|appointments?|bookings?|events?|courses?|lessons?|profiles?|accounts?|subscriptions?|invoices?|inventory|shipments?|reviews?|tickets?)$/i.test(
      normalized,
    )
  ) {
    return normalized
  }
  return null
}

function toMermaidEntity(value: string): string {
  return (
    value
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .toLocaleUpperCase()
      .slice(0, 36) || 'FEATURE_DATA'
  )
}

function toDataFieldName(value: string): string {
  return toMermaidEntity(
    value.replace(/^(?:enter|select|choose|add|set|specify|input|provide|capture|update)\s+/i, ''),
  ).toLocaleLowerCase()
}

function getEntityFieldCandidates(
  feature: FeatureHierarchyNode,
  nodes: readonly FeatureHierarchyNode[],
): string[] {
  return nodes
    .filter((node) => node.kind === 'subfeature' && node.parentId === feature.id)
    .map((node) => node.title.trim())
    .filter(Boolean)
}

function buildDataContractSection(
  project: ProjectRecord,
  projectName: string,
  features: readonly FeatureHierarchyNode[],
  modules: readonly FeatureHierarchyNode[],
  allNodes: readonly FeatureHierarchyNode[],
  markdownFence: string,
): string[] {
  const draft = project.techStackDraft
  const selected = getSelectedTechnologies(project)
  const databaseCategory = draft?.categories.find((category) => category.id === 'database')
  const databaseSelection = selected.find((item) => item.categoryId === 'database')
  const databaseTechnology = databaseSelection
    ? resolveTechnology(databaseSelection.technologyId, draft?.customTechnologies ?? {})
    : null
  const localStorage = selected.find((item) => item.categoryId === 'local-storage')
  const backendService = selected.find((item) => item.categoryId === 'backend-service')
  const databaseDescription = [
    databaseSelection?.technologyId,
    databaseTechnology?.name,
    databaseTechnology?.shortDescription,
    databaseTechnology?.customContext,
    databaseSelection?.rationale,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase()
  const databaseKind = databaseSelection
    ? /mongo|document|nosql|firestore|dynamodb|couch|cosmos/.test(databaseDescription)
      ? 'document'
      : /postgres|mysql|sqlite|maria|relational|sql/.test(databaseDescription)
        ? 'relational'
        : 'unknown'
    : databaseCategory
      ? 'unknown'
      : draft && draft.categories.length > 0
        ? 'none'
        : 'unknown'

  const moduleById = new Map(modules.map((module) => [module.id, module]))
  const entityCandidates = features.flatMap((feature) => {
    const title = dataEntityCandidate(feature)
    if (!title) return []
    const module = feature.parentId ? moduleById.get(feature.parentId) : undefined
    return [
      {
        source: feature,
        title,
        moduleTitle: module?.title ?? 'Unassigned feature area',
        fields: getEntityFieldCandidates(feature, allNodes),
      },
    ]
  })
  const entitiesByName = new Map(
    entityCandidates.map((entity) => [toMermaidEntity(entity.title), entity]),
  )
  const modelRows =
    entityCandidates.length > 0
      ? entityCandidates.map((entity) => {
          const sourceTerms =
            entity.fields.length > 0
              ? entity.fields.join(', ')
              : entity.source.description.trim() || 'No data fields are specified in this feature.'
          const relationships = entity.fields.flatMap((field) => {
            const match = field.match(/^(?:select|choose|assign|link)\s+(?:a|an|the)?\s*(.+)$/i)
            const targetName = match?.[1]?.trim()
            if (!targetName) return []
            const normalizedTarget = targetName.toLocaleLowerCase()
            const target =
              entitiesByName.get(toMermaidEntity(targetName)) ??
              entitiesByName.get(toMermaidEntity(`${targetName}s`)) ??
              (normalizedTarget.endsWith('y')
                ? entitiesByName.get(toMermaidEntity(`${targetName.slice(0, -1)}ies`))
                : undefined)
            return target && target.title !== entity.title
              ? [`${entity.title} may reference ${target.title}; confirm cardinality and key rules`]
              : []
          })
          return `| ${escapeMarkdownCell(entity.moduleTitle)} | ${escapeMarkdownCell(entity.source.title)} | ${escapeMarkdownCell(entity.title)} (candidate) | ${escapeMarkdownCell(sourceTerms)} | ${escapeMarkdownCell(relationships.join('; ') || 'No relationship is stated in source terms')} | Types, keys, requiredness, uniqueness, and retention need confirmation |`
        })
      : modules.length > 0
        ? modules.map((module) => {
            const moduleFeatures = features.filter((feature) => feature.parentId === module.id)
            return `| ${escapeMarkdownCell(module.title)} | ${escapeMarkdownCell(moduleFeatures.map((feature) => feature.title).join(', ') || 'No confirmed feature')} | Not specified | No explicit data fields are present in the feature hierarchy | Identify entities and fields from confirmed requirements |`
          })
        : [
            '| Not specified | Not specified | Not specified | No confirmed feature data is available | No relationship is specified | Confirm the domain model before implementation |',
          ]

  if (databaseKind === 'relational') {
    const erd =
      entityCandidates.length > 0
        ? [
            '%% Candidate entities come from confirmed feature names; verify schema details before implementation.',
            'erDiagram',
            ...entityCandidates.map((entity) => {
              const name = toMermaidEntity(entity.title)
              const fields = entity.fields.map((field) => {
                const fieldName = toDataFieldName(field)
                return `    unknown ${fieldName} "Source feature label; type and constraints need confirmation"`
              })
              return [`  ${name} {`, ...fields, '  }'].join('\n')
            }),
          ].join('\n')
        : `flowchart LR\n  features["Confirmed feature areas"] --> schema["Entity and relationship details need confirmation"]\n  schema --> database["${safeDiagramLabel(databaseSelection?.technologyName ?? 'Selected relational database')}"]`
    return [
      '### 7.1 Tables / Collections & Data Contracts',
      '| Feature area | Confirmed capability | Candidate entity | Source data terms | Candidate relationship | Schema decisions to confirm |\n| --- | --- | --- | --- | --- | --- |\n' +
        modelRows.join('\n'),
      'Candidate entities and field labels are derived from the confirmed feature hierarchy. Field types, primary and foreign keys, nullability, uniqueness, relationships, and retention are unresolved unless the source requirements state them.',
      '### 7.2 Entity Relationship Diagram (ERD) / Data Flow Diagram',
      `${markdownFence}mermaid\n${erd}\n${markdownFence}`,
    ]
  }

  if (databaseKind === 'document') {
    const collectionRows =
      entityCandidates.length > 0
        ? entityCandidates
            .map(
              (entity) =>
                `| ${escapeMarkdownCell(`${entity.title} (candidate)`)} | ${escapeMarkdownCell(entity.fields.join(', ') || 'No document fields specified')} | Embedding, references, access patterns, and consistency need confirmation |`,
            )
            .join('\n')
        : '| Not specified | No confirmed document fields are available | Identify collection boundaries and access patterns before implementation |'
    const flowLines = [
      'flowchart LR',
      `  app["${safeDiagramLabel(projectName)}"] --> store["${safeDiagramLabel(databaseSelection?.technologyName ?? 'Selected document database')}"]`,
    ]
    entityCandidates.forEach((entity, index) => {
      const name = `collection${index + 1}`
      flowLines.push(
        `  store --> ${name}["${safeDiagramLabel(`${entity.title} collection (candidate)`)}"]`,
      )
    })
    return [
      '### 7.1 Tables / Collections & Data Contracts',
      '| Candidate collection | Source data terms | Document and access decisions to confirm |\n| --- | --- | --- |\n' +
        collectionRows,
      'Collection candidates use confirmed feature labels. Document fields, embedded versus referenced data, access patterns, ownership, and consistency rules need confirmation; no SQL tables are assumed.',
      '### 7.2 Entity Relationship Diagram (ERD) / Data Flow Diagram',
      `${markdownFence}mermaid\n${flowLines.join('\n')}\n${markdownFence}`,
    ]
  }

  if (databaseKind === 'none') {
    const rows = [
      `| Client state | ${selected.find((item) => ['frontend', 'mobile-framework', 'framework'].includes(item.categoryId))?.technologyName ?? 'No client technology selected'} | Confirmed feature hierarchy only; persisted state shape is not specified |`,
      `| External API or managed service | ${backendService?.technologyName ?? 'No service selected'} | Request and response structures, authentication, and ownership are not specified |`,
      `| Local device storage | ${localStorage?.technologyName ?? 'Not selected'} | ${localStorage?.rationale || 'No local persistence requirement is confirmed'} |`,
      '| Browser storage | Not selected | Decide whether session or persistent browser storage is required before implementation |',
    ]
    const flowLines = ['flowchart LR', '  user([User])']
    const client = selected.find((item) =>
      ['frontend', 'mobile-framework', 'framework'].includes(item.categoryId),
    )
    if (client) flowLines.push(`  user --> client["${safeDiagramLabel(client.technologyName)}"]`)
    const dataSourceNode = client ? 'client' : 'user'
    if (backendService)
      flowLines.push(
        `  ${dataSourceNode} --> service["${safeDiagramLabel(backendService.technologyName)}"]`,
      )
    if (localStorage)
      flowLines.push(
        `  ${dataSourceNode} --> local["${safeDiagramLabel(localStorage.technologyName)}"]`,
      )
    if (!client && !backendService && !localStorage) {
      flowLines.push('  user --> pending["Data flow awaits confirmed architecture"]')
    }
    return [
      '### 7.1 Data Contracts & Client Storage',
      '| Boundary | Confirmed selection | Contract or state details |\n| --- | --- | --- |\n' +
        rows.join('\n'),
      'No separate database category is confirmed in the stack. A selected managed service may provide its own persistence, so confirm that service contract instead of assuming a database architecture.',
      '### 7.2 Data Flow Diagram',
      `${markdownFence}mermaid\n${flowLines.join('\n')}\n${markdownFence}`,
    ]
  }

  return [
    '### 7.1 Tables / Collections & Data Contracts',
    '| Persistence choice | Confirmed selection | Current data detail | Next decision |\n| --- | --- | --- | --- |\n' +
      `| Database | ${escapeMarkdownCell(databaseSelection?.technologyName ?? 'Not confirmed')} | ${escapeMarkdownCell(modules.map((module) => module.title).join(', ') || 'No confirmed feature areas')} | Confirm whether storage is relational, document-based, local, or external before defining entities and contracts |`,
    'The project context does not confirm a persistence architecture. No database entities or services are assumed.',
    '### 7.2 Entity Relationship Diagram (ERD) / Data Flow Diagram',
    `${markdownFence}mermaid\nflowchart LR\n  features["Confirmed feature areas"] --> pending["Data architecture awaits confirmation"]\n${markdownFence}`,
  ]
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new PrdGenerationError('cancelled', 'PRD generation cancelled.'))
      : Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new PrdGenerationError('cancelled', 'PRD generation cancelled.'))
      return
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    function onAbort() {
      clearTimeout(timer)
      reject(new PrdGenerationError('cancelled', 'PRD generation cancelled.'))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function createMockPrdGenerationService(): PrdGenerationService {
  return {
    async generateInitialPrd(request: GenerateInitialPrdRequest): Promise<InitialPrdHandoff> {
      const delayMs = request.delayMs ?? 900
      await waitWithAbort(delayMs, request.signal)

      if (request.signal?.aborted) {
        throw new PrdGenerationError('cancelled', 'PRD generation cancelled.')
      }

      if (request.simulateOutcome === 'failed') {
        throw new PrdGenerationError(
          'failed',
          "Couldn't generate your PRD. Review your feature structure and try again.",
        )
      }

      if (request.simulateOutcome === 'network-interrupted') {
        throw new PrdGenerationError(
          'network-interrupted',
          'Connection interrupted while generating your PRD. Your hierarchy changes remain saved.',
        )
      }

      if (request.simulateOutcome === 'insufficient-usage') {
        const isFreePlan = (request.planTier ?? 'free').toLowerCase() === 'free'
        throw new PrdGenerationError(
          'insufficient-usage',
          isFreePlan
            ? 'Not enough AI usage remaining on your Free plan to generate the initial PRD.'
            : 'Usage limit reached for this billing window. Retry later or check your workspace usage status.',
          isFreePlan,
        )
      }

      const nodes = request.canvasState.nodes
      const rootNode = nodes.find((node) => node.kind === 'project')
      const projectName = rootNode?.title.trim() || request.project.name
      const projectSummary =
        rootNode?.description.trim() ||
        request.project.description ||
        `${projectName} product specification structured from the approved feature hierarchy.`

      const modules = nodes
        .filter((node) => node.kind === 'module')
        .sort((a, b) => a.order - b.order)
      const features = nodes
        .filter((node) => node.kind === 'feature')
        .sort((a, b) => a.order - b.order)
      const subfeatures = nodes
        .filter((node) => node.kind === 'subfeature')
        .sort((a, b) => a.order - b.order)

      const discovery = request.project.confirmedDiscovery
      const stackSelections = request.project.techStackDraft?.selections ?? []
      const operationId = `prd_op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

      const moduleMarkdown = modules.map((mod) => {
        const modFeatures = features.filter((f) => f.parentId === mod.id)
        const featureLines = modFeatures.map((feat) => {
          const children = subfeatures.filter((s) => s.parentId === feat.id)
          const childSuffix =
            children.length > 0 ? ` (${children.map((c) => c.title).join(', ')})` : ''
          const description = feat.description.trim() || 'Details need confirmation.'
          return `- **${feat.title}** (${formatPriorityLabel(feat.priority)}): ${description}${childSuffix}`
        })
        return [
          `### ${mod.title}`,
          mod.description.trim() || 'Module scope follows the confirmed feature list.',
          featureLines.length > 0
            ? featureLines.join('\n')
            : '- No features are confirmed for this module yet.',
        ].join('\n')
      })

      const stackSummary = buildStackTable(request.project)

      const discoveryHighlights =
        discovery?.items
          ?.filter((item) => item.displayValue.trim().length > 0)
          .slice(0, 4)
          .map((item) => `- **${item.sectionTitle}**: ${item.displayValue}`)
          .join('\n') ?? ''

      const discoveryConstraints =
        discovery?.items
          ?.filter((item) =>
            /constraint|integrat|privacy|security|performance|platform|device/i.test(
              `${item.sectionTitle} ${item.prompt}`,
            ),
          )
          .map((item) => item.displayValue.trim())
          .filter(Boolean) ?? []
      const integrationHints = discoveryConstraints.filter((value) =>
        /integrat|payment|email|sms|map|calendar|oauth|api|stripe|midtrans/i.test(value),
      )
      const keyFeatures =
        features.length > 0
          ? features
              .map(
                (feature) =>
                  `#### ${feature.title}\n\n**Priority:** ${formatPriorityLabel(feature.priority)}\n\n${feature.description.trim() || 'Specific behavior and validation details are not confirmed yet.'}`,
              )
              .join('\n\n')
          : '- No feature behavior has been confirmed yet.'
      const allFeatureIds = features.map((feature) => feature.id)
      const markdownFence = '```'
      const getSubfeatures = (featureId: string) =>
        subfeatures.filter((subfeature) => subfeature.parentId === featureId)
      const primaryFeature =
        features.find(
          (feature) =>
            getSubfeatures(feature.id).length > 0 ||
            /^(add|create|record|manage|schedule|book|submit|configure)\b/i.test(feature.title),
        ) ?? features[0]
      const secondaryFeature = primaryFeature
        ? (features.find(
            (feature) => feature.id !== primaryFeature.id && getSubfeatures(feature.id).length > 0,
          ) ?? features.find((feature) => feature.id !== primaryFeature.id))
        : undefined
      const moduleForFeature = (feature?: FeatureHierarchyNode) =>
        feature?.parentId ? modules.find((module) => module.id === feature.parentId) : undefined
      const primaryFlow = primaryFeature
        ? buildFeatureJourney(projectName, primaryFeature, moduleForFeature(primaryFeature), nodes)
        : `flowchart TD\n  start(["Open ${safeDiagramLabel(projectName)}"]) --> pending["No confirmed feature journey is available"]`
      const secondaryFlow = secondaryFeature
        ? buildFeatureJourney(
            projectName,
            secondaryFeature,
            moduleForFeature(secondaryFeature),
            nodes,
          )
        : ''
      const targetUsers = discovery?.items
        ?.filter((item) =>
          /target user|audience|actor|user role|customer|user group/i.test(
            `${item.sectionTitle} ${item.prompt}`,
          ),
        )
        .map((item) => item.displayValue.trim())
        .filter(Boolean)
        .join('; ')
      const screenList =
        modules.length > 0
          ? modules
              .map((module, index) => {
                const areaFeatures = features.filter((feature) => feature.parentId === module.id)
                const featureTitles = areaFeatures.map((feature) => feature.title)
                const purpose =
                  module.description.trim() ||
                  (featureTitles.length > 0
                    ? `Supports the confirmed capabilities: ${featureTitles.join(', ')}.`
                    : 'The purpose needs confirmation from project requirements.')
                const actions =
                  areaFeatures.length > 0
                    ? areaFeatures.map((feature) => `- ${feature.title}`).join('\n')
                    : '- No feature actions are confirmed for this area.'
                return [
                  `#### 5.3.${index + 1} ${module.title} feature area`,
                  `- Purpose: ${purpose}`,
                  `- Actors: ${targetUsers || 'Not specified in confirmed discovery.'}`,
                  `- Key content: ${featureTitles.join(', ') || 'Not specified.'}`,
                  `- Main actions:\n${actions}`,
                  '- Relevant states: Confirm loading, empty, populated, success, and error states where this feature area uses data.',
                  `- Related requirements: ${featureTitles.join(', ') || 'None confirmed.'}`,
                ].join('\n\n')
              })
              .join('\n\n')
          : '- No feature area is confirmed, so product surfaces cannot yet be derived.'
      const architectureDiagram = buildArchitectureDiagram(request.project)
      const folderStructure = buildSuggestedFolderStructure(request.project)
      const dataContractSection = buildDataContractSection(
        request.project,
        projectName,
        features,
        modules,
        nodes,
        markdownFence,
      )

      const sections: PrdSectionSeed[] = [
        {
          id: 'sec_overview',
          heading: '1. Overview',
          content: [
            '### 1.1 Background',
            discovery?.analysisSummary || projectSummary,
            '### 1.2 Product Description',
            `${projectName} supports the project outcome described in confirmed discovery. ${discovery?.ideaText?.trim() || request.project.description || 'The intended workflow should be confirmed with project stakeholders.'}`,
            '### 1.3 Target Users',
            discoveryHighlights ||
              'Target-user roles have not been specified in the confirmed project inputs.',
            '### 1.4 Value Proposition',
            discovery?.items?.find((item) =>
              /outcome|value|benefit|problem/i.test(`${item.sectionTitle} ${item.prompt}`),
            )?.displayValue ||
              'The expected user benefit has not been stated explicitly; confirm it before implementation.',
          ].join('\n\n'),
          featureIds: rootNode ? [rootNode.id] : [],
        },
        {
          id: 'sec_goals',
          heading: '2. Goals & Success Metrics',
          content: [
            '### 2.1 Business & Product Goals',
            discovery?.analysisSummary || projectSummary,
            '### 2.2 Success Metrics (KPI)',
            discoveryConstraints.some((value) => /metric|success|target|kpi/i.test(value))
              ? discoveryConstraints
                  .filter((value) => /metric|success|target|kpi/i.test(value))
                  .map((value) => `- ${value}`)
                  .join('\n')
              : '- No measurable success targets are confirmed yet. Define a baseline, target, and measurement window with stakeholders.',
          ].join('\n\n'),
          featureIds: [],
        },
        {
          id: 'sec_requirements',
          heading: '3. Requirements',
          content: [
            '### 3.1 Functional Requirements',
            keyFeatures,
            '### 3.2 Non-Functional Requirements',
            discoveryConstraints
              .filter((value) =>
                /privacy|security|performance|accessib|reliab|scale|availability/i.test(value),
              )
              .map((value) => `- ${value}`)
              .join('\n') ||
              '- No measurable non-functional targets are confirmed. Define privacy, security, performance, and accessibility targets before release.',
            '### 3.3 Third-Party Integrations',
            integrationHints.length > 0
              ? integrationHints.map((value) => `- ${value}`).join('\n')
              : '- No third-party integration is confirmed in the current project context.',
          ].join('\n\n'),
          featureIds: allFeatureIds,
        },
        {
          id: 'sec_core_features',
          heading: '4. Core Features',
          content:
            moduleMarkdown.length > 0
              ? moduleMarkdown.join('\n\n')
              : 'No feature modules are confirmed yet.',
          featureIds: allFeatureIds,
        },
        {
          id: 'sec_user_flow',
          heading: '5. User Flow',
          content: [
            '### 5.1 Primary Flow',
            primaryFeature
              ? `This flow shows the confirmed **${primaryFeature.title}** feature and its listed child steps. Outcomes and validation rules not represented in the feature hierarchy still need product confirmation.`
              : 'A primary user flow cannot be derived until at least one feature is confirmed.',
            `${markdownFence}mermaid\n${primaryFlow}\n${markdownFence}`,
            '### 5.2 Secondary Flow',
            secondaryFeature
              ? `This secondary flow is grounded in the confirmed **${secondaryFeature.title}** capability and its listed child steps.`
              : 'No distinct secondary journey is specified in the confirmed feature hierarchy.',
            ...(secondaryFeature
              ? [`${markdownFence}mermaid\n${secondaryFlow}\n${markdownFence}`]
              : []),
            '### 5.3 Pages & Screens',
            screenList,
          ].join('\n\n'),
          featureIds: allFeatureIds,
        },
        {
          id: 'sec_architecture',
          heading: '6. Architecture & Tech Stack',
          content: [
            '### 6.1 High-Level Architecture',
            stackSelections.some((selection) => selection.technologyId)
              ? 'The diagram contains only technologies selected in the confirmed stack. Missing layers remain unassumed.'
              : 'No stack layer is confirmed yet; the diagram is a reminder to confirm architecture before implementation.',
            `${markdownFence}mermaid\n${architectureDiagram}\n${markdownFence}`,
            '### 6.2 Tech Stack',
            stackSummary,
            '### 6.3 Folder Structure',
            'Suggested structure based on the confirmed platform and framework. These directories are a planning proposal, not a claim about an existing codebase.',
            `${markdownFence}text\n${folderStructure}\n${markdownFence}`,
          ].join('\n\n'),
          featureIds: [],
        },
        {
          id: 'sec_database',
          heading: '7. Database Schema',
          content: dataContractSection.join('\n\n'),
          featureIds: [],
        },
        {
          id: 'sec_constraints',
          heading: '8. Design & Technical Constraints',
          content: [
            '### 8.1 Design Constraints',
            discoveryConstraints
              .filter((value) =>
                /design|brand|accessib|device|mobile|user experience|ux/i.test(value),
              )
              .map((value) => `- ${value}`)
              .join('\n') ||
              'No explicit visual system or interaction constraints are present in confirmed discovery.',
            '### 8.2 Technical Constraints',
            [
              ...discoveryConstraints
                .filter((value) =>
                  /constraint|platform|deadline|budget|privacy|security|performance/i.test(value),
                )
                .map((value) => `- ${value}`),
              stackSelections.length === 0
                ? '- Technology choices are unconfirmed; no framework, database, or infrastructure is assumed.'
                : null,
            ]
              .filter(Boolean)
              .join('\n') || '- No additional technical constraints are confirmed.',
          ].join('\n\n'),
          featureIds: [],
        },
      ]

      const featureTraceability: PrdFeatureTraceability[] = features.map((feat) => ({
        featureId: feat.id,
        moduleId: feat.parentId,
        title: feat.title,
        priority: feat.priority,
      }))

      return {
        operationId,
        projectId: request.project.id,
        projectName,
        hierarchyRevision: request.canvasState.hierarchyRevision,
        discoveryRevision: request.canvasState.discoveryRevision,
        stackRevision: request.canvasState.stackRevision,
        status: 'ready',
        summary: `${projectName} PRD seeded from ${modules.length} modules and ${features.length} features.`,
        sections,
        featureTraceability,
        generatedAt: new Date().toISOString(),
      }
    },
  }
}

export const mockPrdGenerationService: PrdGenerationService = createMockPrdGenerationService()
