/**
 * Original Version History empty-state artwork: one document with a folded
 * upper corner, horizontal text lines, and a circular history symbol with a
 * clock and counterclockwise arrow near the bottom-right corner. Restored from
 * commit 91f33a7236a5500032926901f1c16f0eca1fbda7; palette tokens are scoped to
 * `.history-empty-art` in `src/styles/app.css` for light and dark themes.
 */
export function HistoryEmptyArtwork() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 112 112"
      fill="none"
      aria-hidden="true"
      data-testid="history-empty-artwork"
      className="history-empty-art size-[108px] shrink-0"
    >
      <path
        d="M31 15H65L83 33V87
           C83 90.3 80.3 93 77 93
           H31
           C27.7 93 25 90.3 25 87
           V21
           C25 17.7 27.7 15 31 15Z"
        fill="var(--history-paper)"
        stroke="var(--history-outline)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      <path
        d="M65 15V28
           C65 30.8 67.2 33 70 33
           H83"
        fill="var(--history-fold)"
        stroke="var(--history-outline)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      <path d="M36 30H52" stroke="var(--history-heading)" strokeWidth="4" strokeLinecap="round" />

      <path
        d="M36 44H71
           M36 53H66
           M36 62H70
           M36 71H56
           M36 80H49"
        stroke="var(--history-line)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      <circle cx="82" cy="81" r="20" fill="var(--history-symbol-surface)" />

      <path
        d="M72 76
           A11 11 0 1 1 73 88"
        stroke="var(--history-symbol)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />

      <path
        d="M71 70V77H78"
        stroke="var(--history-symbol)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M83 74V81L88 84"
        stroke="var(--history-symbol)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
