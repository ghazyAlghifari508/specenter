// TUFFUI (https://tuffui.com) · MIT License · Copyright (c) 2026 TUFFUI contributors
// Free to use. If it helps you, you can support it: https://ko-fi.com/yurigokoryan
// Adapted for Specenter: compact, non-interactive agent status strip.
import { AlertTriangle, Check, Circle } from 'lucide-react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import type { SimulationStatus } from '../agent-simulation'
import { EASE_OUT } from '../primitives'

const enter = { duration: 0.22, ease: EASE_OUT }
const leave = { duration: 0.14, ease: EASE_OUT }

function Indicator({ state }: { state: SimulationStatus['state'] }) {
  if (state === 'done') {
    return <Circle className="size-2.5 shrink-0 fill-success text-success" aria-hidden="true" />
  }
  return (
    <span className="relative flex size-4 shrink-0 items-center justify-center">
      <AnimatePresence initial={false} mode="popLayout">
        {state === 'working' ? (
          <motion.span
            key="working"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex gap-[2.5px]"
          >
            {[0, 1, 2].map((index) => (
              <motion.span
                key={index}
                className="size-[4px] rounded-full bg-accent"
                animate={{ opacity: [0.25, 1, 0.25] }}
                transition={{
                  duration: 1,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: index * 0.16,
                }}
              />
            ))}
          </motion.span>
        ) : (
          <motion.span
            key={state}
            aria-hidden="true"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={enter}
            className={
              state === 'error'
                ? 'flex size-4 items-center justify-center rounded-full bg-danger-soft text-danger-text'
                : 'flex size-4 items-center justify-center rounded-full bg-success-subtle text-success'
            }
          >
            {state === 'error' ? (
              <AlertTriangle className="size-2.5" />
            ) : (
              <Check className="size-2.5" strokeWidth={3} />
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

/** Current implementation activity, adapted from TuffUI's AgentStatus. */
export function AgentStatus({ data }: { data: SimulationStatus }) {
  return (
    <MotionConfig reducedMotion="user">
      <div
        aria-label="Agent status"
        aria-busy={data.state === 'working'}
        className="flex items-center gap-2 px-2.5 py-1.5"
      >
        <Indicator state={data.state} />
        <div className="min-w-0 flex-1">
          <div className="relative h-[14px] overflow-hidden">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.p
                key={data.label}
                initial={{ y: '100%', opacity: 0 }}
                animate={{ y: 0, opacity: 1, transition: enter }}
                exit={{ y: '-100%', opacity: 0, transition: leave }}
                className="truncate text-[10px] leading-[14px] font-medium text-foreground"
              >
                {data.label}
              </motion.p>
            </AnimatePresence>
          </div>
          {data.detail ? (
            <p className="truncate font-mono text-[8.5px] leading-[11px] text-foreground-muted">
              {data.detail}
            </p>
          ) : null}
        </div>
      </div>
    </MotionConfig>
  )
}
