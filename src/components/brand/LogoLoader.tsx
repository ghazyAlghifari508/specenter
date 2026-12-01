import { LogoArtwork, type LogoProps } from './SpecenterLogo'

export interface LogoLoaderProps extends Omit<LogoProps, 'kind' | 'decorative' | 'className'> {
  label?: string
  showLabel?: boolean
  variant?: 'loading' | 'processing'
  className?: string
}
/** Use only while the actual operation is pending; parent owns lifecycle. */
export function LogoLoader({
  label = 'Loading Specenter',
  showLabel = false,
  variant = 'loading',
  className,
  size = 48,
  ...props
}: LogoLoaderProps) {
  return (
    <div className={['sp-logo-status', className].filter(Boolean).join(' ')} role="status">
      <LogoArtwork
        {...props}
        kind="mark"
        size={size}
        decorative
        className={`sp-loop sp-loop--${variant}`}
      />
      <span className={showLabel ? 'sp-logo-status-label' : 'sp-visually-hidden'}>{label}</span>
    </div>
  )
}
