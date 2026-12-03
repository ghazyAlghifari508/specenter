import type { HelpTopicArtworkKind } from '@/features/help/content/help-center-content'

/**
 * Editorial Help Center artwork: flat geometry, thin neutral outlines, and
 * theme-aware semantic colors. Category artwork shares a 160×120 canvas.
 */
const ARTWORK_CLASS = 'h-16 w-auto'

export function ContactEnvelopeArtwork() {
  return (
    <svg viewBox="0 0 96 72" fill="none" aria-hidden="true" className="h-[72px] w-[96px]">
      <path
        d="M27 9H65L75 19V48H27V9Z"
        fill="var(--surface-secondary)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M65 9V19H75"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M34 27H62M34 33H57"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M12 34L48 57L84 34V59H12V34Z"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M12 59L37 43M84 59L59 43"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function IssueReportArtwork() {
  return (
    <svg viewBox="0 0 96 72" fill="none" aria-hidden="true" className="h-[72px] w-[96px]">
      <rect
        x="20"
        y="7"
        width="56"
        height="58"
        rx="4"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <path
        d="M29 19H55"
        stroke="var(--foreground-secondary)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <text x="29" y="16" fill="var(--foreground)" fontSize="5.5" fontFamily="inherit">
        Issue report
      </text>
      <rect
        x="29"
        y="25"
        width="38"
        height="10"
        rx="2"
        fill="var(--surface-subtle)"
        stroke="var(--border)"
      />
      <rect
        x="29"
        y="39"
        width="38"
        height="10"
        rx="2"
        fill="var(--surface-subtle)"
        stroke="var(--border)"
      />
      <circle cx="66" cy="55" r="7" fill="var(--accent-subtle)" />
      <path
        d="M62.5 55L65 57.5L70 52.5"
        stroke="var(--accent-text)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Structure: one root plan feeding three children, the middle one in cyan. */
function StructureArtwork() {
  return (
    <svg viewBox="0 0 120 100" fill="none" aria-hidden="true" className={ARTWORK_CLASS}>
      <path
        d="M60 33V50M26 50H94M26 50V69M60 50V69M94 50V69"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect x="44" y="9" width="32" height="24" rx="2" fill="var(--foreground)" />
      <rect
        x="13"
        y="69"
        width="26"
        height="20"
        rx="2"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <rect x="47" y="69" width="26" height="20" rx="2" fill="var(--accent)" />
      <rect
        x="81"
        y="69"
        width="26"
        height="20"
        rx="2"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
    </svg>
  )
}

/** Precision: a folded spec sheet with one checked cyan block. */
function PrecisionArtwork() {
  return (
    <svg viewBox="0 0 120 100" fill="none" aria-hidden="true" className={ARTWORK_CLASS}>
      <rect
        x="18"
        y="21"
        width="54"
        height="65"
        rx="2"
        fill="var(--surface-secondary)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <path
        d="M34 9H77L101 33V76H34Z"
        fill="var(--foreground)"
        stroke="var(--foreground)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M77 10V33H100M45 41H83M45 49H75M45 57H72"
        stroke="var(--background)"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.72"
      />
      <rect x="77" y="56" width="27" height="27" rx="2" fill="var(--accent)" />
      <path
        d="M83 69L88 74L98 63"
        stroke="var(--accent-foreground)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** A readable PRD diff preview with restrained semantic removal/addition colors. */
function IterationArtwork() {
  return (
    <svg viewBox="0 0 160 120" fill="none" aria-hidden="true" className={ARTWORK_CLASS}>
      <rect
        x="27"
        y="12"
        width="106"
        height="96"
        rx="5"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <text
        x="37"
        y="28"
        fill="var(--foreground)"
        fontSize="8"
        fontFamily="ui-monospace, monospace"
      >
        prd.md
      </text>
      <path d="M28 36.5H132" stroke="var(--border)" />
      <rect x="36" y="44" width="88" height="18" rx="2" fill="var(--diff-remove-bg)" />
      <text
        x="40"
        y="56.5"
        fill="var(--diff-remove-text)"
        fontSize="9"
        fontFamily="ui-monospace, monospace"
      >
        −
      </text>
      <path
        d="M51 50H103M51 56H91"
        stroke="var(--diff-remove-text)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <rect x="36" y="67" width="88" height="18" rx="2" fill="var(--diff-add-bg)" />
      <text x="40" y="79.5" fill="var(--success)" fontSize="9" fontFamily="ui-monospace, monospace">
        +
      </text>
      <path
        d="M51 73H106M51 79H94"
        stroke="var(--success)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <rect x="92" y="91" width="32" height="10" rx="2" fill="var(--accent)" />
      <text x="98" y="98.2" fill="var(--accent-foreground)" fontSize="6" fontFamily="inherit">
        Apply
      </text>
    </svg>
  )
}

/** Three named planning files meet at a terminal-ready coding handoff. */
function HandoffArtwork() {
  return (
    <svg viewBox="0 0 160 120" fill="none" aria-hidden="true" className={ARTWORK_CLASS}>
      <path
        d="M78 26H86V54M82 54H86M86 82V54M86 54H110"
        stroke="var(--accent)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <rect
        x="10"
        y="15"
        width="68"
        height="22"
        rx="3"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.2"
      />
      <path d="M15 20H19V31H15Z" stroke="var(--border-strong)" strokeWidth="1" />
      <path d="M16 23H18M16 25.5H18" stroke="var(--border-strong)" strokeWidth="0.8" />
      <text
        x="23"
        y="29"
        fill="var(--foreground)"
        fontSize="7.5"
        fontFamily="ui-monospace, monospace"
      >
        prd.md
      </text>
      <rect
        x="14"
        y="43"
        width="68"
        height="22"
        rx="3"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.2"
      />
      <path d="M19 48H23V59H19Z" stroke="var(--border-strong)" strokeWidth="1" />
      <path d="M20 51H22M20 53.5H22" stroke="var(--border-strong)" strokeWidth="0.8" />
      <text
        x="27"
        y="57"
        fill="var(--foreground)"
        fontSize="7.5"
        fontFamily="ui-monospace, monospace"
      >
        ac.md
      </text>
      <rect
        x="18"
        y="71"
        width="68"
        height="22"
        rx="3"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.2"
      />
      <path d="M23 76H27V87H23Z" stroke="var(--border-strong)" strokeWidth="1" />
      <path d="M24 79H26M24 81.5H26" stroke="var(--border-strong)" strokeWidth="0.8" />
      <text
        x="31"
        y="85"
        fill="var(--foreground)"
        fontSize="7.5"
        fontFamily="ui-monospace, monospace"
      >
        tasks.md
      </text>
      <path
        d="M104 50L110 54L104 58"
        stroke="var(--accent)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="110"
        y="35"
        width="42"
        height="38"
        rx="4"
        fill="var(--surface-secondary)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <path
        d="M117 49L122 54L117 59M126 59H136"
        stroke="var(--foreground)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Capacity: the credit-pack stack used on the Pricing page. */
function CapacityArtwork() {
  return (
    <svg viewBox="0 0 120 100" fill="none" aria-hidden="true" className={ARTWORK_CLASS}>
      <rect
        x="18"
        y="20"
        width="66"
        height="37"
        rx="4"
        fill="var(--surface-secondary)"
        stroke="var(--foreground)"
        strokeWidth="1.75"
      />
      <rect
        x="27"
        y="30"
        width="66"
        height="37"
        rx="4"
        fill="var(--foreground)"
        stroke="var(--background)"
        strokeWidth="1.75"
      />
      <rect
        x="36"
        y="40"
        width="66"
        height="37"
        rx="4"
        fill="var(--accent)"
        stroke="var(--foreground)"
        strokeWidth="1.75"
      />
      <path
        d="M48 52H76M48 62H69"
        stroke="var(--accent-foreground)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Organization: one folder, one cyan module, two labelled slots. */
function OrganizationArtwork() {
  return (
    <svg viewBox="0 0 120 100" fill="none" aria-hidden="true" className={ARTWORK_CLASS}>
      <path
        d="M10 15H43V27H110V86H10Z"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="21" y="39" width="35" height="34" rx="2" fill="var(--accent)" />
      <rect x="64" y="39" width="35" height="14" rx="2" fill="var(--foreground)" />
      <rect
        x="64"
        y="59"
        width="35"
        height="14"
        rx="2"
        fill="var(--surface-secondary)"
        stroke="var(--border-strong)"
        strokeWidth="1"
      />
    </svg>
  )
}

export function HelpTopicArtwork({ kind }: { kind: HelpTopicArtworkKind }) {
  switch (kind) {
    case 'structure':
      return <StructureArtwork />
    case 'precision':
      return <PrecisionArtwork />
    case 'iteration':
      return <IterationArtwork />
    case 'handoff':
      return <HandoffArtwork />
    case 'capacity':
      return <CapacityArtwork />
    case 'organization':
      return <OrganizationArtwork />
  }
}
