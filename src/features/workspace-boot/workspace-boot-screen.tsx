import { LogoSplash } from '@/components/brand'

/**
 * The single full-page loading presentation for workspace initialization.
 *
 * It reuses the branded Specenter splash verbatim — logo geometry, reveal
 * animation, wordmark, typography, text positioning, dimensions, centering,
 * light/dark appearance — so that every initializing boundary of the signed-in
 * application (session hydration, account-access check, project record
 * hydration) is covered by one screen that stays mounted continuously instead
 * of a sequence of separate loaders.
 *
 * The workspace shell owns the lifecycle; see `UserProtectedLayoutRoute`.
 */
export function WorkspaceBootScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground-secondary">
      {/* The branded animation alone carries the loading state; the caption stays
          screen-reader only so no visible text offsets the centered logo. */}
      <LogoSplash size={240} label="Loading workspace" />
    </div>
  )
}
