// TUFFUI (https://tuffui.com) · MIT License · Copyright (c) 2026 TUFFUI contributors
// Free to use. If it helps you, you can support it: https://ko-fi.com/yurigokoryan
// Adapted for Specenter: compact, presentation-only, and themed with the
// existing Specenter semantic tokens instead of the TuffUI theme sheet.
import { Sparkles } from 'lucide-react'
import { MotionConfig, motion } from 'motion/react'
import type { SimulationMessage } from '../agent-simulation'
import { EASE_OUT } from '../primitives'

/**
 * Compact adaptation of TuffUI's ChatThread. The composer, timestamps, and
 * jump-to-latest affordance are intentionally omitted: this is an automatic
 * illustration, not an interactive conversation surface.
 */
export function AgentThread({ messages }: { messages: readonly SimulationMessage[] }) {
  return (
    <MotionConfig reducedMotion="user">
      <div role="log" aria-label="Agent conversation" className="flex flex-col gap-2">
        {messages.map((message) =>
          message.role === 'user' ? (
            <motion.article
              key={message.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="ms-auto max-w-[88%] rounded-2xl rounded-se-md bg-surface-secondary px-2.5 py-1.5 text-[10px] leading-[14px] text-foreground"
            >
              {message.text}
            </motion.article>
          ) : (
            <motion.article
              key={message.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="flex gap-2"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"
              >
                <Sparkles className="size-2.5" />
              </span>
              <p className="min-w-0 flex-1 text-[10px] leading-[14.5px] text-foreground-secondary">
                {message.text}
              </p>
            </motion.article>
          ),
        )}
      </div>
    </MotionConfig>
  )
}
