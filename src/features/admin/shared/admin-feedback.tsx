import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type AdminFeedbackTone = 'success' | 'danger' | 'info'

const TONE_ICON = {
  success: CheckCircle2,
  danger: AlertCircle,
  info: Info,
} as const

const TONE_CLASS: Record<AdminFeedbackTone, string> = {
  success: 'text-foreground',
  danger: 'text-danger-text',
  info: 'text-foreground',
}

/**
 * Inline administrative feedback (admin:48959). Neutral-first surfaces with a
 * semantic label; success and error are also announced through toasts.
 */
export function AdminFeedbackBanner({
  tone = 'info',
  title,
  description,
  action,
}: {
  tone?: AdminFeedbackTone
  title: string
  description?: string
  action?: ReactNode
}) {
  const Icon = TONE_ICON[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className="flex items-start gap-2.5 rounded-[10px] border border-border bg-surface-subtle px-4 py-3"
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', TONE_CLASS[tone])} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className={cn('text-[13px] leading-[18px] font-medium', TONE_CLASS[tone])}>{title}</p>
        {description ? (
          <p className="mt-0.5 text-[12px] leading-[18px] text-foreground-secondary">
            {description}
          </p>
        ) : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  )
}
