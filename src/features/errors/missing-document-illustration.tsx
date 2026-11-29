import { useId } from 'react'

/**
 * Source-derived Missing Document Canvas illustration (`11 · 404 Page`:
 * Desktop/Tablet `22874` Light / `41242` Dark at `380x240`, Mobile `22661` / `41028` at `350x204`).
 * Reconstructs FigCraft connectors, nodes, dotted canvas grid pattern, dashed `Missing node` slot,
 * and subtly drifting `Detached / File ?` chip using CSS tokens (`prefers-reduced-motion` compliant).
 */
export function MissingDocumentIllustration() {
  const uid = useId().replace(/:/g, '')
  const desktopGridId = `nf-grid-desktop-${uid}`
  const mobileGridId = `nf-grid-mobile-${uid}`

  return (
    <div className="mx-auto w-full [--nf-bg:#F7F6F5] [--nf-border:rgba(22,22,22,0.1)] [--nf-conn:rgba(22,22,22,0.2)] [--nf-dot:rgba(22,22,22,0.133)] [--nf-icon-bg:#F7F6F5] [--nf-missing-bg:#DFF5FD] [--nf-missing-text:#088BB2] [--nf-node-bg:#FFFFFF] [--nf-node-border:rgba(22,22,22,0.16)] [--nf-node-muted:#5C5C5C] [--nf-node-text:#161616] dark:[--nf-bg:#202020] dark:[--nf-border:rgba(240,240,237,0.12)] dark:[--nf-conn:rgba(240,240,237,0.2)] dark:[--nf-dot:rgba(240,240,237,0.13)] dark:[--nf-icon-bg:#202020] dark:[--nf-missing-bg:#0D2C36] dark:[--nf-missing-text:#67D8F7] dark:[--nf-node-bg:#1C1C1C] dark:[--nf-node-border:rgba(240,240,237,0.18)] dark:[--nf-node-muted:#AAAAA6] dark:[--nf-node-text:#F0F0ED]">
      {/* Desktop & Tablet composition (380 x 240) */}
      <svg
        viewBox="0 0 380 240"
        fill="none"
        aria-hidden="true"
        data-testid="missing-document-illustration-desktop"
        className="mx-auto hidden aspect-[380/240] w-full max-w-[380px] md:block"
      >
        <defs>
          <pattern
            id={desktopGridId}
            x="10"
            y="10"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="10" cy="10" r="1" fill="var(--nf-dot)" />
          </pattern>
        </defs>

        <rect
          x="0.5"
          y="0.5"
          width="379"
          height="239"
          rx="13.5"
          fill="var(--nf-bg)"
          stroke="var(--nf-border)"
        />
        <rect x="10" y="10" width="360" height="220" fill={`url(#${desktopGridId})`} />

        {/* Canvas connectors */}
        <rect x="128" y="106" width="24" height="1.5" fill="var(--nf-conn)" />
        <rect x="152" y="46" width="1.5" height="125" fill="var(--nf-conn)" />
        <rect x="152" y="46" width="28" height="1.5" fill="var(--nf-conn)" />
        <rect x="152" y="106" width="28" height="1.5" fill="var(--nf-conn)" />
        <rect x="152" y="169" width="28" height="1.5" fill="#00B8ED" />

        {/* Node / Project */}
        <g>
          <rect
            x="28"
            y="88"
            width="100"
            height="38"
            rx="8"
            fill="var(--nf-node-bg)"
            stroke="var(--nf-node-border)"
          />
          <circle cx="44" cy="107" r="3" fill="#00B8ED" />
          <text
            x="53"
            y="111"
            fill="var(--nf-node-text)"
            fontSize="12"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            Project
          </text>
        </g>

        {/* Node / Document 1 */}
        <g>
          <rect
            x="180"
            y="27"
            width="112"
            height="38"
            rx="8"
            fill="var(--nf-node-bg)"
            stroke="var(--nf-node-border)"
          />
          <rect
            x="193"
            y="40"
            width="10"
            height="12"
            rx="2"
            fill="var(--nf-icon-bg)"
            stroke="var(--nf-node-border)"
          />
          <text
            x="211"
            y="50"
            fill="var(--nf-node-muted)"
            fontSize="12"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            Document
          </text>
        </g>

        {/* Node / Document 2 */}
        <g>
          <rect
            x="180"
            y="88"
            width="112"
            height="38"
            rx="8"
            fill="var(--nf-node-bg)"
            stroke="var(--nf-node-border)"
          />
          <rect
            x="193"
            y="101"
            width="10"
            height="12"
            rx="2"
            fill="var(--nf-icon-bg)"
            stroke="var(--nf-node-border)"
          />
          <text
            x="211"
            y="111"
            fill="var(--nf-node-muted)"
            fontSize="12"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            Document
          </text>
        </g>

        {/* Slot / Missing node */}
        <g>
          <rect
            x="180.75"
            y="150.75"
            width="114.5"
            height="36.5"
            rx="7.5"
            fill="var(--nf-missing-bg)"
            stroke="#00B8ED"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text
            x="238"
            y="173"
            textAnchor="middle"
            fill="var(--nf-missing-text)"
            fontSize="11"
            fontWeight="400"
            fontFamily="var(--font-mono)"
          >
            Missing node
          </text>
        </g>

        {/* Detached / File ? */}
        <g className="animate-missing-file-drift">
          <rect
            x="278.5"
            y="192.5"
            width="77"
            height="31"
            rx="7.5"
            fill="var(--nf-node-bg)"
            stroke="#00B8ED"
            strokeWidth="1.5"
          />
          <text
            x="296.5"
            y="212"
            fill="var(--nf-node-text)"
            fontSize="11"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            File
          </text>
          <circle cx="329.5" cy="208" r="8" fill="var(--nf-missing-bg)" />
          <text
            x="329.5"
            y="211.5"
            textAnchor="middle"
            fill="var(--nf-missing-text)"
            fontSize="10"
            fontWeight="500"
            fontFamily="var(--font-mono)"
          >
            ?
          </text>
        </g>
      </svg>

      {/* Mobile composition (350 x 204, `22661` Light / `41028` Dark) */}
      <svg
        viewBox="0 0 350 204"
        fill="none"
        aria-hidden="true"
        data-testid="missing-document-illustration-mobile"
        className="mx-auto block aspect-[350/204] w-full max-w-[350px] md:hidden"
      >
        <defs>
          <pattern
            id={mobileGridId}
            x="10"
            y="10"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="10" cy="10" r="1" fill="var(--nf-dot)" />
          </pattern>
        </defs>

        <rect
          x="0.5"
          y="0.5"
          width="349"
          height="203"
          rx="13.5"
          fill="var(--nf-bg)"
          stroke="var(--nf-border)"
        />
        <rect x="10" y="10" width="320" height="180" fill={`url(#${mobileGridId})`} />

        {/* Canvas connectors (Mobile) */}
        <rect x="110" y="92" width="20" height="1.5" fill="var(--nf-conn)" />
        <rect x="130" y="40" width="1.5" height="108" fill="var(--nf-conn)" />
        <rect x="130" y="40" width="24" height="1.5" fill="var(--nf-conn)" />
        <rect x="130" y="92" width="24" height="1.5" fill="var(--nf-conn)" />
        <rect x="130" y="147" width="24" height="1.5" fill="#00B8ED" />

        {/* Node / Project */}
        <g>
          <rect
            x="20"
            y="75"
            width="90"
            height="34"
            rx="7"
            fill="var(--nf-node-bg)"
            stroke="var(--nf-node-border)"
          />
          <circle cx="34" cy="92" r="3" fill="#00B8ED" />
          <text
            x="43"
            y="96"
            fill="var(--nf-node-text)"
            fontSize="11"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            Project
          </text>
        </g>

        {/* Node / Document 1 */}
        <g>
          <rect
            x="154"
            y="23"
            width="106"
            height="34"
            rx="7"
            fill="var(--nf-node-bg)"
            stroke="var(--nf-node-border)"
          />
          <rect
            x="165"
            y="34.5"
            width="9"
            height="11"
            rx="2"
            fill="var(--nf-icon-bg)"
            stroke="var(--nf-node-border)"
          />
          <text
            x="180"
            y="44"
            fill="var(--nf-node-muted)"
            fontSize="11"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            Document
          </text>
        </g>

        {/* Node / Document 2 */}
        <g>
          <rect
            x="154"
            y="75"
            width="106"
            height="34"
            rx="7"
            fill="var(--nf-node-bg)"
            stroke="var(--nf-node-border)"
          />
          <rect
            x="165"
            y="86.5"
            width="9"
            height="11"
            rx="2"
            fill="var(--nf-icon-bg)"
            stroke="var(--nf-node-border)"
          />
          <text
            x="180"
            y="96"
            fill="var(--nf-node-muted)"
            fontSize="11"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            Document
          </text>
        </g>

        {/* Slot / Missing node */}
        <g>
          <rect
            x="154.75"
            y="130.75"
            width="108.5"
            height="32.5"
            rx="6.5"
            fill="var(--nf-missing-bg)"
            stroke="#00B8ED"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <text
            x="209"
            y="151"
            textAnchor="middle"
            fill="var(--nf-missing-text)"
            fontSize="10"
            fontWeight="400"
            fontFamily="var(--font-mono)"
          >
            Missing node
          </text>
        </g>

        {/* Detached / File ? */}
        <g className="animate-missing-file-drift">
          <rect
            x="256.5"
            y="162.5"
            width="73"
            height="27"
            rx="6.5"
            fill="var(--nf-node-bg)"
            stroke="#00B8ED"
            strokeWidth="1.5"
          />
          <text
            x="275"
            y="179.5"
            fill="var(--nf-node-text)"
            fontSize="10"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            File
          </text>
          <circle cx="304" cy="176" r="7" fill="var(--nf-missing-bg)" />
          <text
            x="304"
            y="179.5"
            textAnchor="middle"
            fill="var(--nf-missing-text)"
            fontSize="9"
            fontWeight="500"
            fontFamily="var(--font-mono)"
          >
            ?
          </text>
        </g>
      </svg>
    </div>
  )
}
