import { Check, ChevronRight, ExternalLink, MessageSquareText, X } from 'lucide-react'
import { Button, IconButton } from '@/components/ui/button'
import type { FeatureHierarchyNode } from '@/features/feature-canvas/domain/hierarchy-schema'
import { acknowledgeTaskReview } from '../domain/task-commands'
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
  type: 'Requirement' | 'Acceptance criterion' | 'Feature'
}

export interface TaskInspectorProps {
  onEditWithAI: (taskId: string) => void
  onNavigateRequirement: (reference: RequirementReference) => void
  onClose: () => void
  hierarchyNodes?: readonly FeatureHierarchyNode[]
  designScreens?: ReadonlyMap<string, string>
  onNavigateDesignScreen?: (screenId: string) => void
}

/**
 * Shared Task Detail surface for Canvas, List, and Kanban (R38.20 §31).
 * Renders only canonical task metadata that exists: actual feature/subfeature
 * ownership, phase, priority, status, objective, implementation scope,
 * dependencies, verification, and source references.
 */
export function TaskInspector({
  onEditWithAI,
  onNavigateRequirement,
  onClose,
  hierarchyNodes = [],
  designScreens,
  onNavigateDesignScreen,
}: TaskInspectorProps) {
  const workspace = useTaskWorkspaceStore((state) => state.workspace)
  const runCommand = useTaskWorkspaceStore((state) => state.runCommand)
  const selectTask = useTaskWorkspaceStore((state) => state.selectTask)
  if (!workspace?.selectedTaskId) {
    return null
  }
  const task = workspace.tasks.find((item) => item.id === workspace.selectedTaskId)
  if (!task) {
    return null
  }
  const byId = new Map(workspace.tasks.map((item) => [item.id, item]))
  const completedPrerequisites = task.prerequisiteTaskIds.filter(
    (id) => byId.get(id)?.status === 'Done',
  ).length
  const dependents = workspace.tasks.filter((item) => item.prerequisiteTaskIds.includes(task.id))
  const references: RequirementReference[] = [
    ...task.sourceRequirementIds.map((id) => ({ id, type: 'Requirement' as const })),
    ...task.sourceCriterionIds.map((id) => ({ id, type: 'Acceptance criterion' as const })),
    ...task.featureIds.map((id) => ({ id, type: 'Feature' as const })),
  ]
  const owner = resolveTaskOwner(task, hierarchyNodes)
  const ownerPath = [owner.featureTitle ?? owner.ownerTitle, owner.subfeatureTitle]
    .filter(Boolean)
    .join(' / ')
  const phase = resolveTaskPhase(task, getTaskPhases(workspace))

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

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <div>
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
                <button type="button" className="underline" onClick={() => onEditWithAI(task.id)}>
                  Ask AI
                </button>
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
                    className="min-w-0 truncate text-left text-foreground-secondary hover:text-accent-text focus-visible:outline-2 focus-visible:outline-accent"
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
                    className="inline-flex items-center gap-1 text-[13px] text-accent-text hover:underline"
                    onClick={() => onNavigateRequirement(reference)}
                  >
                    <span className="text-foreground-muted">{reference.type}:</span> {reference.id}
                    <ExternalLink className="size-3" aria-hidden="true" />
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
                        className="inline-flex items-center gap-1 text-[13px] text-accent-text hover:underline"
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
      </div>

      <footer className="flex flex-wrap items-center gap-1.5 border-t border-border px-4 py-3">
        <Button size="sm" className="gap-1.5" onClick={() => onEditWithAI(task.id)}>
          <MessageSquareText className="size-3.5" aria-hidden="true" />
          Revise with AI
        </Button>
      </footer>
    </aside>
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
