import { cn } from '@/lib/cn'

/**
 * Shared document banner artwork: one rear document with simple lines and one
 * front document with checklist items. Both the Spec and Acceptance Criteria
 * banners use this canonical implementation. Palette tokens are scoped to
 * `.document-banner-art` in `src/styles/app.css`; the artwork is static.
 */
export function DocumentBannerArtwork({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 190 150"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="xMaxYMid meet"
      className={cn('document-banner-art', className)}
    >
      {/* Rear document */}
      <g transform="translate(20 27) rotate(-12 40 45)">
        <rect
          width="78"
          height="110"
          rx="6"
          fill="var(--document-art-back-paper)"
          stroke="var(--document-art-back-outline)"
          strokeWidth="1.1"
        />

        <path
          d="M12 17H65 M12 27H53 M12 37H65 M12 47H57 M12 57H64"
          stroke="var(--document-art-back-line)"
          strokeWidth="2.7"
          strokeLinecap="round"
        />
      </g>

      {/* Front checklist document */}
      <g transform="translate(76 12) rotate(9 42 58)">
        <rect
          width="84"
          height="122"
          rx="6"
          fill="var(--document-art-front-paper)"
          stroke="var(--document-art-front-outline)"
          strokeWidth="1.1"
        />

        {/* Document heading */}
        <rect x="12" y="13" width="29" height="5" rx="1.5" fill="var(--document-art-accent)" />

        {/* Checklist item 1 */}
        <rect
          x="12"
          y="29"
          width="9"
          height="9"
          rx="1.6"
          fill="var(--document-art-check-background)"
          stroke="var(--document-art-check-stroke)"
          strokeWidth="0.8"
        />
        <path
          d="M14 33.5L16 35.5L19.5 31"
          stroke="var(--document-art-check-stroke)"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M28 33.5H71"
          stroke="var(--document-art-front-line)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Checklist item 2 */}
        <rect
          x="12"
          y="46"
          width="9"
          height="9"
          rx="1.6"
          fill="var(--document-art-check-background)"
          stroke="var(--document-art-check-stroke)"
          strokeWidth="0.8"
        />
        <path
          d="M14 50.5L16 52.5L19.5 48"
          stroke="var(--document-art-check-stroke)"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M28 50.5H63"
          stroke="var(--document-art-front-line)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Checklist item 3 */}
        <rect
          x="12"
          y="63"
          width="9"
          height="9"
          rx="1.6"
          fill="var(--document-art-check-background)"
          stroke="var(--document-art-check-stroke)"
          strokeWidth="0.8"
        />
        <path
          d="M14 67.5L16 69.5L19.5 65"
          stroke="var(--document-art-check-stroke)"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M28 67.5H71"
          stroke="var(--document-art-front-line)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Checklist item 4 */}
        <rect
          x="12"
          y="80"
          width="9"
          height="9"
          rx="1.6"
          fill="var(--document-art-check-background)"
          stroke="var(--document-art-check-stroke)"
          strokeWidth="0.8"
        />
        <path
          d="M14 84.5L16 86.5L19.5 82"
          stroke="var(--document-art-check-stroke)"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M28 84.5H62"
          stroke="var(--document-art-front-line)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}
