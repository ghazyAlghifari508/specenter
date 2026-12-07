import { ArrowLeft } from 'lucide-react'

export interface ReferencePageNavbarProps {
  onBack: () => void
}

/**
 * Shared read-only reference-page header: exactly one "Back to workspace" action,
 * no project title, no exit control. The regular artifact workspace navbar is untouched.
 */
export function ReferencePageNavbar({ onBack }: ReferencePageNavbarProps) {
  return (
    <header className="sticky top-0 z-40 flex h-[50px] shrink-0 items-center border-b border-border bg-surface px-3 sm:px-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex h-8 items-center gap-2 rounded-[7px] px-2 text-[14px] leading-5 font-medium text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
      >
        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
        <span>Back to workspace</span>
      </button>
    </header>
  )
}
