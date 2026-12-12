import { useId } from 'react'
import { MarkParts } from '@/components/brand/SpecenterLogo'

/**
 * Approved project empty-state artwork: one project folder with a partially
 * visible specification document (folded corner, restrained details, dashed
 * unfinished area) and the authentic Specenter mark on the folder front.
 *
 * Geometry, rotations, layer order and proportions come from the approved
 * source; only the gradient identifiers are generated per instance so the
 * artwork can appear more than once in one document.
 */
export function ProjectEmptyArtwork() {
  const uid = useId().replace(/:/g, '')
  const folderGradientId = `project-folder-face-${uid}`
  const paperGradientId = `project-paper-face-${uid}`

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 300 215"
      fill="none"
      aria-hidden="true"
      data-testid="project-empty-artwork"
      className="project-empty-art mx-auto h-auto w-full max-w-[256px]"
    >
      <defs>
        <linearGradient id={folderGradientId} x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="var(--project-art-folder-top)" />
          <stop offset="100%" stopColor="var(--project-art-folder-bottom)" />
        </linearGradient>

        <linearGradient id={paperGradientId} x1="0" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor="var(--project-art-paper-top)" />
          <stop offset="100%" stopColor="var(--project-art-paper-bottom)" />
        </linearGradient>
      </defs>

      {/* Subtle grounding shadow */}
      <ellipse cx="151" cy="191" rx="102" ry="8" fill="var(--project-art-shadow)" opacity="0.65" />

      {/* Rear folder surface */}
      <path
        d="M48 84Q48 72 60 72H109L124 87H231Q243 87 243 99V176Q243 188 231 188H60Q48 188 48 176Z"
        fill="var(--project-art-folder-back)"
        stroke="var(--project-art-folder-back-outline)"
        strokeWidth="1.2"
      />

      {/* Specification document */}
      <g transform="translate(91 20) rotate(-8 65 65)">
        <path
          d="M8 0H104L130 26V151Q130 159 122 159H8Q0 159 0 151V8Q0 0 8 0Z"
          fill={`url(#${paperGradientId})`}
          stroke="var(--project-art-paper-outline)"
          strokeWidth="1.3"
        />

        {/* Folded corner */}
        <path
          d="M104 0V18Q104 26 112 26H130"
          fill="var(--project-art-paper-fold)"
          stroke="var(--project-art-paper-outline)"
          strokeWidth="1.2"
        />

        {/* Document accent */}
        <rect x="17" y="21" width="31" height="6" rx="2" fill="#00b8dd" />

        {/* Document heading */}
        <rect x="17" y="39" width="72" height="5" rx="2" fill="var(--project-art-paper-heading)" />

        {/* Document content */}
        <path
          d="M17 54H108M17 64H96M17 74H103"
          stroke="var(--project-art-paper-line)"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Unfinished document area */}
        <rect
          x="17"
          y="88"
          width="91"
          height="31"
          rx="3"
          stroke="var(--project-art-placeholder)"
          strokeDasharray="3 4"
        />
      </g>

      {/* Front folder surface */}
      <path
        d="M58 108H242Q254 108 252 121L242 178Q240 190 228 190H63Q51 190 49 179L39 122Q37 108 50 108Z"
        fill={`url(#${folderGradientId})`}
        stroke="var(--project-art-folder-outline)"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />

      {/* Folder edge highlight */}
      <path d="M49 109H243" stroke="var(--project-art-folder-highlight)" strokeOpacity="0.7" />

      {/* Brand mark: authentic Specenter geometry inside the approved 38x38 region */}
      <svg
        x="122"
        y="132"
        width="38"
        height="38"
        viewBox="14 14 72 72"
        className="project-empty-art-mark"
      >
        <MarkParts />
      </svg>
    </svg>
  )
}
