import { SpecenterLogo } from '@/components/brand'

/**
 * The single shared full-page loading presentation for application
 * initialization and workspace hydration.
 *
 * It renders the static Specenter mark above the approved animated
 * progress bar — the same `generation-progress` markup, dimensions, and
 * animation used by `GenerationState` — centered on the theme-aware
 * application background: no pulsating standalone logo loop, no wordmark,
 * no visible loading caption, no second spinner, and no artificial delay.
 * The accessible loading label stays screen-reader only.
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
      <div role="status" className="flex w-[260px] max-w-full flex-col items-center">
        <SpecenterLogo kind="mark" size={96} decorative />
        <span className="sp-visually-hidden">Loading Specenter</span>
        <div
          role="progressbar"
          aria-label="Loading Specenter"
          aria-valuetext="In progress"
          className="generation-progress mt-[10px] h-[3px] w-full overflow-hidden rounded-full bg-border"
        >
          <span className="generation-progress-indicator block h-full w-[34%] rounded-full bg-accent" />
        </div>
      </div>
    </div>
  )
}
