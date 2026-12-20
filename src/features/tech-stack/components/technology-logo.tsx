import { Layers } from 'lucide-react'
import { TECH_LOGO_MAP } from '@/features/tech-stack/content/technology-logo-map'

import { cn } from '@/lib/cn'
import type { TechnologyDefinition } from '@/schemas/tech-stack'

export interface TechnologyLogoProps {
  technology?: Pick<TechnologyDefinition, 'name' | 'logoKey' | 'isCustom'> | null
  logoKey?: string
  name?: string
  size?: 36 | 28
  className?: string
}

export function TechnologyLogo({
  technology,
  logoKey,
  name,
  size = 36,
  className,
}: TechnologyLogoProps) {
  const resolvedLogoKey = logoKey ?? technology?.logoKey
  const resolvedName = name ?? technology?.name ?? ''
  const src = resolvedLogoKey ? TECH_LOGO_MAP[resolvedLogoKey] : undefined
  const dimensionClass = size === 28 ? 'size-7 rounded-[6px]' : 'size-9 rounded-[8px]'

  if (src) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex shrink-0 items-center justify-center border border-border bg-surface-subtle p-1.5 dark:bg-[#222226]',
          dimensionClass,
          className,
        )}
      >
        <img src={src} alt="" className="size-full object-contain" loading="lazy" />
      </span>
    )
  }

  const initials = resolvedName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center border border-border bg-surface-subtle font-mono text-[11px] font-medium text-foreground-secondary dark:bg-[#222226]',
        dimensionClass,
        className,
      )}
    >
      {initials ? initials : <Layers className="size-4" />}
    </span>
  )
}
