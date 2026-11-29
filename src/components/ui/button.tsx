import { Loader2 } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive'
export type ButtonSize = 'md' | 'sm'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  children: ReactNode
}

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-[6px] rounded-[6px] font-medium whitespace-nowrap transition-colors duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50'

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-foreground hover:bg-accent-hover',
  secondary: 'bg-surface text-foreground border border-border-strong hover:bg-surface-hover',
  ghost:
    'bg-transparent font-normal text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
  destructive: 'bg-danger text-danger-foreground hover:bg-[var(--danger-hover)]',
}

const BUTTON_SIZES: Record<ButtonSize, string> = {
  md: 'px-[16px] py-[9px] text-[14px] leading-[21px]',
  sm: 'h-[34px] px-[14px] text-[13px] leading-[18px]',
}

export function getButtonClassName({
  variant = 'primary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
} = {}): string {
  return cn(
    BUTTON_BASE,
    BUTTON_VARIANTS[variant],
    variant === 'ghost' && size === 'md' ? 'px-[12px] py-[8px]' : BUTTON_SIZES[size],
    className,
  )
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading)

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={getButtonClassName({ variant, size, className })}
      {...props}
    >
      {loading ? <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  )
}

export type IconButtonSize = 36 | 34 | 26 | 24
export type IconButtonTone = 'accent' | 'surface' | 'accent-subtle' | 'ghost'

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  size?: IconButtonSize
  tone?: IconButtonTone
  loading?: boolean
  children: ReactNode
}

const ICON_BUTTON_SIZES: Record<IconButtonSize, string> = {
  36: 'size-9 rounded-full',
  34: 'size-[34px] rounded-[6px]',
  26: 'size-[26px] rounded-[4px]',
  24: 'size-6 rounded-[4px]',
}

const ICON_BUTTON_TONES: Record<IconButtonTone, string> = {
  accent: 'bg-accent text-accent-foreground hover:bg-accent-hover',
  surface:
    'bg-surface text-foreground-secondary border border-border hover:bg-surface-hover hover:text-foreground',
  'accent-subtle': 'bg-accent-subtle text-accent-text hover:opacity-90',
  ghost: 'bg-transparent text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
}

export function IconButton({
  label,
  size = 34,
  tone = 'surface',
  loading = false,
  disabled,
  type = 'button',
  className,
  children,
  ...props
}: IconButtonProps) {
  const isDisabled = Boolean(disabled || loading)

  return (
    <button
      type={type}
      aria-label={label}
      title={props.title ?? label}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center transition-colors duration-150 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50',
        ICON_BUTTON_SIZES[size],
        ICON_BUTTON_TONES[tone],
        className,
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
      ) : (
        children
      )}
    </button>
  )
}
