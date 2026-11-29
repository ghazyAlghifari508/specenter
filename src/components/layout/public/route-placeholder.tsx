import { PublicContainer } from './public-container'

export interface RoutePlaceholderProps {
  title: string
  description: string
  ownerTask: string
  routeLabel: string
}

/**
 * Minimal temporary placeholder rendered only for confirmed F04–F09 navigation
 * destinations until their owning task builds the full screen implementation.
 */
export function RoutePlaceholder({
  title,
  description,
  ownerTask,
  routeLabel,
}: RoutePlaceholderProps) {
  return (
    <PublicContainer className="py-16 md:py-24">
      <div className="max-w-2xl">
        <p className="font-mono text-xs text-foreground-muted">
          {ownerTask} · {routeLabel}
        </p>
        <h1 className="mt-2 text-2xl font-normal tracking-tight text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-foreground-secondary">{description}</p>
      </div>
    </PublicContainer>
  )
}
