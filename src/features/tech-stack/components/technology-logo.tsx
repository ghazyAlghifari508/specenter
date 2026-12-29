import {
  TECH_LOGO_DARK_MAP,
  TECH_LOGO_MAP,
} from '@/features/tech-stack/content/technology-logo-map'
import { cn } from '@/lib/cn'
import type { TechnologyDefinition } from '@/schemas/tech-stack'

export interface TechnologyLogoProps {
  technology?: Pick<TechnologyDefinition, 'name' | 'logoKey' | 'darkLogoKey' | 'isCustom'> | null
  logoKey?: string
  darkLogoKey?: string
  name?: string
  size?: 36 | 28 | 20
  className?: string
}

/**
 * Renders a verified local technology brand mark preserving official colors,
 * with a paired dark-theme variant for naturally dark/monochrome marks.
 * Returns null for custom technologies or entries without a verified asset so
 * callers present clean text-only labels instead of fabricated icons.
 */
export function TechnologyLogo({
  technology,
  logoKey,
  darkLogoKey,
  size = 36,
  className,
}: TechnologyLogoProps) {
  if (technology?.isCustom) {
    return null
  }
  const resolvedLogoKey = logoKey ?? technology?.logoKey
  const resolvedDarkKey = darkLogoKey ?? technology?.darkLogoKey ?? resolvedLogoKey
  const src = resolvedLogoKey ? TECH_LOGO_MAP[resolvedLogoKey] : undefined
  if (!src) {
    return null
  }
  const darkSrc = resolvedDarkKey ? TECH_LOGO_DARK_MAP[resolvedDarkKey] : undefined
  const dimensionClass =
    size === 20
      ? 'size-5 rounded-[4px] p-0.5'
      : size === 28
        ? 'size-7 rounded-[6px] p-1'
        : 'size-9 rounded-[8px] p-1.5'

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center border border-border bg-surface-subtle dark:bg-[#222226]',
        dimensionClass,
        className,
      )}
    >
      <img
        src={src}
        alt=""
        className={cn('size-full object-contain', darkSrc ? 'dark:hidden' : undefined)}
        loading="lazy"
      />
      {darkSrc ? (
        <img
          src={darkSrc}
          alt=""
          className="hidden size-full object-contain dark:block"
          loading="lazy"
        />
      ) : null}
    </span>
  )
}
