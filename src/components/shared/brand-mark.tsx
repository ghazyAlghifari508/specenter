import { SpecenterLogo } from '@/components/brand'

export interface BrandMarkProps {
  size?: 28 | 26 | 24 | 22
  tone?: 'default' | 'inverse'
  className?: string
}

/**
 * Canonical Specenter mark (Option B geometry). `tone="inverse"` targets the
 * always-dark public footer; `default` adapts to the surrounding text color.
 */
export function BrandMark({ size = 28, tone = 'default', className }: BrandMarkProps) {
  return (
    <SpecenterLogo
      kind="mark"
      size={size}
      tone={tone === 'inverse' ? 'dark' : 'inherit'}
      decorative
      className={className}
    />
  )
}
