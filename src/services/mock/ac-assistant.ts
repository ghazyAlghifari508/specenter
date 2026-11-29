import {
  allocateAcIdentity,
  computeCoverage,
  createBlankCriterion,
} from '@/features/ac/domain/criteria'
import { createAcProposal } from '@/features/ac/domain/diff'
import type { AcceptanceCriterion, AcWorkspaceState } from '@/schemas/ac'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import {
  AcAssistantError,
  type AcAssistantRequest,
  type AcAssistantResponse,
  type AcAssistantService,
} from '@/services/ac-assistant'

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted
      ? Promise.reject(new AcAssistantError('cancelled', 'AC assistant operation cancelled.'))
      : Promise.resolve()
  }

  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AcAssistantError('cancelled', 'AC assistant operation cancelled.'))
      return
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    function onAbort() {
      clearTimeout(timer)
      reject(new AcAssistantError('cancelled', 'AC assistant operation cancelled.'))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function assertRequestScope(request: AcAssistantRequest): void {
  if (
    request.projectId !== request.project.id ||
    request.workspace.projectId !== request.project.id ||
    request.artifactId !== `ac_${request.project.id}` ||
    request.baseAcRevision !== request.workspace.revision
  ) {
    throw new AcAssistantError(
      'validation',
      'The assistant request no longer matches the active project or artifact.',
    )
  }
}

function matchingExisting(criteria: readonly AcceptanceCriterion[], needle: string): boolean {
  return criteria.some((criterion) =>
    `${criterion.title} ${criterion.whenText} ${criterion.thenText}`
      .toLocaleLowerCase()
      .includes(needle),
  )
}

function createProposedCriterion(
  state: AcWorkspaceState,
  options: {
    projectId: string
    featureId: string | null
    moduleTitle: string
    title: string
    givenText: string
    whenText: string
    thenText: string
    requirementIds: string[]
    sourcePrdRevision: string | null
  },
  nowIso: string,
): { criterion: AcceptanceCriterion; state: AcWorkspaceState } {
  const identity = allocateAcIdentity(state, nowIso)
  const draft = createBlankCriterion(
    options.projectId,
    options.moduleTitle,
    identity,
    state.criteria.length,
    options.sourcePrdRevision,
    nowIso,
  )
  const criterion: AcceptanceCriterion = {
    ...draft,
    featureId: options.featureId,
    sourceRequirementIds: [...options.requirementIds],
    title: options.title,
    givenText: options.givenText,
    whenText: options.whenText,
    thenText: options.thenText,
    scenarioType: 'validation',
  }
  return { criterion, state: identity.state }
}

function findFeature(
  nodes: readonly FeatureHierarchyNode[],
  preferredId: string | null,
): FeatureHierarchyNode | null {
  if (preferredId) {
    const preferred = nodes.find((node) => node.id === preferredId && node.kind === 'feature')
    if (preferred) {
      return preferred
    }
  }
  return nodes.find((node) => node.kind === 'feature') ?? null
}

function moduleTitleFor(
  nodes: readonly FeatureHierarchyNode[],
  feature: FeatureHierarchyNode | null,
  fallback: string,
): string {
  if (!feature?.parentId) {
    return fallback
  }
  return nodes.find((node) => node.id === feature.parentId)?.title ?? fallback
}

function buildValidationProposal(request: AcAssistantRequest, nowIso: string): AcAssistantResponse {
  const { workspace, project } = request
  const nodes = project.featureCanvasState?.nodes ?? []
  const feature = findFeature(nodes, request.selectedContext?.featureId ?? null)
  const moduleTitle = moduleTitleFor(
    nodes,
    feature,
    request.selectedContext?.moduleTitle ?? 'General',
  )
  const requirementIds = request.selectedContext?.sourceRequirementIds ?? []
  let draftState = workspace
  const proposed: AcceptanceCriterion[] = []

  const scenarios = [
    {
      needle: 'zero or negative amount',
      title: 'Reject an invalid transaction amount',
      givenText: 'The transaction form is open.',
      whenText: 'The user enters a zero or negative amount and attempts to save.',
      thenText: 'A validation message is displayed and no transaction is created.',
    },
    {
      needle: 'missing required field',
      title: 'Reject a transaction with missing required fields',
      givenText: 'The transaction form is open.',
      whenText: 'A required category or date is left empty and the user saves.',
      thenText: 'The form identifies each missing required field and saves nothing.',
    },
  ]

  for (const scenario of scenarios) {
    if (matchingExisting(draftState.criteria, scenario.needle)) {
      continue
    }
    const next = createProposedCriterion(
      draftState,
      {
        projectId: project.id,
        featureId: feature?.id ?? null,
        moduleTitle,
        title: scenario.title,
        givenText: scenario.givenText,
        whenText: scenario.whenText,
        thenText: scenario.thenText,
        requirementIds,
        sourcePrdRevision: request.sourcePrdRevision,
      },
      nowIso,
    )
    draftState = next.state
    proposed.push(next.criterion)
  }

  if (proposed.length === 0) {
    return {
      kind: 'informational',
      assistantMessage:
        'Equivalent validation scenarios already exist in the current artifact, so no changes were proposed.',
    }
  }

  const proposal = createAcProposal({
    projectId: project.id,
    artifactId: request.artifactId,
    baseRevision: request.baseAcRevision,
    sourcePrdRevision: request.sourcePrdRevision,
    sourceFeatureRevision: request.sourceFeatureRevision,
    instruction: request.instruction,
    assistantSummary: `${proposed.length} validation ${
      proposed.length === 1 ? 'criterion' : 'criteria'
    } proposed for review.`,
    changes: proposed.map((criterion) => ({
      kind: 'add' as const,
      criterionId: criterion.id,
      before: null,
      after: criterion,
      fieldChanges: [],
    })),
    createdAt: nowIso,
  })
  return {
    kind: 'proposal',
    assistantMessage: `I've prepared ${proposed.length} additional ${
      proposed.length === 1 ? 'scenario' : 'scenarios'
    } for invalid transaction amount and missing required fields.`,
    proposal,
  }
}

function buildCoverageProposal(request: AcAssistantRequest, nowIso: string): AcAssistantResponse {
  const { project, workspace } = request
  const nodes = project.featureCanvasState?.nodes ?? []
  const coverage = computeCoverage(workspace.criteria, nodes)
  const missing = coverage.uncovered.filter((item) =>
    request.selectedFeatureIds ? request.selectedFeatureIds.includes(item.featureId) : true,
  )
  if (missing.length === 0) {
    return {
      kind: 'informational',
      assistantMessage:
        'Coverage review: all eligible features already have at least one committed criterion.',
    }
  }

  const moduleTitles = new Map(
    nodes.filter((node) => node.kind === 'module').map((node) => [node.id, node.title]),
  )
  let draftState = workspace
  const proposed: AcceptanceCriterion[] = []
  for (const item of missing.slice(0, 4)) {
    const next = createProposedCriterion(
      draftState,
      {
        projectId: project.id,
        featureId: item.featureId,
        moduleTitle: item.moduleTitle || (moduleTitles.get(item.featureId) ?? 'General'),
        title: `Verify ${item.title}`,
        givenText: `The user is working in ${project.name} and opens ${item.title}.`,
        whenText: `The ${item.title} workflow is used with valid input.`,
        thenText: `The expected ${item.title} result is shown and persisted.`,
        requirementIds: [],
        sourcePrdRevision: request.sourcePrdRevision,
      },
      nowIso,
    )
    draftState = next.state
    proposed.push(next.criterion)
  }

  const proposal = createAcProposal({
    projectId: project.id,
    artifactId: request.artifactId,
    baseRevision: request.baseAcRevision,
    sourcePrdRevision: request.sourcePrdRevision,
    sourceFeatureRevision: request.sourceFeatureRevision,
    instruction: request.instruction,
    assistantSummary: `${proposed.length} ${
      proposed.length === 1 ? 'criterion' : 'criteria'
    } proposed for uncovered features.`,
    changes: proposed.map((criterion) => ({
      kind: 'add' as const,
      criterionId: criterion.id,
      before: null,
      after: criterion,
      fieldChanges: [],
    })),
    createdAt: nowIso,
  })
  return {
    kind: 'proposal',
    assistantMessage: `I found ${coverage.uncovered.length} features without criteria and prepared ${proposed.length} suggestions for review.`,
    proposal,
  }
}

function informationalResponse(request: AcAssistantRequest): AcAssistantResponse {
  const { workspace, project } = request
  const coverage = computeCoverage(workspace.criteria, project.featureCanvasState?.nodes ?? [])
  const context = request.selectedContext
  if (/coverage|missing|uncovered/i.test(request.instruction)) {
    return {
      kind: 'informational',
      assistantMessage: `${coverage.coveredFeatureIds.length} of ${coverage.totalFeatures} eligible features have at least one committed criterion. ${coverage.uncovered.length} still need criteria.`,
    }
  }
  if (context?.criterionId) {
    return {
      kind: 'informational',
      assistantMessage: `${context.criterionId} currently has four structured scenario fields and ${context.additionalConditions.length} additional condition(s). Tell me what to change and I can prepare a proposal.`,
    }
  }
  return {
    kind: 'informational',
    assistantMessage:
      'I can explain this artifact or prepare a structured proposal for validation scenarios and uncovered features. I cannot verify real product behaviour.',
  }
}

export function createMockAcAssistantService(): AcAssistantService {
  return {
    async sendInstruction(request: AcAssistantRequest): Promise<AcAssistantResponse> {
      assertRequestScope(request)
      if (!request.instruction.trim()) {
        throw new AcAssistantError('validation', 'Enter an instruction first.')
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new AcAssistantError(
          'offline',
          'Connection interrupted. Your AC artifact is preserved.',
        )
      }

      await waitWithAbort(request.delayMs ?? 450, request.signal)

      if (request.signal?.aborted) {
        throw new AcAssistantError('cancelled', 'AC assistant operation cancelled.')
      }
      if (request.simulateOutcome === 'failed' || request.simulateOutcome === 'offline') {
        throw new AcAssistantError('failed', 'The assistant could not complete this request.')
      }
      if (request.simulateOutcome === 'insufficient-usage') {
        const isFree = (request.planTier ?? 'free').toLocaleLowerCase() === 'free'
        throw new AcAssistantError(
          'insufficient-usage',
          isFree
            ? 'Not enough AI usage remaining on your Free plan. Manual editing stays available.'
            : 'Usage limit reached for this billing window. Manual editing stays available.',
          isFree,
        )
      }

      const nowIso = new Date().toISOString()
      const wantsValidation =
        /valid|invalid|edge case|reject|missing required/i.test(request.instruction) ||
        request.quickAction === 'edge-cases' ||
        request.quickAction === 'validation'
      const wantsCoverage =
        /missing criteria|uncovered|coverage gap|generate missing/i.test(request.instruction) &&
        !wantsValidation

      if (wantsValidation) {
        return buildValidationProposal(request, nowIso)
      }
      if (wantsCoverage) {
        return buildCoverageProposal(request, nowIso)
      }
      return informationalResponse(request)
    },
  }
}

export const mockAcAssistantService: AcAssistantService = createMockAcAssistantService()
