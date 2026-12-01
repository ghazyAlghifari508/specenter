import { Check, Monitor, Moon, Sun } from 'lucide-react'
import {
  AnimatedThemeToggler,
  startThemeViewTransition,
} from '@/components/ui/animated-theme-toggler'
import { cn } from '@/lib/cn'
import { getSystemPrefersDark, resolveTheme, useTheme, type ThemePreference } from '@/lib/theme'

export interface ThemeIconToggleProps {
  className?: string
}

/**
 * Compact Sun/Moon toggle control for future public navbar placement (F03).
 */
export function ThemeIconToggle({ className }: ThemeIconToggleProps) {
  const { resolvedTheme, setPreference } = useTheme()
  const isDark = resolvedTheme === 'dark'

  return (
    <AnimatedThemeToggler
      theme={isDark ? 'dark' : 'light'}
      onThemeChange={setPreference}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={cn(
        'inline-flex size-[34px] shrink-0 items-center justify-center rounded-[6px] bg-transparent text-foreground-secondary transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        className,
      )}
    >
      <span className="relative flex size-4 items-center justify-center" aria-hidden="true">
        <Sun
          className={cn(
            'absolute size-4 transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none',
            isDark ? 'rotate-0 scale-100 opacity-100' : 'rotate-45 scale-75 opacity-0',
          )}
        />
        <Moon
          className={cn(
            'absolute size-4 transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none',
            isDark ? '-rotate-45 scale-75 opacity-0' : 'rotate-0 scale-100 opacity-100',
          )}
        />
      </span>
    </AnimatedThemeToggler>
  )
}

const APPEARANCE_OPTIONS: ReadonlyArray<{
  value: ThemePreference
  label: string
  icon: typeof Sun
}> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

export interface ThemeOptionListProps {
  className?: string
  onSelect?: (preference: ThemePreference) => void
}

/**
 * Light / Dark / System appearance options with checkmarks (zero dots)
 * for future user & admin account dropdowns (F10, F21).
 */
export function ThemeOptionList({ className, onSelect }: ThemeOptionListProps) {
  const { preference, resolvedTheme, setPreference } = useTheme()

  const selectPreference = (value: ThemePreference, origin: HTMLElement) => {
    const commit = () => {
      setPreference(value)
      onSelect?.(value)
    }

    // Keep the three-option preference while skipping a full-screen reveal when
    // the choice resolves to the appearance that is already on screen.
    if (resolveTheme(value, getSystemPrefersDark()) === resolvedTheme) {
      commit()
      return
    }

    startThemeViewTransition({ origin, apply: commit })
  }

  return (
    <div
      role="radiogroup"
      aria-label="Appearance"
      className={cn('flex flex-col gap-0.5', className)}
    >
      {APPEARANCE_OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = preference === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={(event) => selectPreference(value, event.currentTarget)}
            className="flex h-8 w-full items-center justify-between gap-2 rounded-[6px] px-2 text-[13px] leading-[18px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            <span className="flex items-center gap-2">
              <Icon className="size-3.5 text-foreground-secondary" aria-hidden="true" />
              <span>{label}</span>
            </span>
            {selected ? <Check className="size-3.5 text-accent-text" aria-hidden="true" /> : null}
          </button>
        )
      })}
    </div>
  )
}
