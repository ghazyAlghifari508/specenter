import { useEffect, useRef } from 'react'
import { useInView } from '@/features/landing/lib/use-in-view'
import { ImplementationBoard } from './implementation-board'
import { useArtifactPlayback } from './sequence'
import { AgentConversation } from './tuffui/agent-conversation'
import { AgentStatus } from './tuffui/agent-status'
import { AgentFileChanges } from './tuffui/file-changes'
import { useAgentSimulation } from './use-agent-simulation'

const LABEL =
  'Illustration: an external coding agent reads the Expense Tracker planning documents, implements the shared implementation tasks, fails a validation check on the expense form, corrects it, and keeps the implementation board synchronized. This is a simulated example, not a live agent connection.'

export function AgentHandoffIllustration() {
  const { reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible
  const { state, columns, progress } = useAgentSimulation({ active, reducedMotion })
  const scroller = useRef<HTMLDivElement | null>(null)
  const following = useRef(true)

  useEffect(() => {
    following.current = true
  }, [progress.completed])

  useEffect(() => {
    const node = scroller.current
    if (node && following.current) {
      node.scrollTop = node.scrollHeight
    }
  }, [state.timeline.length, state.fileChanges.length])

  return (
    <div
      ref={ref}
      role="img"
      aria-label={LABEL}
      data-artifact-paused={!active ? 'true' : undefined}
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
          onScroll={(event) => {
            const node = event.currentTarget
            following.current = node.scrollHeight - node.scrollTop - node.clientHeight < 28
          }}
          className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <AgentConversation timeline={state.timeline} />
          <AgentFileChanges changes={state.fileChanges} />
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
