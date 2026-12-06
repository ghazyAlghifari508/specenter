import { ListTree } from 'lucide-react'

export function DocumentOutlineToggle({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Open outline"
      onClick={onClick}
      className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-border bg-surface-elevated px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
    >
      <ListTree className="size-3.5 text-foreground-secondary" aria-hidden="true" />
      <span>Outline</span>
    </button>
  )
}
