import type {
  AcChange,
  AcChangeField,
  AcConversation,
  AcFieldChange,
  AcProposal,
  AcValidationIssue,
  AcWorkspaceState,
  AcceptanceCriterion,
} from '@/schemas/ac'
import {
  COMPARED_FIELDS,
  canonicalValue,
  computeAcRevision,
  createConversation,
  upsertCriterion,
  validateAcceptanceCriterion,
} from './criteria'

const FIELD_LABELS: Record<AcChangeField, string> = {
  moduleTitle: 'Module',
  featureId: 'Feature',
  sourceRequirementIds: 'Source requirements',
  title: 'Title',
  criterionKind: 'Criterion kind',
  statement: 'Rule statement',
  details: 'Details',
  givenText: 'Given',
  whenText: 'When',
  thenText: 'Then',
  additionalConditions: 'Additional conditions',
  scenarioType: 'Scenario type',
  sourcePrdRevision: 'Source Spec revision',
}

export function getAcFieldLabel(field: AcChangeField): string {
  return FIELD_LABELS[field]
}

function compareCriterion(
  before: AcceptanceCriterion,
  after: AcceptanceCriterion,
): AcFieldChange[] {
  const changes: AcFieldChange[] = []
  for (const field of COMPARED_FIELDS) {
    const beforeValue = canonicalCriterionField(before, field)
    const afterValue = canonicalCriterionField(after, field)
    if (beforeValue !== afterValue) {
      changes.push({ field, before: beforeValue, after: afterValue })
    }
  }
  return changes
}

function canonicalCriterionField(
  criterion: AcceptanceCriterion,
  field: (typeof COMPARED_FIELDS)[number],
): string {
  if (field === 'sourceRequirementIds') {
    return [...criterion.sourceRequirementIds].sort().join('\u001f')
  }
  if (field === 'additionalConditions') {
    return criterion.additionalConditions
      .map((condition) => `${condition.phase}=${condition.text}`)
      .join('\u001f')
  }
  return canonicalValue(criterion[field])
}

export function computeAcDiff(
  before: readonly AcceptanceCriterion[],
  after: readonly AcceptanceCriterion[],
): AcChange[] {
  const beforeById = new Map(before.map((criterion) => [criterion.id, criterion]))
  const afterById = new Map(after.map((criterion) => [criterion.id, criterion]))
  const changes: AcChange[] = []

  for (const criterion of before) {
    const next = afterById.get(criterion.id)
    if (!next) {
      changes.push({
        kind: 'remove',
        criterionId: criterion.id,
        before: criterion,
        after: null,
        fieldChanges: [],
      })
      continue
    }
    const fieldChanges = compareCriterion(criterion, next)
    if (fieldChanges.length > 0) {
      changes.push({
        kind: 'modify',
        criterionId: criterion.id,
        before: criterion,
        after: next,
        fieldChanges,
      })
    }
  }

  for (const criterion of after) {
    if (!beforeById.has(criterion.id)) {
      changes.push({
        kind: 'add',
        criterionId: criterion.id,
        before: null,
        after: criterion,
        fieldChanges: [],
      })
    }
  }

  return changes
}

/** Historical comparison excludes source revision bookkeeping, while retaining criterion identity. */
export function computeAcVersionDiff(
  before: readonly AcceptanceCriterion[],
  after: readonly AcceptanceCriterion[],
): AcChange[] {
  return computeAcDiff(before, after).flatMap((change) => {
    if (change.kind !== 'modify') return [change]
    const fieldChanges = change.fieldChanges.filter(
      (fieldChange) => fieldChange.field !== 'sourcePrdRevision',
    )
    return fieldChanges.length > 0 ? [{ ...change, fieldChanges }] : []
  })
}

export interface CreateAcProposalInput {
  projectId: string
  baseRevision: string
  instruction: string
  assistantSummary: string
  changes: readonly AcChange[]
  artifactId?: string
  sourcePrdRevision?: string | null
  sourceFeatureRevision?: string | null
  id?: string
  createdAt?: string
}

export function createAcProposal(input: CreateAcProposalInput): AcProposal {
  const createdAt = input.createdAt ?? new Date().toISOString()
  return {
    id: input.id ?? `acprop_${createdAt}_${Math.random().toString(36).slice(2, 8)}`,
    projectId: input.projectId,
    target: 'ac',
    artifactId: input.artifactId ?? `ac_${input.projectId}`,
    baseRevision: input.baseRevision,
    sourcePrdRevision: input.sourcePrdRevision ?? null,
    sourceFeatureRevision: input.sourceFeatureRevision ?? null,
    instruction: input.instruction,
    assistantSummary: input.assistantSummary,
    changes: input.changes.map((change) => ({
      ...change,
      before: change.before ? { ...change.before } : null,
      after: change.after ? { ...change.after } : null,
      fieldChanges: change.fieldChanges.map((fieldChange) => ({ ...fieldChange })),
    })),
    status: 'ready',
    createdAt,
  }
}

export function validateAcProposal(
  proposal: AcProposal,
  state: AcWorkspaceState,
  options: {
    validFeatureIds?: ReadonlySet<string>
    validRequirementIds?: ReadonlySet<string>
    checkRevision?: boolean
  } = {},
): AcValidationIssue[] {
  const issues: AcValidationIssue[] = []
  const add = (path: string, message: string, criterionId?: string) => {
    issues.push({ path, message, criterionId, severity: 'error' })
  }

  if (proposal.projectId !== state.projectId) {
    add('projectId', 'Proposal belongs to another project.')
  }
  if (options.checkRevision !== false && proposal.baseRevision !== state.revision) {
    add('baseRevision', 'Proposal is based on an obsolete artifact revision.')
  }

  const currentById = new Map(state.criteria.map((criterion) => [criterion.id, criterion]))
  const retainedIds = new Set(currentById.keys())
  const retainedDisplayIds = new Set(state.criteria.map((criterion) => criterion.displayId))
  const addedIds = new Set<string>()
  const removedIds = new Set<string>()

  for (const change of proposal.changes) {
    const criterionId = change.criterionId
    if (change.kind === 'add') {
      if (!change.after) {
        add('changes', `Addition for ${criterionId} has no proposed criterion.`, criterionId)
        continue
      }
      if (addedIds.has(criterionId) || retainedIds.has(criterionId)) {
        add('changes', `Duplicate proposed criterion identity ${criterionId}.`, criterionId)
      }
      if (retainedDisplayIds.has(change.after.displayId)) {
        add(
          'displayId',
          `Proposed display ID ${change.after.displayId} already exists.`,
          criterionId,
        )
      }
      addedIds.add(criterionId)
      retainedDisplayIds.add(change.after.displayId)
      issues.push(
        ...validateAcceptanceCriterion(
          change.after,
          state.projectId,
          options.validFeatureIds,
          options.validRequirementIds,
        ),
      )
      continue
    }

    const target = currentById.get(criterionId)
    if (!target) {
      add('changes', `Proposal targets missing criterion ${criterionId}.`, criterionId)
      continue
    }
    if (change.kind === 'remove') {
      if (addedIds.has(criterionId)) {
        add('changes', `Contradictory add and remove for ${criterionId}.`, criterionId)
      }
      removedIds.add(criterionId)
      continue
    }
    if (!change.after) {
      add('changes', `Modification for ${criterionId} has no resulting criterion.`, criterionId)
      continue
    }
    if (removedIds.has(criterionId)) {
      add('changes', `Contradictory remove and modify for ${criterionId}.`, criterionId)
    }
    if (change.after.id !== criterionId) {
      add('id', `Modified criterion ${criterionId} changes its identity.`, criterionId)
    }
    if (change.after.displayId !== target.displayId) {
      add(
        'displayId',
        `Modified criterion ${criterionId} changes its display identity.`,
        criterionId,
      )
    }
    issues.push(
      ...validateAcceptanceCriterion(
        change.after,
        state.projectId,
        options.validFeatureIds,
        options.validRequirementIds,
      ),
    )
  }

  for (const id of removedIds) {
    if (addedIds.has(id)) {
      add('changes', `Contradictory add and remove for ${id}.`, id)
    }
  }

  return issues
}

function replaceProposal(
  conversations: readonly AcConversation[],
  proposals: readonly AcProposal[],
): AcConversation[] {
  const proposalById = new Map(proposals.map((proposal) => [proposal.id, proposal]))
  return conversations.map((conversation) => ({
    ...conversation,
    proposals: conversation.proposals.map((existing) => proposalById.get(existing.id) ?? existing),
  }))
}

export function applyAcProposal(
  state: AcWorkspaceState,
  proposal: AcProposal,
  options: {
    validFeatureIds?: ReadonlySet<string>
    validRequirementIds?: ReadonlySet<string>
  } = {},
): AcWorkspaceState | null {
  if (proposal.status !== 'ready') {
    return null
  }
  if (
    validateAcProposal(proposal, state, {
      ...options,
      checkRevision: true,
    }).length > 0
  ) {
    return null
  }

  let criteria = [...state.criteria]
  for (const change of proposal.changes) {
    if (change.kind === 'remove') {
      criteria = criteria.filter((criterion) => criterion.id !== change.criterionId)
    } else if (change.after) {
      criteria = upsertCriterion({ ...state, criteria }, change.after).criteria
    }
  }

  const revision = computeAcRevision(criteria)
  const appliedProposal: AcProposal = { ...proposal, status: 'applied' }
  const nowIso = new Date().toISOString()
  const staleProposals = state.conversations
    .flatMap((conversation) => conversation.proposals)
    .filter((item) => item.id !== proposal.id && item.status === 'ready')
    .map((item) => ({ ...item, status: 'outdated' as const }))

  return {
    ...state,
    criteria,
    revision,
    nextDisplayNumber: Math.max(
      state.nextDisplayNumber,
      ...criteria.map((criterion) => Number(/^AC-(\d+)$/.exec(criterion.displayId)?.[1] ?? 0) + 1),
    ),
    conversations: replaceProposal(state.conversations, [appliedProposal, ...staleProposals]),
    versions: [
      ...state.versions,
      {
        id: `acver_${state.projectId}_${nowIso}`,
        projectId: state.projectId,
        revision,
        criteria: criteria.map((criterion) => ({
          ...criterion,
          additionalConditions: criterion.additionalConditions.map((condition) => ({
            ...condition,
          })),
        })),
        document: state.document ?? null,
        source: 'ai-assisted',
        title: 'AI-assisted criterion changes',
        createdAt: nowIso,
        sourcePrdRevision: proposal.sourcePrdRevision ?? state.source?.sourcePrdRevision ?? null,
        sourceFeatureRevision:
          proposal.sourceFeatureRevision ?? state.source?.sourceFeatureRevision ?? null,
      },
    ],
  }
}

export function invalidateStaleProposals(
  state: AcWorkspaceState,
  proposals: readonly AcProposal[] = [],
): AcWorkspaceState {
  const candidates =
    proposals.length > 0
      ? proposals
      : state.conversations.flatMap((conversation) => conversation.proposals)
  const stale = candidates.map((proposal) =>
    proposal.status === 'ready' && proposal.baseRevision !== state.revision
      ? { ...proposal, status: 'outdated' as const }
      : proposal,
  )
  const staleById = new Map(stale.map((proposal) => [proposal.id, proposal]))

  if (state.conversations.length === 0) {
    return {
      ...state,
      conversations: [
        createConversation(state.projectId, new Date().toISOString()) as AcConversation & {
          proposals: AcProposal[]
        },
      ].map((conversation) => ({
        ...conversation,
        proposals: [...staleById.values()],
      })),
    }
  }

  const conversations = state.conversations.map((conversation) => {
    const merged = new Map(conversation.proposals.map((proposal) => [proposal.id, proposal]))
    for (const proposal of stale) {
      merged.set(proposal.id, staleById.get(proposal.id) ?? proposal)
    }
    return { ...conversation, proposals: [...merged.values()] }
  })
  return { ...state, conversations }
}

export function markProposalFailed(state: AcWorkspaceState, proposalId: string): AcWorkspaceState {
  return {
    ...state,
    conversations: state.conversations.map((conversation) => ({
      ...conversation,
      proposals: conversation.proposals.map((proposal) =>
        proposal.id === proposalId ? { ...proposal, status: 'apply-failed' } : proposal,
      ),
    })),
  }
}

export function updateAcProposalStatus(
  state: AcWorkspaceState,
  proposalId: string,
  status: AcProposal['status'],
): AcWorkspaceState {
  return {
    ...state,
    conversations: state.conversations.map((conversation) => ({
      ...conversation,
      proposals: conversation.proposals.map((proposal) =>
        proposal.id === proposalId ? { ...proposal, status } : proposal,
      ),
    })),
  }
}
