import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { getButtonClassName } from '@/components/ui/button'

/**
 * Shared Settings topbar: Specenter branding plus the single Back to projects
 * action. No public navigation, footer, breadcrumbs, or dashboard chrome.
 */
export function SettingsTopbar() {
  return (
    <header className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center justify-between border-b border-border bg-surface px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-2.5 text-[14px] font-semibold text-foreground">
        <BrandMark size={22} />
        <span className="truncate">Specenter</span>
      </div>

      <Link
        to="/app"
        aria-label="Back to projects"
        className={getButtonClassName({
          variant: 'secondary',
          size: 'sm',
          className: '!h-[35px] gap-1.5 px-3.5 text-[13px] lg:!h-[30px] lg:px-3 lg:text-[12px]',
        })}
      >
        <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="md:hidden">Back</span>
        <span className="hidden md:inline">Back to projects</span>
      </Link>
    </header>
  )
}
