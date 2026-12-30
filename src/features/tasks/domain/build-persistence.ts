import type {
  ImplementationTask,
  TaskImplementationStatus,
  TaskWorkspaceState,
} from '@/schemas/task'

/**
 * Classifies the difference between the last persisted Build workspace and the
 * current in-memory workspace into the narrow canonical mutation it represents.
 *
 * This is a transport decision only: the server revalidates and applies each
 * mutation against its own locked canonical state, so a browser diff can never
 * assign revisions, provenance or ownership.
 */
export type BuildPersistenceAction =
  | { kind: 'apply-proposal'; proposalId: string }
  | { kind: 'acknowledge-review'; taskId: string }
  | { kind: 'set-status'; taskId: string; status: TaskImplementationStatus }
  | { kind: 'reorder-board' }
  | { kind: 'save-layout' }
  | { kind: 'unsupported-plan-change' }

function planContentOf(task: ImplementationTask): string {
  return JSON.stringify({
    title: task.title,
    description: task.description,
    groupId: task.groupId,
    phaseId: task.phaseId ?? null,
    priority: task.priority ?? null,
    featureIds: task.featureIds,
    subfeatureIds: task.subfeatureIds ?? [],
    sourceRequirementIds: task.sourceRequirementIds,
    sourceCriterionIds: task.sourceCriterionIds,
    prerequisiteTaskIds: task.prerequisiteTaskIds,
    implementationScope: task.implementationScope,
    verificationRequirements: task.verificationRequirements,
    designReferences: task.designReferences ?? [],
  })
}

export function detectBuildPersistenceActions(
  previous: TaskWorkspaceState,
  current: TaskWorkspaceState,
): BuildPersistenceAction[] {
  const actions: BuildPersistenceAction[] = []
  const previousById = new Map(previous.tasks.map((task) => [task.id, task]))

  const appliedProposal = current.proposals.find((proposal) => {
    const before = previous.proposals.find((item) => item.id === proposal.id)
    return proposal.status === 'applied' && before?.status !== 'applied'
  })
  if (appliedProposal) {
    return [{ kind: 'apply-proposal', proposalId: appliedProposal.id }]
  }

  const membershipChanged =
    previous.tasks.length !== current.tasks.length ||
    current.tasks.some((task) => !previousById.has(task.id))
  const contentChanged =
    membershipChanged ||
    current.tasks.some((task) => {
      const before = previousById.get(task.id)
      return !before || planContentOf(before) !== planContentOf(task)
    }) ||
    JSON.stringify(previous.phases ?? []) !== JSON.stringify(current.phases ?? []) ||
    previous.nextDisplayNumber !== current.nextDisplayNumber
  if (contentChanged) {
    return [{ kind: 'unsupported-plan-change' }]
  }

  for (const task of current.tasks) {
    const before = previousById.get(task.id)
    if (!before) continue
    if (before.status !== task.status) {
      // Simulated CLI progress is deferred metadata: it must never be
      // promoted to canonical progress with fabricated trusted provenance.
      if (task.lastStatusUpdate?.source === 'cli') continue
      actions.push({ kind: 'set-status', taskId: task.id, status: task.status })
    }
  }
  const statusChanged = actions.some((action) => action.kind === 'set-status')
  if (
    !statusChanged &&
    JSON.stringify(previous.kanbanOrder) !== JSON.stringify(current.kanbanOrder)
  ) {
    actions.push({ kind: 'reorder-board' })
  }

  for (const task of current.tasks) {
    const before = previousById.get(task.id)
    if (before?.reviewState.required && !task.reviewState.required) {
      actions.push({ kind: 'acknowledge-review', taskId: task.id })
    }
  }

  const layoutChanged =
    previous.activeView !== current.activeView ||
    previous.selectedTaskId !== current.selectedTaskId ||
    JSON.stringify(previous.viewport) !== JSON.stringify(current.viewport) ||
    Boolean(previous.viewportInitialized) !== Boolean(current.viewportInitialized) ||
    JSON.stringify(previous.positions) !== JSON.stringify(current.positions)
  if (layoutChanged) {
    actions.push({ kind: 'save-layout' })
  }
  return actions
}

/**
 * What `current` still holds that the saved plan does not. Proposals live only
 * in the browser, so their absence from the saved plan is not a change.
 */
export function listUnsavedBuildActions(
  accepted: TaskWorkspaceState,
  current: TaskWorkspaceState,
): BuildPersistenceAction[] {
  return detectBuildPersistenceActions(
    { ...accepted, proposals: current.proposals },
    current,
  ).filter((action) => action.kind !== 'unsupported-plan-change')
}
