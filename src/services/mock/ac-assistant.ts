import { allocateAcIdentity, createBlankCriterion } from '@/features/ac/domain/criteria'
import { createAcProposal } from '@/features/ac/domain/diff'
import { extractTocHeadings } from '@/features/prd/domain/document-identity'
import type { AcceptanceCriterion, AcWorkspaceState, AcScenarioType } from '@/schemas/ac'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type {
  AcAssistantRequest,
  AcAssistantResponse,
  AcAssistantService,
} from '@/services/ac-assistant'
import { AcAssistantError } from '@/services/ac-assistant'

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

function normalizeForCompare(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function hasEquivalentCriterion(
  criteria: readonly AcceptanceCriterion[],
  candidate: Pick<AcceptanceCriterion, 'title' | 'whenText' | 'thenText'>,
): boolean {
  const title = normalizeForCompare(candidate.title)
  const when = normalizeForCompare(candidate.whenText)
  const then = normalizeForCompare(candidate.thenText)
  return criteria.some(
    (criterion) =>
      normalizeForCompare(criterion.title) === title ||
      (normalizeForCompare(criterion.whenText) === when &&
        normalizeForCompare(criterion.thenText) === then),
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
    scenarioType: AcScenarioType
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
    scenarioType: options.scenarioType,
  }
  return { criterion, state: identity.state }
}

function featureModuleTitle(
  nodes: readonly FeatureHierarchyNode[],
  feature: FeatureHierarchyNode | null,
  fallback: string,
): string {
  if (!feature?.parentId) return fallback
  const directly = nodes.find((node) => node.id === feature.parentId)
  if (directly?.kind === 'module') return directly.title
  if (directly?.parentId) {
    const parent = nodes.find((node) => node.id === directly.parentId)
    if (parent?.kind === 'module') return parent.title
  }
  return directly?.title ?? fallback
}

function validFeatureIdFor(
  nodes: readonly FeatureHierarchyNode[],
  feature: FeatureHierarchyNode | null,
): string | null {
  if (!feature) return null
  if (feature.kind === 'feature') {
    return nodes.some((node) => node.id === feature.id && node.kind === 'feature')
      ? feature.id
      : null
  }
  if (!feature.parentId) return null
  const parent = nodes.find((node) => node.id === feature.parentId && node.kind === 'feature')
  return parent?.id ?? null
}

function findFeatureForInstruction(
  nodes: readonly FeatureHierarchyNode[],
  preferredId: string | null,
  instruction: string,
): FeatureHierarchyNode | null {
  if (preferredId) {
    const preferred = nodes.find((node) => node.id === preferredId && node.kind === 'feature')
    if (preferred) return preferred
  }
  const lowered = instruction.toLowerCase()
  const mentioned = nodes
    .filter(
      (node) =>
        (node.kind === 'feature' || node.kind === 'subfeature') && node.title.trim().length >= 3,
    )
    .filter((node) => lowered.includes(node.title.trim().toLowerCase()))
    .sort((left, right) => right.title.length - left.title.length)[0]
  if (mentioned) return mentioned
  return nodes.find((node) => node.kind === 'feature') ?? null
}

function findFocusCriterion(request: AcAssistantRequest): AcceptanceCriterion | null {
  const selectedId = request.selectedContext?.criterionId ?? request.selectedCriterionIds?.[0]
  if (selectedId) {
    const byId = request.workspace.criteria.find((criterion) => criterion.id === selectedId)
    if (byId) return byId
  }
  const token = request.instruction.match(/\b(AC-\d+)\b/i)?.[1]
  if (token) {
    const match = request.workspace.criteria.find(
      (criterion) => criterion.displayId.toLowerCase() === token.toLowerCase(),
    )
    if (match) return match
  }
  const lowered = request.instruction.toLowerCase()
  const mentioned = request.workspace.criteria
    .filter((criterion) => criterion.title.trim().length >= 4)
    .filter((criterion) => lowered.includes(criterion.title.toLowerCase()))
    .sort((left, right) => right.title.length - left.title.length)[0]
  if (mentioned) return mentioned
  const nodes = request.project.featureCanvasState?.nodes ?? []
  const feature = findFeatureForInstruction(
    nodes,
    request.selectedContext?.featureId ?? request.selectedFeatureIds?.[0] ?? null,
    request.instruction,
  )
  const validFeatureId = validFeatureIdFor(nodes, feature)
  if (validFeatureId) {
    const forFeature = request.workspace.criteria.find(
      (criterion) => criterion.featureId === validFeatureId,
    )
    if (forFeature) return forFeature
  }
  return null
}

function allowedRequirementIds(request: AcAssistantRequest): Set<string> | null {
  const document = request.project.prdWorkspaceState?.document
  if (!document) return null
  return new Set(extractTocHeadings(document.content).map((heading) => heading.sectionId))
}

function resolveRequirementIds(
  request: AcAssistantRequest,
  focusCriterion: AcceptanceCriterion | null,
  featureId: string | null,
): string[] {
  const allowed = allowedRequirementIds(request)
  const fromContext = request.selectedContext?.sourceRequirementIds ?? []
  const fromCriterion = focusCriterion?.sourceRequirementIds ?? []
  const fromMapping =
    featureId && request.project.prdWorkspaceState?.document
      ? request.project.prdWorkspaceState.document.sectionMappings
          .filter((mapping) => mapping.sourceFeatureIds.includes(featureId))
          .map((mapping) => mapping.sectionId)
      : []
  const candidates =
    fromContext.length > 0 ? fromContext : fromCriterion.length > 0 ? fromCriterion : fromMapping
  if (!allowed) return [...candidates]
  return candidates.filter((id) => allowed.has(id))
}

function buildValidationProposal(request: AcAssistantRequest, nowIso: string): AcAssistantResponse {
  const { workspace, project } = request
  const nodes = project.featureCanvasState?.nodes ?? []
  const focusCriterion = findFocusCriterion(request)
  const preferredFeatureId =
    focusCriterion?.featureId ??
    request.selectedContext?.featureId ??
    request.selectedFeatureIds?.[0] ??
    null
  const feature = findFeatureForInstruction(nodes, preferredFeatureId, request.instruction)
  const featureId = validFeatureIdFor(nodes, feature) ?? focusCriterion?.featureId ?? null
  const featureTitle = feature?.title ?? null
  const moduleTitle =
    focusCriterion?.moduleTitle ??
    featureModuleTitle(
      nodes,
      nodes.find((node) => node.id === featureId) ?? null,
      request.selectedContext?.moduleTitle ?? 'General',
    )
  const requirementIds = resolveRequirementIds(request, focusCriterion, featureId)
  const wantsAccess =
    /\b(?:role|roles|permission|permissions|unauthorized|denied|deny|access)\b/i.test(
      request.instruction,
    )
  const subject =
    featureTitle ?? focusCriterion?.title ?? request.selectedContext?.title ?? moduleTitle
  const givenBase =
    focusCriterion?.givenText ??
    request.selectedContext?.givenText ??
    `The ${subject} workflow is available.`

  const candidates: Array<{
    title: string
    givenText: string
    whenText: string
    thenText: string
    scenarioType: AcScenarioType
  }> = [
    {
      title: `Validate ${subject} input`,
      givenText: givenBase,
      whenText: `The user submits invalid or incomplete information for ${subject}.`,
      thenText: `A clear validation message is shown and no ${moduleTitle} change is saved.`,
      scenarioType: 'validation',
    },
    {
      title: wantsAccess
        ? `Block unauthorized ${subject} access`
        : `Handle failed ${subject} action`,
      givenText: givenBase,
      whenText: wantsAccess
        ? `A user without the required role attempts ${subject}.`
        : `Saving a ${subject} change fails after submission.`,
      thenText: wantsAccess
        ? `The action is denied and no ${moduleTitle} change is saved.`
        : `The previous ${moduleTitle} state is preserved and an error message is shown.`,
      scenarioType: wantsAccess ? 'access-control' : 'error-handling',
    },
  ]

  let draftState = workspace
  const proposed: AcceptanceCriterion[] = []
  for (const scenario of candidates) {
    if (
      hasEquivalentCriterion(draftState.criteria, {
        title: scenario.title,
        whenText: scenario.whenText,
        thenText: scenario.thenText,
      })
    ) {
      continue
    }
    const next = createProposedCriterion(
      draftState,
      {
        projectId: project.id,
        featureId,
        moduleTitle,
        ...scenario,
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
    assistantSummary: `${proposed.length} ${
      proposed.length === 1 ? 'criterion' : 'criteria'
    } proposed for ${subject}.`,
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
    assistantMessage: `I've prepared ${proposed.length} new ${
      proposed.length === 1 ? 'criterion' : 'criteria'
    } for ${subject}.`,
    proposal,
  }
}

function buildModificationProposal(
  request: AcAssistantRequest,
  nowIso: string,
): AcAssistantResponse | null {
  const target = findFocusCriterion(request)
  if (!target) return null
  const addsCondition =
    request.contextualAction === 'expand' ||
    /\b(?:additional|add|extend)\b[\s\S]*\b(?:condition|conditions|state|states)\b/i.test(
      request.instruction,
    )
  if (
    addsCondition &&
    target.additionalConditions.some((condition) =>
      condition.text.includes('additional state requested'),
    )
  ) {
    return {
      kind: 'informational',
      assistantMessage: `${target.displayId || target.id} already includes an additional explicit condition.`,
    }
  }
  if (
    !addsCondition &&
    target.whenText.includes('with the triggering condition stated explicitly') &&
    target.thenText.includes('and the resulting state is displayed')
  ) {
    return {
      kind: 'informational',
      assistantMessage: `${target.displayId || target.id} already states the triggering condition and result explicitly.`,
    }
  }
  const next: AcceptanceCriterion = addsCondition
    ? {
        ...target,
        additionalConditions: [
          ...target.additionalConditions,
          {
            id: `${target.id}_cond_${target.additionalConditions.length + 1}_${Date.now()}`,
            phase: 'then',
            text: `The ${target.moduleTitle} outcome also confirms the additional state requested for ${target.title}.`,
          },
        ],
      }
    : {
        ...target,
        whenText: `${target.whenText.replace(/\.$/, '')}, with the triggering condition stated explicitly.`,
        thenText: `${target.thenText.replace(/\.$/, '')}, and the resulting state is displayed.`,
      }
  const changes = addsCondition
    ? [
        {
          kind: 'modify' as const,
          criterionId: target.id,
          before: target,
          after: next,
          fieldChanges: [
            {
              field: 'additionalConditions' as const,
              before: target.additionalConditions.map((condition) => condition.text).join('\n'),
              after: next.additionalConditions.map((condition) => condition.text).join('\n'),
            },
          ],
        },
      ]
    : [
        {
          kind: 'modify' as const,
          criterionId: target.id,
          before: target,
          after: next,
          fieldChanges: [
            { field: 'whenText' as const, before: target.whenText, after: next.whenText },
            { field: 'thenText' as const, before: target.thenText, after: next.thenText },
          ],
        },
      ]
  const proposal = createAcProposal({
    projectId: request.project.id,
    artifactId: request.artifactId,
    baseRevision: request.baseAcRevision,
    sourcePrdRevision: request.sourcePrdRevision,
    sourceFeatureRevision: request.sourceFeatureRevision,
    instruction: request.instruction,
    assistantSummary: addsCondition
      ? `Extend ${target.displayId || target.id} with an explicit additional condition.`
      : `Clarify ${target.displayId || target.id} so the expected behavior and result are explicit.`,
    changes,
    createdAt: nowIso,
  })
  return {
    kind: 'proposal',
    assistantMessage: proposal.assistantSummary,
    proposal,
  }
}

function informationalResponse(request: AcAssistantRequest): AcAssistantResponse {
  const context = request.selectedContext
  if (context?.criterionId) {
    return {
      kind: 'informational',
      assistantMessage: `${context.criterionId} currently has four structured scenario fields and ${context.additionalConditions.length} additional condition(s). Tell me what to change and I can prepare a proposal.`,
    }
  }
  return {
    kind: 'informational',
    assistantMessage:
      'I can explain this artifact or prepare a structured proposal for validation scenarios grounded in linked Spec requirements. I cannot verify real product behaviour.',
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
        /valid|invalid|edge case|reject|missing required|testable acceptance criteria/i.test(
          request.instruction,
        ) ||
        request.quickAction === 'edge-cases' ||
        request.quickAction === 'validation'
      const wantsModification =
        request.contextualAction !== undefined ||
        /^(?:please\s+)?(?:revise|clarify|rewrite|refine|improve|tighten|extend|update)\b/i.test(
          request.instruction.trim(),
        )
      if (wantsModification) {
        const modification = buildModificationProposal(request, nowIso)
        if (modification) return modification
      }
      if (wantsValidation) {
        return buildValidationProposal(request, nowIso)
      }
      return informationalResponse(request)
    },
  }
}

export const mockAcAssistantService: AcAssistantService = createMockAcAssistantService()
