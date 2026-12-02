import { Check, FileText, ListChecks } from 'lucide-react'
import { motion, MotionConfig } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import { EASE_OUT } from '../artifacts/primitives'
import { AgentConversation } from '../artifacts/tuffui/agent-conversation'
import { useAutoFollow } from '../lib/use-auto-follow'
import { WorkflowFrame, WorkflowLabel, WorkflowOutcome } from './comparison-chrome'
import {
  COMPARISON_IDEA,
  SPECENTER_ARTIFACTS,
  SPECENTER_OUTCOME,
  type ComparisonOption,
} from './comparison-content'
import type { PlannedQuestion, SpecenterWorkflowState } from './comparison-sequence'
import { cn } from '@/lib/cn'

const LABEL =
  'Illustration: Specenter clarifying the salon booking product - website type, booking flow, staff overlap, and service duration - then producing the product requirements, acceptance criteria, and implementation tasks before the coding agent reads them.'

const ARTIFACT_ICONS: Record<(typeof SPECENTER_ARTIFACTS)[number]['kind'], LucideIcon> = {
  document: FileText,
  checklist: ListChecks,
}

function SelectionMark({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-3.5 shrink-0 items-center justify-center rounded-full border transition-colors duration-200',
        selected ? 'border-accent bg-accent text-accent-foreground' : 'border-border-strong',
      )}
    >
      {selected ? (
        <motion.span
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className="flex items-center justify-center"
        >
          <Check className="size-2" strokeWidth={3} />
        </motion.span>
      ) : null}
    </span>
  )
}

function OptionRow({
  option,
  answer,
  answered,
  divided,
}: {
  option: ComparisonOption
  answer: string
  answered: boolean
  divided: boolean
}) {
  const selected = answered && option.label === answer
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 px-2.5 py-2 transition-colors duration-200',
        divided && 'border-t border-border-subtle',
        selected ? 'bg-accent-soft/40' : undefined,
      )}
    >
      <span
        className={cn(
          'min-w-0 truncate text-[11.5px]',
          selected ? 'text-foreground' : 'text-foreground-secondary',
        )}
      >
        {option.label}
      </span>
      <SelectionMark selected={selected} />
    </div>
  )
}

function PlannedQuestionCard({ planned }: { planned: PlannedQuestion }) {
  const { question, answered } = planned

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      className="rounded-[10px] border border-border-subtle bg-surface p-2.5"
    >
      <p className="text-[11.5px] leading-[16px] text-foreground">{question.prompt}</p>
      {question.options ? (
        <div className="mt-2 overflow-hidden rounded-[8px] border border-border-subtle">
          {question.options.map((option, index) => (
            <OptionRow
              key={option.id}
              option={option}
              answer={question.answer}
              answered={answered}
              divided={index > 0}
            />
          ))}
        </div>
      ) : answered ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-[8px] bg-accent-soft/40 px-2.5 py-2 text-[11.5px] leading-[16px] text-foreground">
          <Check
            className="mt-0.5 size-3 shrink-0 text-accent"
            strokeWidth={3}
            aria-hidden="true"
          />
          <span className="min-w-0">{question.answer}</span>
        </p>
      ) : null}
    </motion.div>
  )
}

function PlanningArtifacts() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      className="overflow-hidden rounded-[10px] border border-border-subtle"
    >
      {SPECENTER_ARTIFACTS.map((artifact) => {
        const Icon = ARTIFACT_ICONS[artifact.kind]
        return (
          <div
            key={artifact.id}
            className="flex items-center gap-2.5 border-b border-border-subtle bg-surface px-2.5 py-2 last:border-b-0"
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-surface-subtle text-foreground-secondary">
              <Icon className="size-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-mono text-[10.5px] text-foreground">
                {artifact.name}
              </span>
              <span className="block truncate text-[10px] text-foreground-muted">
                {artifact.label}
              </span>
            </span>
          </div>
        )
      })}
    </motion.div>
  )
}

/** Right workflow: clarification, structured artifacts, then the agent handoff. */
export function SpecenterPlanningPreview({
  cycle,
  idea,
  questions,
  artifacts,
  blocks,
  outcome,
}: SpecenterWorkflowState & { cycle: number }) {
  const followKey = [
    idea ? 1 : 0,
    questions.length,
    questions.filter((planned) => planned.answered).length,
    artifacts ? 1 : 0,
    outcome ? 1 : 0,
    blocks.length,
    blocks.reduce((total, block) => total + (block.kind === 'text' ? block.content.length : 0), 0),
  ].join(':')
  const { ref, onScroll } = useAutoFollow<HTMLDivElement>(followKey, cycle)

  return (
    <MotionConfig reducedMotion="user">
      <WorkflowFrame label={LABEL} meta="Project planning" scrollerRef={ref} onScroll={onScroll}>
        {idea ? (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className="rounded-[10px] border border-border-subtle bg-surface px-3 py-2"
          >
            <WorkflowLabel>Your idea</WorkflowLabel>
            <p className="mt-1 text-[12px] leading-[17px] text-foreground">{COMPARISON_IDEA}</p>
          </motion.div>
        ) : null}

        {questions.length > 0 ? (
          <section className="mt-3">
            <WorkflowLabel>Clarifying questions</WorkflowLabel>
            <div className="mt-1.5 space-y-2">
              {questions.map((planned) => (
                <PlannedQuestionCard key={planned.question.id} planned={planned} />
              ))}
            </div>
          </section>
        ) : null}

        {artifacts ? (
          <section className="mt-3">
            <WorkflowLabel>Planning artifacts</WorkflowLabel>
            <div className="mt-1.5">
              <PlanningArtifacts />
            </div>
          </section>
        ) : null}

        {blocks.length > 0 ? (
          <section className="mt-3">
            <WorkflowLabel>Agent handoff</WorkflowLabel>
            <div className="mt-1.5">
              <AgentConversation timeline={blocks} agentIdentity="claude" />
            </div>
          </section>
        ) : null}

        {outcome ? (
          <WorkflowOutcome title={SPECENTER_OUTCOME.title} text={SPECENTER_OUTCOME.text} />
        ) : null}
      </WorkflowFrame>
    </MotionConfig>
  )
}
