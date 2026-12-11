import { LogoLoader } from '@/components/brand'

/**
 * The single shared full-page loading presentation for application
 * initialization and workspace hydration.
 *
 * It renders only the animated Specenter mark (`LogoLoader` loading
 * variant) centered on the theme-aware application background: no
 * wordmark, no visible loading caption, no second spinner, and no
 * artificial delay. The accessible loading label stays screen-reader
 * only via the `LogoLoader` default.
 *
 * The caller owns the lifecycle (for example `UserProtectedLayoutRoute`
 * in `_user`, which reports session initialization, account-access
 * checks, and project hydration into one boot condition), so this
 * screen stays mounted continuously instead of a sequence of separate
 * loaders, and unmounts as soon as the required state is ready.
 * Route-level pages must reuse this component instead of presenting
 * their own full-page spinner or caption.
 */
export function WorkspaceBootScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground-secondary">
      <LogoLoader size={96} />
    </div>
  )
}
