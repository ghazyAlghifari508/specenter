import { Link, useLocation } from '@tanstack/react-router'
import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { BrandMark } from '@/components/shared/brand-mark'
import { ThemeIconToggle } from '@/components/shared/theme-toggle'
import { getButtonClassName } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/cn'
import { MOBILE_MENU_PANEL_ID, MobileNavigation } from './mobile-navigation'
import {
  isFaqActive,
  isPricingActive,
  isResourceItemActive,
  isResourcesActive,
  LANDING_ANCHOR_IDS,
  PRODUCT_DROPDOWN_ITEMS,
  PRODUCT_FOOTER_LINK,
  RESOURCES_DROPDOWN_ITEMS,
  TOP_LEVEL_AUTH_ACTIONS,
} from './public-navigation'

type OpenDesktopMenu = 'product' | 'resources' | null

const NAV_LINK_BASE =
  'inline-flex items-center gap-1 rounded-[6px] px-2.5 py-2 text-[14px] leading-[21px] transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:px-3'

/**
 * Reusable Specenter public navbar matching `01 · Global Navigation`
 * Desktop (1440px / 72px), Tablet (768px / 68px), and Mobile (390px / 64px).
 */
export function PublicNavbar() {
  const location = useLocation()
  const pathname = location.pathname
  const hash = location.hash

  const [openMenu, setOpenMenu] = useState<OpenDesktopMenu>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)

  const pricingActive = isPricingActive(pathname)
  const resourcesActive = isResourcesActive(pathname)
  const faqActive = isFaqActive(pathname, hash)

  return (
    <header className="w-full border-b border-border bg-background">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between px-5 md:h-[68px] md:px-10 lg:h-[72px] lg:px-16">
        <Link
          to="/"
          onClick={() => {
            setOpenMenu(null)
            setMobileOpen(false)
          }}
          className="inline-flex shrink-0 items-center gap-2 rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:gap-2.5"
        >
          <span className="inline-flex md:hidden">
            <BrandMark size={24} />
          </span>
          <span className="hidden md:inline-flex lg:hidden">
            <BrandMark size={26} />
          </span>
          <span className="hidden lg:inline-flex">
            <BrandMark size={28} />
          </span>
          <span className="text-[15px] font-medium leading-[22.5px] tracking-[-0.02em] text-foreground lg:text-[16px] lg:leading-[24px]">
            Specenter
          </span>
        </Link>

        {/* Desktop & Tablet Primary Navigation */}
        <nav aria-label="Main navigation" className="hidden items-center gap-0.5 md:flex">
          <Popover
            open={openMenu === 'product'}
            onOpenChange={(nextOpen) => setOpenMenu(nextOpen ? 'product' : null)}
          >
            <PopoverTrigger
              type="button"
              aria-expanded={openMenu === 'product'}
              className={cn(
                NAV_LINK_BASE,
                openMenu === 'product'
                  ? 'bg-surface-hover font-medium text-foreground'
                  : 'font-normal text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
              )}
            >
              <span>Product</span>
              <ChevronDown
                className={cn(
                  'size-3.5 text-foreground-muted motion-safe:transition-transform duration-150',
                  openMenu === 'product' && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="start"
              sideOffset={6}
              className="w-[560px] max-w-[calc(100vw-2rem)] rounded-[12px] border border-border bg-surface-elevated p-3 shadow-[var(--shadow-composer)]"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PRODUCT_DROPDOWN_ITEMS.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.id}
                      to={item.to}
                      hash={item.hash}
                      onClick={() => setOpenMenu(null)}
                      className="flex items-start gap-3 rounded-[8px] p-2.5 transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-[7px] border border-border bg-surface-subtle text-foreground-secondary">
                        <Icon className="size-[15px]" aria-hidden="true" />
                      </span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-[14px] font-medium leading-[19px] text-foreground">
                          {item.label}
                        </span>
                        <span className="text-[12px] leading-[17px] text-foreground-secondary">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  )
                })}
              </div>
              <div className="mt-2 border-t border-border pt-2.5">
                <Link
                  to={PRODUCT_FOOTER_LINK.to}
                  hash={PRODUCT_FOOTER_LINK.hash}
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium leading-[18px] text-accent-text transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                >
                  <span>{PRODUCT_FOOTER_LINK.label}</span>
                  <ArrowRight className="size-3.5 text-foreground-secondary" aria-hidden="true" />
                </Link>
              </div>
            </PopoverContent>
          </Popover>

          <Link
            to="/pricing"
            aria-current={pricingActive ? 'page' : undefined}
            className={cn(
              NAV_LINK_BASE,
              pricingActive
                ? 'bg-accent-subtle font-medium text-accent-text'
                : 'font-normal text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            Pricing
          </Link>

          <Popover
            open={openMenu === 'resources'}
            onOpenChange={(nextOpen) => setOpenMenu(nextOpen ? 'resources' : null)}
          >
            <PopoverTrigger
              type="button"
              aria-expanded={openMenu === 'resources'}
              className={cn(
                NAV_LINK_BASE,
                resourcesActive
                  ? 'bg-accent-subtle font-medium text-accent-text'
                  : openMenu === 'resources'
                    ? 'bg-surface-hover font-medium text-foreground'
                    : 'font-normal text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
              )}
            >
              <span>Resources</span>
              <ChevronDown
                className={cn(
                  'size-3.5 text-foreground-muted motion-safe:transition-transform duration-150',
                  openMenu === 'resources' && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="start"
              sideOffset={6}
              className="w-[300px] max-w-[calc(100vw-2rem)] rounded-[12px] border border-border bg-surface-elevated p-2.5 shadow-[var(--shadow-composer)]"
            >
              <div className="flex flex-col gap-1">
                {RESOURCES_DROPDOWN_ITEMS.map((item) => {
                  const Icon = item.icon
                  const active = isResourceItemActive(item.id, pathname)
                  return (
                    <Link
                      key={item.id}
                      to={item.to}
                      onClick={() => setOpenMenu(null)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-start gap-3 rounded-[8px] p-2.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
                        active ? 'bg-accent-subtle' : 'hover:bg-surface-hover',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-[7px] border border-border',
                          active
                            ? 'bg-surface text-accent-text'
                            : 'bg-surface-subtle text-foreground-secondary',
                        )}
                      >
                        <Icon className="size-[15px]" aria-hidden="true" />
                      </span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span
                          className={cn(
                            'text-[14px] font-medium leading-[19px]',
                            active ? 'text-accent-text' : 'text-foreground',
                          )}
                        >
                          {item.label}
                        </span>
                        <span className="text-[12px] leading-[17px] text-foreground-secondary">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  )
                })}
              </div>
            </PopoverContent>
          </Popover>

          <Link
            to="/"
            hash={LANDING_ANCHOR_IDS.faq}
            activeOptions={{ exact: true, includeHash: true }}
            aria-current={faqActive ? 'page' : undefined}
            className={cn(
              NAV_LINK_BASE,
              faqActive
                ? 'bg-accent-subtle font-medium text-accent-text'
                : 'font-normal text-foreground-secondary hover:bg-surface-hover hover:text-foreground',
            )}
          >
            FAQ
          </Link>
        </nav>

        {/* Desktop & Tablet Right Actions */}
        <div className="hidden items-center gap-2 md:flex lg:gap-2.5">
          <ThemeIconToggle />
          <Link
            to={TOP_LEVEL_AUTH_ACTIONS.login.to}
            className={getButtonClassName({
              variant: 'secondary',
              size: 'md',
              className:
                'md:h-[36px] md:px-[14px] md:text-[13px] lg:h-[41px] lg:px-[16px] lg:text-[14px]',
            })}
          >
            {TOP_LEVEL_AUTH_ACTIONS.login.label}
          </Link>
          <Link
            to={TOP_LEVEL_AUTH_ACTIONS.getStarted.to}
            className={getButtonClassName({
              variant: 'primary',
              size: 'md',
              className:
                'md:h-[34px] md:px-[14px] md:text-[13px] lg:h-[39px] lg:px-[16px] lg:text-[14px]',
            })}
          >
            {TOP_LEVEL_AUTH_ACTIONS.getStarted.label}
          </Link>
        </div>

        {/* Mobile Right Actions */}
        <div className="flex items-center gap-2.5 md:hidden">
          <ThemeIconToggle />
          {!mobileOpen ? (
            <Link
              to={TOP_LEVEL_AUTH_ACTIONS.login.to}
              className="rounded-[6px] px-1.5 py-1.5 text-[14px] font-normal leading-[21px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {TOP_LEVEL_AUTH_ACTIONS.login.label}
            </Link>
          ) : null}
          <button
            ref={mobileTriggerRef}
            type="button"
            aria-expanded={mobileOpen}
            aria-controls={MOBILE_MENU_PANEL_ID}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex size-[34px] shrink-0 items-center justify-center rounded-[6px] border border-border bg-surface text-foreground-secondary transition-colors duration-150 hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {mobileOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <MobileNavigation
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        triggerRef={mobileTriggerRef}
        pathname={pathname}
        hash={hash}
      />
    </header>
  )
}
