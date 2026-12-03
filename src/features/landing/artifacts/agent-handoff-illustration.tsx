import { useAutoFollow } from '@/features/landing/lib/use-auto-follow'
import { useInView } from '@/features/landing/lib/use-in-view'
import { ImplementationBoard } from './implementation-board'
import { useArtifactPlayback } from './sequence'
import { AgentConversation } from './tuffui/agent-conversation'
import { AgentStatus } from './tuffui/agent-status'
import { useAgentSimulation } from './use-agent-simulation'

const LABEL =
  'Illustration: an external coding agent reads the Expense Tracker planning documents, implements the shared implementation tasks, fails a validation check on the expense form, corrects it, and keeps the implementation board synchronized. This is a simulated example, not a live agent connection.'

/**
 * The transcript grows while a response streams, so it is followed in steps of
 * roughly one line instead of once per revealed character.
 */
const FOLLOW_STEP_CHARACTERS = 24

export function AgentHandoffIllustration() {
  const { reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible
  const { state, columns, progress, cycle } = useAgentSimulation({ active, reducedMotion })

  // A new cycle re-arms following and sends the transcript back to the top, so
  // the restarted run is read from its first entry instead of the previous
  // cycle's scroll offset.
  const transcriptLength = state.timeline.reduce(
    (total, block) => total + (block.kind === 'text' ? block.content.length : 0),
    0,
  )
  const { ref: scroller, onScroll } = useAutoFollow<HTMLDivElement>(
    Math.floor(transcriptLength / FOLLOW_STEP_CHARACTERS),
    cycle,
  )

  return (
    <div
      ref={ref}
      role="img"
      aria-label={LABEL}
      data-artifact-idle={!active ? 'true' : undefined}
      className="flex flex-col gap-2 lg:h-[400px] lg:flex-row"
    >
      <div className="flex h-[300px] min-h-0 flex-col overflow-hidden rounded-[10px] border border-border-subtle bg-background lg:h-full lg:w-[42%]">
        <div className="flex h-[28px] shrink-0 items-center justify-between border-b border-border-subtle px-2.5">
          <span className="text-[11px] font-medium text-foreground">Coding agent</span>
          <span className="flex items-baseline gap-1.5 font-mono text-[9px] text-foreground-muted">
            <span>Expense Tracker</span>
            <span className="text-[8px]">Example simulation</span>
          </span>
        </div>

        <div
          ref={scroller}
          onScroll={onScroll}
          className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <AgentConversation timeline={state.timeline} />
        </div>

        <div className="shrink-0 border-t border-border-subtle">
          <AgentStatus data={state.status} />
        </div>
      </div>

      <div className="flex h-[300px] min-h-0 flex-col overflow-hidden rounded-[10px] border border-border-subtle bg-background p-2 lg:h-full lg:flex-1">
        <div className="flex shrink-0 items-baseline justify-between gap-2 px-0.5 pb-1.5">
          <p className="text-[8.5px] font-medium tracking-[0.06em] text-foreground-muted uppercase">
            Implementation board
          </p>
          <p className="font-mono text-[8px] text-foreground-muted tabular-nums">
            {progress.completed}/{progress.total} verified
          </p>
        </div>
        <ImplementationBoard columns={columns} />
      </div>
    </div>
  )
}
