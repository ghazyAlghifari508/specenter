import type { SimulationBlock } from '../artifacts/agent-simulation'
import { AgentConversation } from '../artifacts/tuffui/agent-conversation'
import { useAutoFollow } from '../lib/use-auto-follow'
import { WorkflowFrame, WorkflowOutcome } from './comparison-chrome'
import { DIRECT_OUTCOME } from './comparison-content'

const LABEL =
  'Illustration: a coding agent implementing a website from the vague prompt "I want to build a website", then revising the booking form, the appointment schema, and the availability checks as the salon booking requirements arrive as corrections.'

/** Left workflow: a real agent conversation that discovers requirements while coding. */
export function DirectPromptingPreview({
  blocks,
  outcome,
  cycle,
}: {
  blocks: readonly SimulationBlock[]
  outcome: boolean
  cycle: number
}) {
  const followKey = `${blocks.length}:${blocks.reduce(
    (total, block) => total + (block.kind === 'text' ? block.content.length : 0),
    0,
  )}:${outcome ? 1 : 0}`
  const { ref, onScroll } = useAutoFollow<HTMLDivElement>(followKey, cycle)

  return (
    <WorkflowFrame label={LABEL} meta="Coding agent" scrollerRef={ref} onScroll={onScroll}>
      <AgentConversation timeline={blocks} agentIdentity="claude" />
      {outcome ? <WorkflowOutcome title={DIRECT_OUTCOME.title} text={DIRECT_OUTCOME.text} /> : null}
    </WorkflowFrame>
  )
}
