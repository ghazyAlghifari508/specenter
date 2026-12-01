import { AnimatedLogo, type AnimatedLogoProps } from './AnimatedLogo'

export interface LogoSplashProps extends Omit<AnimatedLogoProps, 'decorative' | 'className'> {
  label?: string
  showLabel?: boolean
  className?: string
}
/** Inline centered branding for an existing loading boundary; no overlay or min delay. */
export function LogoSplash({
  label = 'Loading Specenter',
  showLabel = false,
  className,
  size = 240,
  ...props
}: LogoSplashProps) {
  return (
    <div
      className={['sp-logo-status', 'sp-logo-splash', className].filter(Boolean).join(' ')}
      role="status"
    >
      <AnimatedLogo {...props} size={size} decorative />
      <span className={showLabel ? 'sp-logo-status-label' : 'sp-visually-hidden'}>{label}</span>
    </div>
  )
}
