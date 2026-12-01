import { LogoArtwork, type LogoProps, type LogoMotion } from './SpecenterLogo'

export interface AnimatedLogoProps extends Omit<LogoProps, 'kind'> {
  motion?: LogoMotion
  /** Change this only on an explicit replay, not on routine re-renders. */
  replayKey?: string | number
}
/** One-shot logo + wordmark reveal. No timers, no gating application readiness. */
export function AnimatedLogo({
  motion = 'assemble',
  replayKey,
  className,
  ...props
}: AnimatedLogoProps) {
  return (
    <LogoArtwork
      key={replayKey}
      {...props}
      kind="lockup"
      className={['sp-intro', `sp-intro--${motion}`, className].filter(Boolean).join(' ')}
    />
  )
}
