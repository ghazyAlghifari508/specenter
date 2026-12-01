import { useEffect, useRef } from 'react'
import { useInView } from '@/features/landing/lib/use-in-view'
import { cn } from '@/lib/cn'
import { ImplementationBoard } from './implementation-board'
import { ARTIFACT_STAGE_HEIGHT, ArtifactPreviewFrame } from './primitives'
import { useArtifactPlayback } from './sequence'
import { AgentStatus } from './tuffui/agent-status'
import { AgentThread } from './tuffui/agent-thread'
import { AgentFileChanges } from './tuffui/file-changes'
import { AgentTerminal } from './tuffui/terminal-output'
import { AgentToolList } from './tuffui/tool-call'
import { useAgentSimulation } from './use-agent-simulation'

const LABEL =
  'Illustration: an external coding agent reads the Expense Tracker planning documents, implements the shared implementation tasks, fails a validation check on the expense form, fixes it, and keeps the implementation board synchronized. This is a simulated example, not a live agent connection.'

export function AgentHandoffIllustration() {
  const { paused, reducedMotion, documentVisible } = useArtifactPlayback()
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.1 })
  const active = inView && documentVisible
  const { state, columns, progress } = useAgentSimulation({ active, paused, reducedMotion })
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
  }, [state.activities.length, state.fileChanges.length, state.messages.length, state.verification])

  return (
    <div ref={ref} data-artifact-paused={!active || paused ? 'true' : undefined}>
      <ArtifactPreviewFrame surface="panel">
        <div className={cn('relative', ARTIFACT_STAGE_HEIGHT)}>
          <div
            role="img"
            aria-label={LABEL}
            className="flex h-full w-full flex-col overflow-hidden rounded-[9px] border border-border-subtle bg-background"
          >
            <div className="flex h-[26px] shrink-0 items-center justify-between border-b border-border-subtle px-2.5">
              <span className="text-[11px] font-medium text-foreground">Coding agent</span>
              <span className="flex items-baseline gap-1.5 font-mono text-[9px] text-foreground-muted">
                <span>Expense Tracker</span>
                <span className="text-[8px]">Example simulation</span>
              </span>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              <div
                ref={scroller}
                onScroll={(event) => {
                  const node = event.currentTarget
                  following.current = node.scrollHeight - node.scrollTop - node.clientHeight < 28
                }}
                aria-hidden="true"
                className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <AgentThread messages={state.messages} />
                <AgentToolList activities={state.activities} />
                <AgentFileChanges changes={state.fileChanges} />
                <AgentTerminal verification={state.verification} />
              </div>

              <div className="shrink-0 border-t border-border-subtle">
                <AgentStatus data={state.status} />
              </div>

              <div className="shrink-0 border-t border-border-subtle px-2 pt-1 pb-1.5">
                <div className="flex items-baseline justify-between gap-2 px-0.5">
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
          </div>
        </div>
      </ArtifactPreviewFrame>
    </div>
  )
}
