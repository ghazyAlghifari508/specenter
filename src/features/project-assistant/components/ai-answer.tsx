import {
  Check,
  ChevronDown,
  CircleAlert,
  CircleSlash,
  Copy,
  FilePenLine,
  FileSearch,
  ListChecks,
  Loader2,
  PanelsTopLeft,
  RotateCcw,
  Save,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { copyText } from '@/lib/clipboard'
import type { ProjectAssistantExecutionStep } from '@/schemas/project-assistant'
import { AssistantMarkdown } from './assistant-markdown'

/**
 * Adapted from Knowns UI AI Answer (MIT, https://knowns-ui.com/docs/ai-answer).
 *
 * Keeps the capabilities that serve Specenter's workspace assistant — thinking
 * state, streamed Markdown, expandable execution steps, copy, and contextual
 * regenerate — and removes sources, citations, suggestions, question headings,
 * outer cards, and feedback controls. Styling uses Specenter tokens and
 * typography; animations respect reduced motion.
 */
export type AiAnswerStatus = 'thinking' | 'streaming' | 'done' | 'stopped' | 'error'

export type AiAnswerStep = ProjectAssistantExecutionStep

export interface AiAnswerProps {
  text: string
  status?: AiAnswerStatus
  steps?: readonly AiAnswerStep[]
  onRegenerate?: () => void
  regenerateLabel?: string
  /** Further recovery next to, or instead of, a retry. */
  actions?: ReactNode
  meta?: ReactNode
  className?: string
}

const STEP_KIND_ICONS: Record<NonNullable<AiAnswerStep['kind']>, LucideIcon> = {
  context: FileSearch,
  plan: ListChecks,
  write: FilePenLine,
  design: PanelsTopLeft,
  save: Save,
}

const STEP_TONES: Record<AiAnswerStep['state'], string> = {
  pending: 'text-foreground-muted',
  active: 'text-foreground',
  complete: 'text-foreground-secondary',
  error: 'text-danger-text',
  cancelled: 'text-foreground-muted',
}

/** Outcomes are written out so they never depend on icon or color alone. */
const STEP_OUTCOMES: Partial<Record<AiAnswerStep['state'], string>> = {
  error: 'Failed',
  cancelled: 'Stopped',
}

function stepIcon({ kind, state }: AiAnswerStep): LucideIcon {
  if (state === 'error') return CircleAlert
  if (state === 'cancelled') return CircleSlash
  if (state === 'complete') return Check
  if (state === 'active') return Loader2
  return kind ? STEP_KIND_ICONS[kind] : FileSearch
}

/**
 * The list is open while there is something to follow or an interruption to
 * understand, and settles into one line once everything completed. An explicit
 * choice by the user always wins.
 *
 * Only the active step moves: a spinner beside its label and a slow shimmer
 * across the text that is still being produced. A step keeps its row, weight and
 * icon box in every state, so a transition only fades color and the new icon.
 * Nothing here invents progress the label does not already report.
 */
function ExecutionSteps({ steps }: { steps: readonly AiAnswerStep[] }) {
  const [choice, setChoice] = useState<boolean | null>(null)
  const open = choice ?? steps.some((step) => step.state !== 'complete')
  return (
    <details open={open} data-testid="ai-answer-steps">
      <summary
        onClick={(event) => {
          event.preventDefault()
          setChoice(!open)
        }}
        className="inline-flex cursor-pointer list-none items-center gap-1 rounded-[4px] text-[12px] leading-[18px] font-medium text-foreground-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden"
      >
        <span>Steps</span>
        <ChevronDown
          className={`size-3.5 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </summary>
      <ol className="mt-1 space-y-1">
        {steps.map((step) => {
          const active = step.state === 'active'
          const Icon = stepIcon(step)
          const outcome = STEP_OUTCOMES[step.state]
          return (
            <li
              key={step.id ?? step.label}
              className={`flex items-start gap-2 text-[12px] leading-[18px] transition-colors duration-200 motion-reduce:transition-none ${STEP_TONES[step.state]}`}
              data-step-state={step.state}
              aria-current={active ? 'step' : undefined}
            >
              <span
                key={step.state}
                className="step-icon-enter flex h-[18px] shrink-0 items-center"
                aria-hidden="true"
              >
                <Icon className={active ? 'size-3.5 motion-safe:animate-spin' : 'size-3.5'} />
              </span>
              <span className={`min-w-0 tabular-nums ${active ? 'step-label-shimmer' : ''}`}>
                {step.label}
              </span>
              {outcome ? <span className="shrink-0">{outcome}</span> : null}
            </li>
          )
        })}
      </ol>
    </details>
  )
}

export function AiAnswer({
  text,
  status = 'done',
  steps,
  onRegenerate,
  regenerateLabel = 'Retry',
  actions,
  meta,
  className,
}: AiAnswerProps) {
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<number | null>(null)
  const busy = status === 'thinking' || status === 'streaming'
  const showThinking = status === 'thinking' && text.trim().length === 0

  useEffect(() => {
    return () => {
      clearTimeout(copyTimer.current ?? undefined)
    }
  }, [])

  async function handleCopy() {
    if (!text.trim()) return
    try {
      const result = await copyText(text)
      if (!result.copied) return
      setCopied(true)
      clearTimeout(copyTimer.current ?? undefined)
      copyTimer.current = window.setTimeout(() => setCopied(false), 1_600)
    } catch {
      // Copy failure leaves the control ready for another attempt.
    }
  }

  const hasActions =
    text.trim().length > 0 || Boolean(onRegenerate) || Boolean(actions) || Boolean(meta)

  return (
    <div
      className={className ?? 'space-y-2'}
      data-ai-answer-status={status}
      aria-busy={busy || undefined}
    >
      {steps && steps.length > 0 ? <ExecutionSteps steps={steps} /> : null}
      {showThinking ? (
        <div className="space-y-2 py-0.5" data-testid="ai-answer-thinking">
          <span className="sr-only">Thinking</span>
          <span className="block h-3.5 w-11/12 rounded-[4px] bg-surface-subtle motion-safe:animate-pulse" />
          <span className="block h-3.5 w-9/12 rounded-[4px] bg-surface-subtle motion-safe:animate-pulse" />
          <span className="block h-3.5 w-7/12 rounded-[4px] bg-surface-subtle motion-safe:animate-pulse" />
        </div>
      ) : null}
      {text.trim().length > 0 ? (
        <div data-testid="ai-answer-text">
          <AssistantMarkdown content={text} />
        </div>
      ) : null}
      {hasActions && !busy ? (
        <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[12px] leading-[18px] text-foreground-muted">
          {text.trim().length > 0 ? (
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label={copied ? 'Response copied' : 'Copy response'}
              className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-1 font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              {copied ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          ) : null}
          {onRegenerate ? (
            <button
              type="button"
              onClick={onRegenerate}
              className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-1 font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{regenerateLabel}</span>
            </button>
          ) : null}
          {actions}
          {meta ? <span className="ml-auto">{meta}</span> : null}
        </div>
      ) : null}
    </div>
  )
}
