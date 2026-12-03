// TUFFUI (https://tuffui.com) · MIT License · Copyright (c) 2026 TUFFUI contributors
// Free to use. If it helps you, you can support it: https://ko-fi.com/yurigokoryan
// Adapted for Specenter: one ordered conversation log. Text, tool calls, and
// verification results render in the exact order they happened, and streamed
// text grows inside its own block instead of reordering earlier entries.
import { MotionConfig, motion } from 'motion/react'
import claudeLogo from '@/assets/logos/claude.svg'
import type { SimulationBlock } from '../agent-simulation'
import { EASE_OUT } from '../primitives'
import { AgentTerminal } from './terminal-output'
import { AgentToolRow } from './tool-call'

const enter = { duration: 0.2, ease: EASE_OUT }

/** Ordered agent transcript, adapted from TuffUI's ChatThread. */
export function AgentConversation({ timeline }: { timeline: readonly SimulationBlock[] }) {
  const streaming = timeline.some((block) => block.kind === 'text' && block.streaming)

  return (
    <MotionConfig reducedMotion="user">
      <div
        role="log"
        aria-label="Agent conversation"
        aria-busy={streaming}
        className="flex flex-col gap-1.5"
      >
        {timeline.map((block) => {
          if (block.kind === 'text') {
            return block.role === 'user' ? (
              <motion.article
                key={block.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={enter}
                className="ms-auto max-w-[88%] rounded-2xl rounded-se-md bg-surface-secondary px-2.5 py-1.5 text-[10px] leading-[14px] text-foreground"
              >
                {block.content}
              </motion.article>
            ) : (
              <motion.article
                key={block.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={enter}
                className="flex gap-2"
              >
                {/*
                 * The illustrated external coding agent, shown with the vendor's
                 * verified brand mark in its own colour: the identity of the
                 * agent that receives the handoff, not the Specenter model.
                 */}
                <img
                  src={claudeLogo}
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  className="mt-0.5 size-4 shrink-0 object-contain"
                />
                <p className="min-w-0 flex-1 text-[10px] leading-[14.5px] text-foreground-secondary">
                  {block.content}
                </p>
              </motion.article>
            )
          }

          if (block.kind === 'verification') {
            return <AgentTerminal key={block.id} verification={block.verification} />
          }

          return <AgentToolRow key={block.id} call={block.call} />
        })}
      </div>
    </MotionConfig>
  )
}
