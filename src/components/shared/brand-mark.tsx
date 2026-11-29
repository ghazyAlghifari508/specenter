import { cn } from '@/lib/cn'

export interface BrandMarkProps {
  size?: 28 | 26 | 24 | 22
  tone?: 'default' | 'inverse'
  className?: string
}

/**
 * Specenter square glyph derived from `Brand / Mark` (`public:12` Light & `public:14` Dark)
 * and Footer `Mark` (`bg-white` in Light, `bg-[#1C1C1C]` in Dark).
 */
export function BrandMark({ size = 28, tone = 'default', className }: BrandMarkProps) {
  const dimension =
    size === 22 ? 'size-[22px]' : size === 24 ? 'size-6' : size === 26 ? 'size-[26px]' : 'size-7'
  const coreDimension = size <= 24 ? 'size-2' : size === 26 ? 'size-[9px]' : 'size-2.5'
  const bgTone = tone === 'inverse' ? 'bg-white dark:bg-[#1C1C1C]' : 'bg-foreground'

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[6px]',
        bgTone,
        dimension,
        className,
      )}
    >
      <span className={cn('rounded-[2px] bg-accent', coreDimension)} />
    </span>
  )
}
