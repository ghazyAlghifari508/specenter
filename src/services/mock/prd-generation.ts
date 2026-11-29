import {
  type FeaturePriority,
  type InitialPrdHandoff,
  type PrdFeatureTraceability,
  type PrdSectionSeed,
} from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  type GenerateInitialPrdRequest,
  PrdGenerationError,
  type PrdGenerationService,
} from '@/services/prd-generation'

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

      const moduleBullets = modules.map((mod) => {
        const modFeatures = features.filter((f) => f.parentId === mod.id)
        const featureLines = modFeatures.map((feat) => {
          const children = subfeatures.filter((s) => s.parentId === feat.id)
          const childSuffix =
            children.length > 0 ? ` (${children.map((c) => c.title).join(', ')})` : ''
          return `  - **${feat.title}** [${formatPriorityLabel(feat.priority)}]${childSuffix}`
        })
        return [
          `### ${mod.title}`,
          mod.description || 'Core functional area.',
          ...featureLines,
        ].join('\n')
      })

      const mustHave = features.filter((f) => f.priority === 'must-have')
      const shouldHave = features.filter((f) => f.priority === 'should-have')
      const optional = features.filter((f) => f.priority === 'optional' || f.priority === null)

      const stackSummary =
        stackSelections.length > 0
          ? stackSelections
              .map(
                (item) =>
                  `- **${item.categoryId}**: ${item.technologyId ?? item.customContext ?? 'Custom'} — ${item.rationale}`,
              )
              .join('\n')
          : '- Standard full-stack TypeScript web architecture matching confirmed discovery scope.'

      const discoveryHighlights =
        discovery?.items
          ?.filter((item) => item.displayValue.trim().length > 0)
          .slice(0, 4)
          .map((item) => `- **${item.sectionTitle}**: ${item.displayValue}`)
          .join('\n') ?? ''

      const sections: PrdSectionSeed[] = [
        {
          id: 'sec_overview',
          heading: 'Overview',
          content: `${projectSummary}\n\nStructured around ${modules.length} modules and ${features.length} top-level features.`,
          featureIds: rootNode ? [rootNode.id] : [],
        },
        {
          id: 'sec_target_users',
          heading: 'Target Users & Goals',
          content: discovery
            ? `${discovery.analysisSummary}\n\n${discoveryHighlights || `Idea scope: ${discovery.ideaText}`}`
            : `Built for primary users of ${projectName} focused on reliable execution of core module workflows.`,
          featureIds: [],
        },
        {
          id: 'sec_architecture',
          heading: 'Architecture & Tech Stack',
          content: stackSummary,
          featureIds: [],
        },
        {
          id: 'sec_modules_scope',
          heading: 'Modules & Feature Scope',
          content:
            moduleBullets.length > 0 ? moduleBullets.join('\n\n') : 'No modules defined yet.',
          featureIds: features.map((f) => f.id),
        },
        {
          id: 'sec_user_flows',
          heading: 'Core User Flows',
          content: modules
            .slice(0, 6)
            .map((mod, idx) => {
              const firstFeature = features.find((f) => f.parentId === mod.id)
              return `${idx + 1}. **${mod.title}**: Entry into ${firstFeature ? firstFeature.title : mod.title} with persisted validation and status feedback.`
            })
            .join('\n'),
          featureIds: modules.map((m) => m.id),
        },
        {
          id: 'sec_priorities',
          heading: 'Release Priorities',
          content: [
            `**Must have (${mustHave.length})**: ${mustHave.map((f) => f.title).join(', ') || 'None specified'}`,
            `**Should have (${shouldHave.length})**: ${shouldHave.map((f) => f.title).join(', ') || 'None specified'}`,
            `**Optional / Backlog (${optional.length})**: ${optional.map((f) => f.title).join(', ') || 'None specified'}`,
          ].join('\n\n'),
          featureIds: features.map((f) => f.id),
        },
        {
          id: 'sec_nfr',
          heading: 'Non-Functional Requirements',
          content:
            '- Persistent state synchronization across canvas, outline, and PRD traceability.\n- Role and parent validation safeguards preventing orphaned capabilities.\n- Keyboard and responsive accessibility across desktop, tablet, and mobile viewports.',
          featureIds: [],
        },
        {
          id: 'sec_traceability',
          heading: 'Feature Traceability Summary',
          content: `Generated from Feature Canvas revision \`${request.canvasState.hierarchyRevision}\` covering ${features.length} features and ${subfeatures.length} subfeatures.`,
          featureIds: [...features.map((f) => f.id), ...subfeatures.map((s) => s.id)],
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
