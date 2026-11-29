import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type AlertTone = 'neutral' | 'danger' | 'warning' | 'success'

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone
  title?: string
  children: ReactNode
}

const ICON_TONES: Record<AlertTone, string> = {
  neutral: 'text-foreground-secondary',
  danger: 'text-danger-text',
  warning: 'text-warning',
  success: 'text-success',
}

export function Alert({ tone = 'neutral', title, className, children, ...props }: AlertProps) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'neutral' ? Info : AlertCircle

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-[8px] border border-border bg-surface px-3.5 py-3 text-[13px] leading-[19px] text-foreground',
        className,
      )}
      {...props}
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', ICON_TONES[tone])} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-medium text-foreground">{title}</p> : null}
        <div className={cn(title ? 'mt-0.5 text-foreground-secondary' : 'text-foreground')}>
          {children}
        </div>
      </div>
    </div>
  )
}
