import { useMemo, useState } from 'react'
import { ArrowUpRight, Check, ChevronRight, ExternalLink, MessageSquareText, X } from 'lucide-react'
import { AcDocumentBlocks } from '@/features/ac/components/ac-rich-content'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import type { AcceptanceCriterion } from '@/schemas/ac'
import { Button, IconButton } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { acknowledgeTaskReview } from '../domain/task-commands'
import { resolveTaskCriteria, type TaskCriteriaResolution } from '../domain/task-criteria'
import { resolveTaskOwner } from '../domain/task-list-groups'
import {
  getGroupLabel,
  getTaskPhases,
  getTaskStatusLabel,
  resolveTaskPhase,
} from '../domain/task-selectors'
import { useTaskWorkspaceStore } from '../store/task-workspace-store'
import { TaskPriorityIndicator } from './task-priority-indicator'
import { TaskStatusIndicator } from './task-status-indicator'

export interface RequirementReference {
  id: string
  type: 'Requirement' | 'Acceptance criterion' | 'Capability'
}

export interface TaskInspectorProps {
  /** Absent while the plan is not saved yet, so there is nothing to revise. */
  onEditWithAI?: (taskId: string) => void
  onNavigateRequirement: (reference: RequirementReference) => void
  onClose: () => void
  hierarchyNodes?: readonly FeatureHierarchyNode[]
  /** Spec section headings by requirement id, so a source is named for people. */
  requirementTitles?: ReadonlyMap<string, string>
  designScreens?: ReadonlyMap<string, string>
  onNavigateDesignScreen?: (screenId: string) => void
  /**
   * R39.2: the current project's committed Acceptance Criteria, used only to
   * resolve the selected task's `sourceCriterionIds` for the Criteria tab.
   * `undefined` while the committed artifact is unavailable (loading).
   */
  acceptanceCriteria?: readonly AcceptanceCriterion[]
  /** Project scope for criterion resolution; defaults to the task store's project. */
  criteriaProjectId?: string | null
}

type InspectorTab = 'details' | 'criteria'

const EMPTY_RESOLUTION: TaskCriteriaResolution = {
  status: 'unavailable',
  criteria: [],
  missingCriterionIds: [],
  referencedCriterionIds: [],
}

/**
 * Shared Task Detail surface for Phases, Map, and Board (R39.1/R39.2).
 * Renders only canonical task metadata that exists: actual capability/behavior
 * ownership, phase, priority, status, objective, implementation scope,
 * dependencies, verification, and source references. The Criteria tab is a
 * read-only projection of the task's linked Acceptance Criteria, resolved
 * from the committed AC document — never a copy stored on the task.
 */
export function TaskInspector({
  onEditWithAI,
  onNavigateRequirement,
  onClose,
  hierarchyNodes = [],
  requirementTitles,
  designScreens,
  onNavigateDesignScreen,
  acceptanceCriteria,
  criteriaProjectId,
}: TaskInspectorProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const storeProjectId = useTaskWorkspaceStore((state) => state.projectId)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  // Tab choice is temporary UI state: switching tasks keeps it, reopening the
  // inspector (remount) returns to Details. It never touches canonical data.
  const [tab, setTab] = useState<InspectorTab>('details')

  const task = workspace?.selectedTaskId
    ? workspace.tasks.find((item) => item.id === workspace.selectedTaskId)
    : undefined
  const resolution = useMemo(
    () =>
      task
        ? resolveTaskCriteria(
            task,
            acceptanceCriteria,
            criteriaProjectId ?? storeProjectId ?? workspace?.projectId,
          )
        : EMPTY_RESOLUTION,
    [task, acceptanceCriteria, criteriaProjectId, storeProjectId, workspace?.projectId],
  )

  if (!workspace?.selectedTaskId || !task) {
    return null
  }
  const byId = new Map(workspace.tasks.map((item) => [item.id, item]))
  const completedPrerequisites = task.prerequisiteTaskIds.filter(
    (id) => byId.get(id)?.status === 'Done',
  ).length
  const dependents = workspace.tasks.filter((item) => item.prerequisiteTaskIds.includes(task.id))
  // Acceptance criterion references live in the Criteria tab as resolved
  // content; Details keeps Spec requirement and capability references.
  const references: Array<RequirementReference & { label: string }> = [
    ...task.sourceRequirementIds.map((id) => ({
      id,
      type: 'Requirement' as const,
      label: requirementTitles?.get(id) ?? id,
    })),
    ...task.featureIds.map((id) => ({
      id,
      type: 'Capability' as const,
      label: hierarchyNodes.find((node) => node.id === id)?.title ?? id,
    })),
  ]
  const owner = resolveTaskOwner(task, hierarchyNodes)
  const ownerPath = [owner.featureTitle ?? owner.ownerTitle, owner.subfeatureTitle]
    .filter(Boolean)
    .join(' / ')
  const phase = resolveTaskPhase(task, getTaskPhases(workspace))
  const linkedCount = resolution.referencedCriterionIds.length

  return (
    <aside
      aria-label="Task details"
      className="fixed inset-0 z-40 flex h-full w-full shrink-0 flex-col overflow-hidden border-l border-border bg-surface-elevated sm:inset-y-[50px] sm:left-auto sm:right-0 sm:w-[340px] lg:static lg:inset-auto lg:z-auto lg:h-full"
    >
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <p className="font-mono text-[11px] tracking-[0.06em] text-foreground-muted">
            {task.displayId}
          </p>
          <h2 className="mt-0.5 text-[14px] font-semibold text-foreground">Task details</h2>
        </div>
        <IconButton label="Close task details" size={26} tone="ghost" onClick={onClose}>
          <X className="size-3.5" aria-hidden="true" />
        </IconButton>
      </header>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === 'details' || value === 'criteria') {
            setTab(value)
          }
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="px-4 pt-4">
          <h3 className="text-[15px] leading-[21px] font-semibold text-foreground">{task.title}</h3>
          <p className="mt-1 text-[13px] leading-[18px] text-foreground-secondary">{ownerPath}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <TaskStatusIndicator
              status={task.status}
              className="text-[12px] font-medium text-foreground-secondary"
            />
            <span className="text-[12px] text-foreground-muted">
              {phase?.title ?? getGroupLabel(task.groupId)}
            </span>
            <TaskPriorityIndicator priority={task.priority} showLabel />
          </div>
          {task.reviewState.required ? (
            <div className="mt-2.5 rounded-[8px] border border-warning/30 bg-warning-subtle px-2 py-1.5 text-[12px] text-warning-text">
              <p>
                Needs review:{' '}
                {task.reviewState.reasons.join('; ') || 'Source requirements changed.'}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {onEditWithAI ? (
                  <button type="button" className="underline" onClick={() => onEditWithAI(task.id)}>
                    Ask AI
                  </button>
                ) : null}
                <button
                  type="button"
                  className="underline"
                  onClick={() =>
                    runCommand('Acknowledge task review', (current) =>
                      acknowledgeTaskReview(current, task.id),
                    )
                  }
                >
                  Acknowledge review
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="border-b border-border px-4 pt-3 pb-2.5">
          <TabsList aria-label="Task inspector sections">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="criteria">
              Criteria
              {linkedCount > 0 ? (
                <span className="text-foreground-muted">{linkedCount}</span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <TabsContent
            value="details"
            className="mt-0 space-y-5 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {task.description.trim() ? (
              <InspectorSection title="Objective">
                <p className="text-[13px] leading-[20px] text-foreground-secondary">
                  {task.description}
                </p>
              </InspectorSection>
            ) : null}

            {task.implementationScope.length > 0 ? (
              <InspectorSection title="Implementation details">
                <ul className="list-disc space-y-1 pl-4 text-[13px] leading-[20px] text-foreground-secondary">
                  {task.implementationScope.map((item, index) => (
                    <li key={`${item}-${index}`}>{item}</li>
                  ))}
                </ul>
              </InspectorSection>
            ) : null}

            {task.prerequisiteTaskIds.length > 0 ? (
              <InspectorSection
                title="Dependencies"
                meta={`${completedPrerequisites} of ${task.prerequisiteTaskIds.length} complete`}
              >
                <ul className="space-y-0.5">
                  {task.prerequisiteTaskIds.map((id) => {
                    const prerequisite = byId.get(id)
                    const completed = prerequisite?.status === 'Done'
                    const indicator = completed ? (
                      <Check className="size-3.5 text-foreground-secondary" aria-hidden="true" />
                    ) : (
                      <span className="size-3 rounded-full border border-foreground-muted" />
                    )
                    const rowContent = (
                      <>
                        <span
                          aria-hidden="true"
                          className="mt-[3px] flex size-4 shrink-0 items-center justify-center"
                        >
                          {indicator}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className="block truncate text-[13px] leading-[18px] text-foreground"
                            title={prerequisite?.title ?? 'Missing task'}
                          >
                            {prerequisite?.title ?? 'Missing task'}
                          </span>
                          <span className="mt-0.5 block text-[12px] leading-[16px] text-foreground-muted">
                            {prerequisite?.displayId ?? id} ·{' '}
                            {prerequisite ? getTaskStatusLabel(prerequisite.status) : 'Missing'}
                          </span>
                        </span>
                        {prerequisite ? (
                          <ChevronRight
                            className="mt-1 size-3.5 shrink-0 text-foreground-muted"
                            aria-hidden="true"
                          />
                        ) : null}
                      </>
                    )
                    return (
                      <li key={id}>
                        {prerequisite ? (
                          <button
                            type="button"
                            className="flex w-full min-w-0 items-start gap-2.5 rounded-[6px] px-1.5 py-1.5 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
                            onClick={() => selectTask(prerequisite.id)}
                          >
                            {rowContent}
                          </button>
                        ) : (
                          <span className="flex min-w-0 items-start gap-2.5 px-1.5 py-1.5">
                            {rowContent}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </InspectorSection>
            ) : null}

            {dependents.length > 0 ? (
              <InspectorSection title="Dependent tasks">
                <ul className="space-y-1">
                  {dependents.map((dependent) => (
                    <li key={dependent.id} className="text-[13px]">
                      <button
                        type="button"
                        className="block w-full min-w-0 truncate text-left text-foreground-secondary hover:text-accent-text focus-visible:outline-2 focus-visible:outline-accent"
                        title={dependent.title}
                        onClick={() => selectTask(dependent.id)}
                      >
                        <span className="font-mono text-[11px] text-foreground-muted">
                          {dependent.displayId}
                        </span>{' '}
                        {dependent.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </InspectorSection>
            ) : null}

            {task.verificationRequirements.length > 0 ? (
              <InspectorSection title="Verification">
                <ul className="list-disc space-y-1 pl-4 text-[13px] leading-[20px] text-foreground-secondary">
                  {task.verificationRequirements.map((item, index) => (
                    <li key={`${item}-${index}`}>{item}</li>
                  ))}
                </ul>
              </InspectorSection>
            ) : null}

            {references.length > 0 ? (
              <InspectorSection title="Source references">
                <ul className="space-y-1">
                  {references.map((reference) => (
                    <li key={`${reference.type}-${reference.id}`}>
                      <button
                        type="button"
                        className="max-w-full text-left text-[13px] text-accent-text hover:underline focus-visible:outline-2 focus-visible:outline-accent"
                        onClick={() => onNavigateRequirement(reference)}
                      >
                        <span className="text-foreground-muted">{reference.type}:</span>{' '}
                        {reference.label}
                        <ExternalLink className="ml-1 inline size-3" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </InspectorSection>
            ) : null}

            {task.designReferences && task.designReferences.length > 0 ? (
              <InspectorSection title="Design references">
                <ul className="space-y-1">
                  {task.designReferences.map((reference) => {
                    const screenName = designScreens?.get(reference.screenId)
                    const suffix = reference.relationship ? ` — ${reference.relationship}` : ''
                    return (
                      <li key={`${reference.designVersionId}-${reference.screenId}`}>
                        {screenName && onNavigateDesignScreen ? (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 text-[13px] text-accent-text hover:underline focus-visible:outline-2 focus-visible:outline-accent"
                            onClick={() => onNavigateDesignScreen(reference.screenId)}
                          >
                            {screenName}
                            <span className="text-foreground-muted">{suffix}</span>
                            <ExternalLink className="size-3" aria-hidden="true" />
                          </button>
                        ) : (
                          <span className="text-[13px] text-foreground-secondary">
                            {screenName ?? reference.screenId}
                            <span className="text-foreground-muted">{suffix}</span>
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </InspectorSection>
            ) : null}

            {task.lastStatusUpdate ? (
              <InspectorSection title="Last status update">
                <p className="text-[13px] leading-[20px] text-foreground-secondary">
                  {task.lastStatusUpdate.source === 'cli' ? 'CLI' : 'Workspace'} —{' '}
                  {new Date(task.lastStatusUpdate.updatedAt).toLocaleString()}
                  {task.lastStatusUpdate.eventId ? ` — ${task.lastStatusUpdate.eventId}` : ''}
                </p>
              </InspectorSection>
            ) : null}
          </TabsContent>

          <TabsContent
            value="criteria"
            className="mt-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <CriteriaTabContent
              resolution={resolution}
              onNavigateRequirement={onNavigateRequirement}
            />
          </TabsContent>
        </div>
      </Tabs>

      {onEditWithAI ? (
        <footer className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-3">
          <Button size="sm" className="gap-1.5" onClick={() => onEditWithAI(task.id)}>
            <MessageSquareText className="size-3.5" aria-hidden="true" />
            Revise with AI
          </Button>
        </footer>
      ) : null}
    </aside>
  )
}

function CriteriaTabContent({
  resolution,
  onNavigateRequirement,
}: {
  resolution: TaskCriteriaResolution
  onNavigateRequirement: (reference: RequirementReference) => void
}) {
  const { status, criteria, missingCriterionIds, referencedCriterionIds } = resolution

  if (referencedCriterionIds.length === 0) {
    return (
      <div>
        <h4 className="text-[13px] font-medium text-foreground">No linked acceptance criteria</h4>
        <p className="mt-1 text-[12.5px] leading-[18px] text-foreground-secondary">
          This task has no direct acceptance criterion references.
        </p>
      </div>
    )
  }

  if (status === 'unavailable') {
    return (
      <div>
        <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-foreground-secondary">
          Linked acceptance criteria
        </h4>
        <p className="mt-1.5 text-[12.5px] leading-[18px] text-foreground-secondary">
          Acceptance Criteria content is not available yet.
        </p>
        <ul className="mt-2 space-y-1">
          {referencedCriterionIds.map((id) => (
            <li key={id} className="font-mono text-[12px] text-foreground-muted">
              {id}
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-foreground-secondary">
          Linked acceptance criteria
        </h4>
        <span className="text-[12px] text-foreground-muted">{criteria.length}</span>
      </div>
      <div className="mt-1 divide-y divide-border">
        {criteria.map((criterion) => (
          <LinkedCriterionEntry
            key={criterion.id}
            criterion={criterion}
            onNavigateRequirement={onNavigateRequirement}
          />
        ))}
        {missingCriterionIds.map((id) => (
          <div key={id} className="py-4 first:pt-3 last:pb-0">
            <p className="font-mono text-[11px] text-foreground-muted">{id}</p>
            <h5 className="mt-0.5 text-[13.5px] leading-[19px] font-medium text-foreground">
              Criterion unavailable
            </h5>
            <p className="mt-1.5 text-[13px] leading-[20px] text-foreground-secondary">
              This reference no longer resolves in the current Acceptance Criteria document.
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

function LinkedCriterionEntry({
  criterion,
  onNavigateRequirement,
}: {
  criterion: AcceptanceCriterion
  onNavigateRequirement: (reference: RequirementReference) => void
}) {
  const scenarioLines = [
    { label: 'Given', text: criterion.givenText },
    { label: 'When', text: criterion.whenText },
    { label: 'Then', text: criterion.thenText },
  ].filter((line) => line.text.trim().length > 0)
  const isRuleWithStatement =
    criterion.criterionKind === 'rule' && Boolean(criterion.statement?.trim())

  return (
    <section className="py-4 first:pt-3 last:pb-0">
      <p className="font-mono text-[11px] tracking-[0.06em] text-foreground-muted">
        {criterion.displayId || criterion.id}
      </p>
      <h5 className="mt-0.5 text-[13.5px] leading-[19px] font-medium text-foreground">
        {criterion.title}
      </h5>

      <div className="mt-2 space-y-1.5 text-[13px] leading-[20px] text-foreground-secondary">
        {isRuleWithStatement ? (
          <p>{criterion.statement}</p>
        ) : scenarioLines.length > 0 ? (
          <>
            {scenarioLines.map((line) => (
              <p key={line.label}>
                <strong className="text-[12px] font-medium text-foreground">{line.label}</strong>{' '}
                {line.text}
              </p>
            ))}
          </>
        ) : criterion.statement?.trim() ? (
          <p>{criterion.statement}</p>
        ) : null}
        {criterion.additionalConditions.map((condition) => (
          <p key={condition.id}>
            <strong className="text-[12px] font-medium text-foreground">And</strong>{' '}
            <span className="text-foreground-muted">({condition.phase})</span> {condition.text}
          </p>
        ))}
      </div>

      {criterion.details && criterion.details.length > 0 ? (
        <div className="ac-rich-compact mt-3">
          <AcDocumentBlocks blocks={criterion.details} />
        </div>
      ) : null}

      <button
        type="button"
        className="mt-2.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-accent-text hover:underline focus-visible:outline-2 focus-visible:outline-accent"
        onClick={() => onNavigateRequirement({ id: criterion.id, type: 'Acceptance criterion' })}
      >
        View criterion
        <ArrowUpRight className="size-3.5" aria-hidden="true" />
      </button>
    </section>
  )
}

function InspectorSection({
  title,
  meta,
  children,
}: {
  title: string
  meta?: string
  children: React.ReactNode
}) {
  return (
    <section>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-foreground-secondary">
          {title}
        </h4>
        {meta ? <span className="text-[12px] text-foreground-muted">{meta}</span> : null}
      </div>
      {children}
    </section>
  )
}
