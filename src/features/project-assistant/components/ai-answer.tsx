import { Check, ChevronDown, Copy, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { copyText } from '@/lib/clipboard'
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

export interface AiAnswerStep {
  label: string
  state: 'pending' | 'active' | 'complete' | 'error'
}

export interface AiAnswerProps {
  text: string
  status?: AiAnswerStatus
  steps?: readonly AiAnswerStep[]
  onRegenerate?: () => void
  regenerateLabel?: string
  meta?: ReactNode
  className?: string
}

function stepGlyph(state: AiAnswerStep['state']): ReactNode {
  if (state === 'complete')
    return <Check className="size-3 text-foreground-muted" aria-hidden="true" />
  if (state === 'active') {
    return (
      <span
        className="block size-1.5 rounded-full bg-accent motion-safe:animate-pulse"
        aria-hidden="true"
      />
    )
  }
  if (state === 'error') {
    return <span className="block size-1.5 rounded-full bg-danger" aria-hidden="true" />
  }
  return <span className="block size-1.5 rounded-full bg-border" aria-hidden="true" />
}

function ExecutionSteps({ steps }: { steps: readonly AiAnswerStep[] }) {
  const active =
    steps.find((step) => step.state === 'active') ??
    steps.find((step) => step.state === 'error') ??
    steps[steps.length - 1]
  if (!active) return null
  return (
    <details className="group" data-testid="ai-answer-steps">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[12px] leading-[18px] font-medium text-foreground-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
        <ChevronDown
          className="size-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden="true"
        />
        <span>{active.state === 'active' ? active.label : 'Execution steps'}</span>
      </summary>
      <ol className="mt-1.5 space-y-1 pl-0.5">
        {steps.map((step) => (
          <li
            key={step.label}
            className="flex items-center gap-2 text-[12px] leading-[18px] text-foreground-secondary"
            data-step-state={step.state}
          >
            <span className="flex size-3.5 items-center justify-center">
              {stepGlyph(step.state)}
            </span>
            <span>{step.label}</span>
          </li>
        ))}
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

  const hasActions = text.trim().length > 0 || Boolean(onRegenerate) || Boolean(meta)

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
      {status === 'streaming' ? (
        <span
          className="block h-[2px] w-8 rounded-full bg-foreground-muted/60 motion-safe:animate-pulse"
          aria-hidden="true"
          data-testid="ai-answer-cursor"
        />
      ) : null}
      {hasActions && !busy ? (
        <div className="flex items-center gap-1 pt-0.5 text-[12px] leading-[18px] text-foreground-muted">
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
          {meta ? <span className="ml-auto">{meta}</span> : null}
        </div>
      ) : null}
    </div>
  )
}
