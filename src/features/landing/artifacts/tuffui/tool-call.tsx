// TUFFUI (https://tuffui.com) · MIT License · Copyright (c) 2026 TUFFUI contributors
// Free to use. If it helps you, you can support it: https://ko-fi.com/yurigokoryan
// Adapted for Specenter: compact tool-call row with the upstream status
// indicator pattern. Arguments and result panels are collapsed away because
// this illustration only reports what the agent is doing.
import {
  Check,
  Clock,
  FilePlus2,
  FileText,
  ListChecks,
  Loader2,
  PencilLine,
  ShieldCheck,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import type { SimulationToolCall } from '../agent-simulation'
import { cn } from '@/lib/cn'
import { EASE_OUT } from '../primitives'

const TOOL_ICONS: Record<string, LucideIcon> = {
  read: FileText,
  'task.list': ListChecks,
  load: ListChecks,
  create: FilePlus2,
  edit: PencilLine,
  update: PencilLine,
  verify: ShieldCheck,
  check: Check,
}

const STATUS_STYLES = {
  pending: { icon: Clock, className: 'bg-surface-secondary text-foreground-muted' },
  running: { icon: Loader2, className: 'bg-accent-soft text-accent' },
  success: { icon: Check, className: 'bg-success-subtle text-success' },
  error: { icon: TriangleAlert, className: 'bg-danger-soft text-danger-text' },
} as const

/** One tool call from the shared simulation, adapted from TuffUI's ToolCallBlock. */
export function AgentToolRow({ call }: { call: SimulationToolCall }) {
  const ToolIcon = TOOL_ICONS[call.tool] ?? FileText
  const status = STATUS_STYLES[call.status] ?? STATUS_STYLES.success
  const StatusIcon = status.icon

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-center gap-1.5 py-[3px]">
        <span className="flex size-3.5 shrink-0 items-center justify-center text-foreground-muted">
          <ToolIcon className="size-3" aria-hidden="true" />
        </span>
        <span dir="ltr" className="shrink-0 font-mono text-[9px] font-medium text-foreground">
          {call.tool}
        </span>
        <span
          dir="ltr"
          className="min-w-0 flex-1 truncate font-mono text-[9px] text-foreground-muted"
        >
          {call.target}
        </span>
        {call.detail ? (
          <span className="shrink-0 font-mono text-[8px] text-foreground-muted">{call.detail}</span>
        ) : null}
        <span className="relative flex size-3.5 shrink-0 items-center justify-center">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={call.status}
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className={cn(
                'flex size-3.5 items-center justify-center rounded-full',
                status.className,
              )}
            >
              <StatusIcon
                className={cn(
                  'size-2',
                  call.status === 'running' && 'animate-spin motion-reduce:animate-none',
                )}
                aria-hidden="true"
              />
            </motion.span>
          </AnimatePresence>
        </span>
      </div>
    </MotionConfig>
  )
}
