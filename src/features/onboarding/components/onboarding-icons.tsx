type IconProps = { className?: string }

const strokeProps = {
  stroke: 'currentColor',
  strokeWidth: 2.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export function VibeCoderIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="11" y="18" width="42" height="30" rx="4" stroke="currentColor" strokeWidth="2.5" />
      <line x1="11" y1="26" x2="53" y2="26" stroke="currentColor" strokeWidth="2.5" />
      <path d="M21 34l6 5-6 5" {...strokeProps} />
      <path d="M40 36l9 3.5-4 8.5z" fill="var(--accent)" />
    </svg>
  )
}

export function SoftwareDeveloperIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="11" y="16" width="42" height="32" rx="4" stroke="currentColor" strokeWidth="2.5" />
      <line x1="20" y1="16" x2="20" y2="48" stroke="currentColor" strokeWidth="2.5" />
      <path d="M27 27l-5 5 5 5" {...strokeProps} />
      <path d="M37 27l5 5-5 5" {...strokeProps} />
      <line x1="46" y1="24" x2="38" y2="41" stroke="var(--accent)" strokeWidth="2.5" />
    </svg>
  )
}

export function FounderAscendingIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <path d="M33 15v-6m0 0l-4 4m4-4l4 4" {...strokeProps} />
      <rect x="14" y="38" width="11" height="11" rx="2.5" fill="currentColor" />
      <rect x="28" y="29" width="11" height="20" rx="2.5" fill="currentColor" />
      <rect x="42" y="20" width="11" height="29" rx="2.5" fill="var(--accent)" />
    </svg>
  )
}

export function StudentBookIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <path
        d="M14 19c5-2.5 13-2.5 18 0v26c-5-2.5-13-2.5-18 0z"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <path
        d="M50 19c-5-2.5-13-2.5-18 0v26c5-2.5 13-2.5 18 0z"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <line x1="32" y1="19" x2="32" y2="45" stroke="currentColor" strokeWidth="2.5" />
      <rect x="29" y="12" width="6" height="10" rx="1.5" fill="var(--accent)" />
      <path
        d="M20 28h7M20 35h5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M44 28h-7M44 35h-5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  )
}

export function ProductDesignerIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="12" y="16" width="40" height="34" rx="3" stroke="currentColor" strokeWidth="2.5" />
      <rect x="9" y="13" width="6" height="6" fill="currentColor" />
      <rect x="49" y="13" width="6" height="6" fill="currentColor" />
      <rect x="9" y="47" width="6" height="6" fill="currentColor" />
      <rect x="49" y="47" width="6" height="6" fill="currentColor" />
      <rect x="18" y="30" width="20" height="7" rx="1.5" fill="currentColor" opacity="0.45" />
      <rect x="40" y="22" width="9" height="9" rx="2" fill="var(--accent)" />
    </svg>
  )
}

export function ProductManagerIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="10" y="16" width="44" height="32" rx="3" stroke="currentColor" strokeWidth="2.5" />
      <line x1="25" y1="16" x2="25" y2="48" stroke="currentColor" strokeWidth="2.5" />
      <line x1="39" y1="16" x2="39" y2="48" stroke="currentColor" strokeWidth="2.5" />
      <rect x="13.5" y="26" width="8.5" height="9" rx="2" fill="currentColor" opacity="0.45" />
      <rect x="27.5" y="24" width="8.5" height="11" rx="2" fill="var(--accent)" />
      <rect x="41.5" y="28" width="8.5" height="7" rx="2" fill="currentColor" opacity="0.45" />
    </svg>
  )
}

export function ModularOtherIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="14" y="14" width="16" height="16" rx="2.5" stroke="currentColor" strokeWidth="2.5" />
      <rect x="38" y="14" width="16" height="16" rx="2.5" stroke="currentColor" strokeWidth="2.5" />
      <rect x="14" y="38" width="16" height="16" rx="2.5" stroke="currentColor" strokeWidth="2.5" />
      <rect
        x="38"
        y="38"
        width="16"
        height="16"
        rx="2.5"
        stroke="var(--accent)"
        strokeWidth="2.5"
      />
      <path
        d="M46 43.5v9m-4.5-4.5h9"
        stroke="var(--accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function NoneYetIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="12" y="16" width="40" height="32" rx="4" stroke="currentColor" strokeWidth="2.5" />
      <line x1="12" y1="27" x2="52" y2="27" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M29 38h8"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.4"
      />
    </svg>
  )
}

export function StartCodingIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="11" y="18" width="42" height="30" rx="4" stroke="currentColor" strokeWidth="2.5" />
      <path d="M23 28v12l10-6z" fill="var(--accent)" />
    </svg>
  )
}

export function WritePromptsIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="16" y="12" width="32" height="40" rx="3" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M23 23h18M23 31h18M23 39h11"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path d="M44 42l2-6 4-4 2 2-4 4-6 2z" fill="var(--accent)" />
    </svg>
  )
}

export function StructuredSpecsIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="14" y="12" width="36" height="40" rx="3" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M24 20h24M24 30h24M24 40h24"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.5"
      />
      <rect x="17" y="17.5" width="4" height="5" rx="1" fill="currentColor" opacity="0.55" />
      <rect x="17" y="27.5" width="4" height="5" rx="1" fill="var(--accent)" />
      <rect x="17" y="37.5" width="4" height="5" rx="1" fill="currentColor" opacity="0.55" />
    </svg>
  )
}

export function AiPlanIcon({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <rect x="10" y="20" width="14" height="20" rx="2" stroke="currentColor" strokeWidth="2.5" />
      <line
        x1="13"
        y1="26"
        x2="21"
        y2="26"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path d="M28 30h18m0 0l-6-6m6 6l-6 6" {...strokeProps} />
      <rect x="48" y="14" width="12" height="26" rx="2" stroke="currentColor" strokeWidth="2.5" />
      <rect x="51" y="20" width="6" height="6" rx="1.5" fill="var(--accent)" />
      <line
        x1="51"
        y1="30"
        x2="57"
        y2="30"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  )
}

const EXPERIENCE_BARS = [
  { x: 6, y: 48, h: 12 },
  { x: 26, y: 37, h: 23 },
  { x: 46, y: 26, h: 34 },
  { x: 66, y: 15, h: 45 },
] as const

export function ExperienceBars({
  active,
  className = 'h-[42px] w-[62px]',
}: { active: number } & IconProps) {
  return (
    <svg viewBox="0 0 88 60" fill="none" aria-hidden="true" className={className}>
      {EXPERIENCE_BARS.map((bar, index) => {
        const filled = index < active
        return (
          <rect
            key={index}
            x={bar.x}
            y={bar.y}
            width="15"
            height={bar.h}
            rx="2.5"
            fill={filled ? 'var(--foreground)' : 'var(--surface-secondary)'}
            stroke={filled ? 'var(--foreground)' : 'var(--border-strong)'}
            strokeWidth={filled ? 0 : 1}
          />
        )
      })}
    </svg>
  )
}
