import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface AdminSearchInputProps {
  value: string
  onValueChange: (value: string) => void
  placeholder: string
  label: string
  className?: string
}

export function AdminSearchInput({
  value,
  onValueChange,
  placeholder,
  label,
  className,
}: AdminSearchInputProps) {
  return (
    <div className={cn('relative', className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-foreground-muted"
        aria-hidden="true"
      />
      <input
        type="search"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onValueChange(event.target.value)}
        className="h-8 w-full min-w-[200px] rounded-[6px] border border-border bg-surface pr-2.5 pl-8 text-[12px] leading-[16px] text-foreground transition-colors placeholder:text-foreground-muted focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-accent"
      />
    </div>
  )
}

export interface AdminFilterOption {
  value: string
  label: string
}

export interface AdminFilterSelectProps {
  label: string
  value: string
  options: readonly AdminFilterOption[]
  onValueChange: (value: string) => void
  className?: string
}

export function AdminFilterSelect({
  label,
  value,
  options,
  onValueChange,
  className,
}: AdminFilterSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
      className={cn(
        'h-8 rounded-[6px] border border-border bg-surface px-2 text-[12px] leading-[16px] text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-accent',
        className,
      )}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

export interface AdminPageHeaderProps {
  title: string
  meta?: string
  actions?: ReactNode
}

export function AdminPageHeader({ title, meta, actions }: AdminPageHeaderProps) {
  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
      <h1 className="text-[22px] leading-[30px] font-medium text-foreground">{title}</h1>
      <div className="flex flex-wrap items-center gap-3">
        {meta ? (
          <span className="text-[13px] leading-[18px] text-foreground-secondary">{meta}</span>
        ) : null}
        {actions}
      </div>
    </div>
  )
}
