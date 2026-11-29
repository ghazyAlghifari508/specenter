import { cn } from '@/lib/cn'

export function PlanningArtwork({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'hidden h-[120px] w-[220px] select-none items-center justify-center sm:flex',
        className,
      )}
    >
      <svg
        width="220"
        height="120"
        viewBox="0 0 220 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-[120px] w-[220px]"
      >
        {/* Subtle technical grid dots */}
        <circle cx="26" cy="24" r="1.5" className="fill-border" />
        <circle cx="58" cy="24" r="1.5" className="fill-border" />
        <circle cx="162" cy="24" r="1.5" className="fill-border" />
        <circle cx="194" cy="24" r="1.5" className="fill-border" />
        <circle cx="26" cy="96" r="1.5" className="fill-border" />
        <circle cx="194" cy="96" r="1.5" className="fill-border" />

        {/* Connectors */}
        <path
          d="M74 60H100C106 60 108 56 108 50V38C108 32 110 28 116 28H126"
          className="stroke-border"
          strokeWidth="1.25"
        />
        <path d="M74 60H126" className="stroke-accent" strokeWidth="1.5" />
        <path
          d="M74 60H100C106 60 108 64 108 70V82C108 88 110 92 116 92H126"
          className="stroke-border"
          strokeWidth="1.25"
        />

        {/* Source App Idea node */}
        <rect
          x="14"
          y="42"
          width="60"
          height="36"
          rx="8"
          className="fill-surface stroke-border dark:fill-[#1C1C1C]"
          strokeWidth="1.25"
        />
        <circle cx="25" cy="54" r="3.5" className="fill-accent" />
        <rect x="33" y="51.5" width="29" height="4.5" rx="2" className="fill-foreground/75" />
        <rect x="22" y="63" width="40" height="4" rx="2" className="fill-foreground-muted/40" />

        {/* Scope branch */}
        <rect
          x="126"
          y="16"
          width="80"
          height="24"
          rx="6"
          className="fill-surface stroke-border dark:fill-[#1C1C1C]"
          strokeWidth="1.25"
        />
        <rect
          x="135"
          y="25"
          width="38"
          height="4.5"
          rx="2"
          className="fill-foreground-secondary/60"
        />

        {/* Discovery branch */}
        <rect
          x="126"
          y="48"
          width="80"
          height="24"
          rx="6"
          className="fill-accent-subtle stroke-accent dark:fill-[#0D2C36]"
          strokeWidth="1.25"
        />
        <circle cx="136" cy="60" r="3" className="fill-accent" />
        <rect x="144" y="57.5" width="46" height="4.5" rx="2" className="fill-foreground/80" />

        {/* Tech branch */}
        <rect
          x="126"
          y="80"
          width="80"
          height="24"
          rx="6"
          className="fill-surface stroke-border dark:fill-[#1C1C1C]"
          strokeWidth="1.25"
        />
        <rect
          x="135"
          y="89"
          width="44"
          height="4.5"
          rx="2"
          className="fill-foreground-secondary/60"
        />
      </svg>
    </div>
  )
}
