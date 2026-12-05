export function ProjectIdeaIllustration() {
  return (
    <div
      data-testid="project-idea-illustration"
      className="project-idea-illustration mb-4 w-[156px] max-w-[40vw]"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 180 142"
        fill="none"
        aria-hidden="true"
        className="block h-auto w-full"
      >
        <g transform="translate(26 12) rotate(-9 40 50)">
          <rect
            width="80"
            height="101"
            rx="8"
            fill="var(--spec-illustration-rear)"
            stroke="var(--spec-illustration-border)"
            strokeWidth="1.25"
          />
          <path
            d="M14 22H50 M14 35H63 M14 47H58 M14 60H42"
            stroke="var(--spec-illustration-muted)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
        <g transform="translate(67 18) rotate(7 40 50)">
          <rect
            width="81"
            height="104"
            rx="8"
            fill="var(--spec-illustration-front)"
            stroke="var(--spec-illustration-border)"
            strokeWidth="1.25"
          />
          <rect
            x="12"
            y="13"
            width="23"
            height="20"
            rx="3"
            fill="var(--spec-illustration-accent-surface)"
          />
          <path
            d="M19 23H28 M23.5 18.5V27.5"
            stroke="var(--spec-illustration-accent)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <rect x="13" y="44" width="9" height="9" rx="2" stroke="var(--spec-illustration-check)" />
          <rect x="13" y="61" width="9" height="9" rx="2" stroke="var(--spec-illustration-check)" />
          <rect x="13" y="78" width="9" height="9" rx="2" stroke="var(--spec-illustration-check)" />
          <path
            d="M29 48.5H66 M29 65.5H66 M29 82.5H66"
            stroke="var(--spec-illustration-line)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  )
}
