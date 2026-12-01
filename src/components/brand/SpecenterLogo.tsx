import type { CSSProperties } from 'react'
import { CORNER_A, CORNER_B, LOCKUP_VIEWBOX, MARK_VIEWBOX, WORDMARK } from './geometry'
import './styles/logo-animation.css'

export type LogoTone = 'inherit' | 'light' | 'dark'
export type LogoMotion = 'assemble' | 'align' | 'focus'
export interface LogoProps {
  kind?: 'lockup' | 'mark'
  /** Width in pixels or a CSS length. Height follows the SVG aspect ratio. */
  size?: number | string
  tone?: LogoTone
  monochrome?: boolean
  decorative?: boolean
  className?: string
  style?: CSSProperties
}

export function MarkParts() {
  return (
    <>
      <path className="sp-part-a" d={CORNER_A} fill="currentColor" />
      <path className="sp-part-b" d={CORNER_B} fill="currentColor" />
      <rect
        className="sp-center"
        x="40"
        y="40"
        width="20"
        height="20"
        rx="3"
        fill="var(--sp-logo-accent, #00B8ED)"
      />
    </>
  )
}

/** Shared SVG. Animation classes are controlled only by the public wrappers. */
export function LogoArtwork({
  kind = 'lockup',
  size,
  tone = 'inherit',
  monochrome = false,
  decorative = false,
  className,
  style,
}: LogoProps) {
  const lockup = kind === 'lockup'
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={['sp-logo', `sp-logo--${tone}`, monochrome && 'sp-logo--mono', className]
        .filter(Boolean)
        .join(' ')}
      viewBox={lockup ? LOCKUP_VIEWBOX : MARK_VIEWBOX}
      width={size ?? (lockup ? 180 : 32)}
      style={{ height: 'auto', ...style }}
      focusable="false"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'Specenter'}
      aria-hidden={decorative || undefined}
    >
      {lockup ? (
        <>
          <g className="sp-mark-motion">
            <g transform="scale(.76)">
              <MarkParts />
            </g>
          </g>
          <path className="sp-wordmark" d={WORDMARK} fill="currentColor" />
        </>
      ) : (
        <g className="sp-mark-motion">
          <MarkParts />
        </g>
      )}
    </svg>
  )
}

export function SpecenterLogo(props: LogoProps) {
  return <LogoArtwork {...props} />
}
