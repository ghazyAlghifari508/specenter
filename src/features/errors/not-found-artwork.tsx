import { MarkParts } from '@/components/brand/SpecenterLogo'

/**
 * Approved standalone 404 artwork: two identical `4` shapes with the authentic
 * Specenter mark replacing the zero.
 *
 * The digits use the approved geometry at its reference scale (`0 0 420 164`).
 * The mark is the repository's canonical mark geometry (`MarkParts`) rendered in
 * a centred region; it is scaled so its ink optically matches the digit height
 * without stretching or redrawing it. Colors come from the surrounding text
 * color (theme-aware foreground) and the brand's own cyan accent.
 */

const FOUR_DIGIT_LEFT = 'M64 16H88L36 100H82V70H104V100H124V120H104V154H82V120H10V101Z'
const FOUR_DIGIT_RIGHT = 'M350 16H374L322 100H368V70H390V100H410V120H390V154H368V120H296V101Z'

export function NotFoundArtwork() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 420 164"
      fill="none"
      role="img"
      aria-label="404"
      data-testid="not-found-artwork"
      className="mx-auto h-auto w-full max-w-[420px] text-foreground"
    >
      <path d={FOUR_DIGIT_LEFT} fill="currentColor" />

      {/* Canonical Specenter mark (10 10 80 80 window); the 14 14 72 72 window
          keeps the mark's own 3-unit breathing room inside a 144px region. */}
      <svg x="138" y="13" width="144" height="144" viewBox="14 14 72 72" aria-hidden="true">
        <MarkParts />
      </svg>

      <path d={FOUR_DIGIT_RIGHT} fill="currentColor" />
    </svg>
  )
}
