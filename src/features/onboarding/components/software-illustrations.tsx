import type { SoftwareType } from '@/schemas/auth-onboarding'

type SoftwareTileVariant = Exclude<SoftwareType, 'other'>

function WebApplicationIllustration() {
  return (
    <div className="relative h-[68px] w-[132px] overflow-hidden rounded-[6px] border border-border-strong bg-surface dark:border-border-strong dark:bg-[#1C1C1C]">
      <div className="flex h-[14px] items-center gap-1 bg-surface-subtle px-1.5 dark:bg-[#242424]">
        <span className="h-[5px] w-[5px] rounded-[2px] bg-foreground-muted" />
        <span className="h-[5px] w-[5px] rounded-[2px] bg-foreground-muted" />
        <span className="ml-1 h-1.5 w-16 rounded-[2px] bg-surface dark:bg-[#1C1C1C]" />
      </div>
      <div className="space-y-1.5 p-2.5">
        <div className="h-2 w-[76px] rounded-[2px] bg-foreground-muted/35" />
        <div className="h-2 w-8 rounded-[3px] bg-accent" />
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <div className="h-3.5 rounded-[3px] border border-border bg-surface-subtle dark:bg-[#242424]" />
          <div className="h-3.5 rounded-[3px] border border-border bg-surface-subtle dark:bg-[#242424]" />
        </div>
      </div>
    </div>
  )
}

function MobileApplicationIllustration() {
  return (
    <div className="relative flex h-[72px] w-[48px] flex-col justify-between overflow-hidden rounded-[10px] border-[1.5px] border-border-strong bg-surface p-1.5 pb-0 dark:border-border-strong dark:bg-[#1C1C1C]">
      <div className="flex flex-col items-center gap-1.5">
        <span className="h-[3px] w-4 rounded-[2px] bg-foreground-muted/50" />
        <div className="h-5 w-full rounded-[4px] bg-accent-subtle dark:bg-[#0D2C36]" />
        <div className="h-2.5 w-full rounded-[3px] bg-surface-subtle dark:bg-[#242424]" />
        <div className="h-1.5 w-6 self-start rounded-[2px] bg-foreground-muted/35" />
      </div>
      <div className="-mx-1.5 h-2.5 bg-surface-subtle dark:bg-[#242424]" />
    </div>
  )
}

function SaasProductIllustration() {
  return (
    <div className="relative flex h-[68px] w-[132px] overflow-hidden rounded-[6px] border border-border-strong bg-surface dark:border-border-strong dark:bg-[#1C1C1C]">
      <div className="flex w-7 shrink-0 flex-col gap-1.5 bg-surface-subtle p-1.5 pt-2.5 dark:bg-[#242424]">
        <div className="h-1 w-4 rounded-[2px] bg-accent" />
        <div className="h-1 w-3.5 rounded-[2px] bg-foreground-muted/40" />
      </div>
      <div className="flex flex-1 flex-col justify-between p-2">
        <div className="grid grid-cols-2 gap-1.5">
          <div className="h-[18px] rounded-[3px] bg-surface-subtle dark:bg-[#242424]" />
          <div className="h-[18px] rounded-[3px] bg-surface-subtle dark:bg-[#242424]" />
        </div>
        <div className="flex items-end justify-between gap-1 pt-1">
          <span className="h-3 w-2 rounded-[2px] bg-foreground-muted/30" />
          <span className="h-[18px] w-2 rounded-[2px] bg-foreground-muted/30" />
          <span className="h-3.5 w-2 rounded-[2px] bg-foreground-muted/30" />
          <span className="h-6 w-2 rounded-[2px] bg-accent" />
          <span className="h-5 w-2 rounded-[2px] bg-foreground-muted/30" />
          <span className="h-7 w-2 rounded-[2px] bg-accent" />
        </div>
      </div>
    </div>
  )
}

function BackendApiIllustration() {
  return (
    <div className="relative flex h-[68px] w-[132px] items-center justify-between px-1">
      <div className="flex h-6 w-10 items-center justify-center rounded-[5px] border border-accent bg-surface font-mono text-[10px] font-medium text-accent-text dark:bg-[#1C1C1C] dark:text-[#67D8F7]">
        API
      </div>
      <div className="relative h-10 flex-1">
        <span className="absolute top-1/2 left-0 h-[2px] w-1/2 -translate-y-1/2 bg-foreground-muted/45" />
        <span className="absolute top-2 bottom-2 left-1/2 w-[2px] -translate-x-1/2 bg-foreground-muted/45" />
        <span className="absolute top-2 right-0 left-1/2 h-[2px] bg-accent" />
        <span className="absolute right-0 bottom-2 left-1/2 h-[2px] bg-foreground-muted/45" />
      </div>
      <div className="flex flex-col justify-between gap-3">
        <div className="h-5 w-12 rounded-[5px] border border-border-strong bg-surface dark:border-border-strong dark:bg-[#1C1C1C]" />
        <div className="h-[22px] w-12 rounded-[5px] border border-border-strong bg-surface dark:border-border-strong dark:bg-[#1C1C1C]" />
      </div>
    </div>
  )
}

function InternalToolIllustration() {
  return (
    <div className="flex h-[68px] w-[132px] flex-col justify-between rounded-[6px] border border-border-strong bg-surface p-2 dark:border-border-strong dark:bg-[#1C1C1C]">
      <div className="flex items-center gap-1.5">
        <div className="h-2.5 flex-1 rounded-[3px] bg-surface-subtle dark:bg-[#242424]" />
        <div className="h-2.5 w-9 rounded-[3px] bg-accent-subtle dark:bg-[#0D2C36]" />
      </div>
      <div className="space-y-2">
        {[true, false, false].map((active, idx) => (
          <div key={idx} className="flex items-center gap-1.5">
            <span
              className={
                active
                  ? 'h-1.5 w-1.5 shrink-0 rounded-[2px] bg-accent'
                  : 'h-1.5 w-1.5 shrink-0 rounded-[2px] bg-foreground-muted/45'
              }
            />
            <span className="h-[5px] w-12 rounded-[2px] bg-foreground-muted/35" />
            <span className="h-[5px] flex-1 rounded-[2px] bg-foreground-muted/25" />
          </div>
        ))}
      </div>
    </div>
  )
}

function PersonalProjectIllustration() {
  return (
    <div className="flex h-[68px] w-[132px] flex-col justify-between rounded-[6px] border border-border-strong bg-surface p-2.5 dark:border-border-strong dark:bg-[#1C1C1C]">
      <div className="flex items-center gap-2">
        <span className="h-3.5 w-3.5 shrink-0 rounded-[4px] border border-accent bg-accent-subtle dark:bg-[#0D2C36]" />
        <div className="space-y-1">
          <div className="h-1.5 w-14 rounded-[2px] bg-foreground-muted/45" />
          <div className="h-1 w-9 rounded-[2px] bg-foreground-muted/30" />
        </div>
      </div>
      <div className="h-6 w-full rounded-[4px] border border-border bg-surface-subtle dark:bg-[#242424]" />
    </div>
  )
}

const ILLUSTRATION_MAP: Record<SoftwareTileVariant, () => React.JSX.Element> = {
  'web-applications': WebApplicationIllustration,
  'mobile-applications': MobileApplicationIllustration,
  'saas-products': SaasProductIllustration,
  'backend-apis': BackendApiIllustration,
  'internal-tools': InternalToolIllustration,
  'personal-projects': PersonalProjectIllustration,
}

export function SoftwareIllustration({ variant }: { variant: SoftwareTileVariant }) {
  const Graphic = ILLUSTRATION_MAP[variant]
  return (
    <div
      aria-hidden="true"
      className="flex h-[88px] w-full items-center justify-center rounded-[8px] bg-surface-subtle dark:bg-[#202020]"
    >
      <Graphic />
    </div>
  )
}
