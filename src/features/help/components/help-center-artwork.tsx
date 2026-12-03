import type { HelpTopicArtworkKind } from '@/features/help/content/help-center-content'

/**
 * Editorial Help Center artwork: flat geometry, thin neutral outlines, a single
 * cyan accent, and no enclosing decorative card. Shapes use theme tokens so the
 * same drawing reads in Light and Dark mode.
 */
const ARTWORK_CLASS = 'h-16 w-auto'

export function HelpHeroDocumentsArtwork() {
  return (
    <svg viewBox="0 0 180 150" fill="none" aria-hidden="true" className="h-auto w-full">
      <rect x="17" y="16" width="94" height="116" rx="2" fill="var(--surface-secondary)" />
      <rect
        x="17.75"
        y="16.75"
        width="92.5"
        height="114.5"
        rx="1.5"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <path
        d="M32 37H86M32 49H96M32 62H91M32 75H75"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <rect x="63" y="31" width="101" height="105" rx="2" fill="var(--background)" />
      <rect
        x="63.75"
        y="31.75"
        width="99.5"
        height="103.5"
        rx="1.5"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <path d="M79 49H113" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M79 62H148M79 74H142M79 87H145M79 100H127"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
    </svg>
  )
}

export function HelpHeroTaskArtwork() {
  return (
    <svg viewBox="0 0 180 150" fill="none" aria-hidden="true" className="h-auto w-full">
      <path
        d="M90 35V53M42 53H137M42 53V67M137 53V67M137 91V104M122 104H152M122 104V116M152 104V116"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect
        x="57"
        y="10"
        width="66"
        height="25"
        rx="2"
        fill="var(--surface-secondary)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <rect
        x="15"
        y="67"
        width="54"
        height="24"
        rx="2"
        fill="var(--surface-secondary)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <rect x="110" y="67" width="54" height="24" rx="2" fill="var(--accent)" />
      <rect
        x="111"
        y="116"
        width="23"
        height="17"
        rx="2"
        fill="var(--background)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <rect
        x="141"
        y="116"
        width="23"
        height="17"
        rx="2"
        fill="var(--background)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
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

/** Iteration: a draft, the revised copy, and one highlighted changed line. */
function IterationArtwork() {
  return (
    <svg viewBox="0 0 120 100" fill="none" aria-hidden="true" className={ARTWORK_CLASS}>
      <path
        d="M43 14H78M72 8L78 14L72 20"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="14"
        y="24"
        width="40"
        height="52"
        rx="2"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />
      <path
        d="M22 37H45M22 46H45M22 55H40"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <rect x="65" y="24" width="40" height="52" rx="2" fill="var(--foreground)" />
      <path
        d="M73 37H96M73 46H96M73 55H88"
        stroke="var(--background)"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.72"
      />
      <path d="M73 64H94" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

/** Handoff: the plan leaves the document for a code editor. */
function HandoffArtwork() {
  return (
    <svg viewBox="0 0 120 100" fill="none" aria-hidden="true" className={ARTWORK_CLASS}>
      <rect
        x="11"
        y="18"
        width="32"
        height="62"
        rx="2"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <path
        d="M18 30H36M18 38H36M18 46H31"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M48 49H75M68 42L75 49L68 56"
        stroke="var(--accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M91 34L80 49L91 64M105 34L116 49L105 64"
        stroke="var(--foreground)"
        strokeWidth="2.5"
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
