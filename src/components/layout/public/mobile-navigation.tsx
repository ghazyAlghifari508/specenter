import { Link } from '@tanstack/react-router'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { useEffect, useId, useState, type RefObject } from 'react'
import { cn } from '@/lib/cn'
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

export const MOBILE_MENU_PANEL_ID = 'public-mobile-navigation-panel'

export interface MobileNavigationProps {
  isOpen: boolean
  onClose: () => void
  triggerRef: RefObject<HTMLButtonElement | null>
  pathname: string
  hash: string
}

/**
 * Anchored mobile navigation disclosure matching `Mobile Navbar / Open`,
 * `Mobile Navbar / Product Expanded`, and `Mobile Navbar / Resources Expanded`
 * in `01 · Global Navigation` (`public:23514`..`23686`, `28857`..`29034`).
 */
export function MobileNavigation({
  isOpen,
  onClose,
  triggerRef,
  pathname,
  hash,
}: MobileNavigationProps) {
  const [expandedSection, setExpandedSection] = useState<'product' | 'resources' | null>(null)
  const productPanelId = useId()
  const resourcesPanelId = useId()

  useEffect(() => {
    if (!isOpen) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        triggerRef.current?.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose, triggerRef])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return
    }
    const mediaQuery = window.matchMedia('(min-width: 768px)')
    const handleViewportChange = (event: MediaQueryListEvent) => {
      if (event.matches && isOpen) {
        onClose()
      }
    }
    mediaQuery.addEventListener('change', handleViewportChange)
    return () => {
      mediaQuery.removeEventListener('change', handleViewportChange)
    }
  }, [isOpen, onClose])

  if (!isOpen) {
    return null
  }

  const productOpen = expandedSection === 'product'
  const resourcesOpen = expandedSection === 'resources'
  const pricingActive = isPricingActive(pathname)
  const resourcesActive = isResourcesActive(pathname)
  const faqActive = isFaqActive(pathname, hash)

  const handleNavigate = () => {
    setExpandedSection(null)
    onClose()
  }

  return (
    <div id={MOBILE_MENU_PANEL_ID} className="border-b border-border bg-surface md:hidden">
      <nav aria-label="Mobile navigation" className="flex flex-col gap-1 p-5">
        <div>
          <button
            type="button"
            aria-expanded={productOpen}
            aria-controls={productPanelId}
            onClick={() => setExpandedSection((prev) => (prev === 'product' ? null : 'product'))}
            className="flex w-full items-center justify-between rounded-[6px] py-3 text-[15px] font-medium leading-[21px] text-foreground transition-colors hover:text-foreground-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span>Product</span>
            <ChevronDown
              className={cn(
                'size-4 text-foreground-secondary motion-safe:transition-transform duration-150',
                productOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>

          {productOpen ? (
            <div id={productPanelId} className="flex flex-col gap-1 pb-2 pl-3">
              {PRODUCT_DROPDOWN_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    hash={item.hash}
                    onClick={handleNavigate}
                    className="flex items-center gap-3 rounded-[8px] p-2.5 text-[14px] font-medium leading-[19px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-[7px] border border-border bg-surface-subtle text-foreground-secondary">
                      <Icon className="size-[15px]" aria-hidden="true" />
                    </span>
                    <span>{item.label}</span>
                  </Link>
                )
              })}
              <Link
                to={PRODUCT_FOOTER_LINK.to}
                hash={PRODUCT_FOOTER_LINK.hash}
                onClick={handleNavigate}
                className="flex items-center justify-between rounded-[6px] px-2.5 py-2 text-[13px] font-medium leading-[18px] text-accent-text transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              >
                <span>{PRODUCT_FOOTER_LINK.label}</span>
                <ArrowRight className="size-3.5 text-foreground-secondary" aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </div>

        <Link
          to="/pricing"
          onClick={handleNavigate}
          aria-current={pricingActive ? 'page' : undefined}
          className={cn(
            'flex items-center rounded-[6px] py-3 text-[15px] font-medium leading-[21px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
            pricingActive
              ? 'bg-accent-subtle px-2.5 text-accent-text'
              : 'text-foreground hover:text-foreground-secondary',
          )}
        >
          Pricing
        </Link>

        <div>
          <button
            type="button"
            aria-expanded={resourcesOpen}
            aria-controls={resourcesPanelId}
            onClick={() =>
              setExpandedSection((prev) => (prev === 'resources' ? null : 'resources'))
            }
            className={cn(
              'flex w-full items-center justify-between rounded-[6px] py-3 text-[15px] font-medium leading-[21px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              resourcesActive
                ? 'text-accent-text'
                : 'text-foreground hover:text-foreground-secondary',
            )}
          >
            <span>Resources</span>
            <ChevronDown
              className={cn(
                'size-4 text-foreground-secondary motion-safe:transition-transform duration-150',
                resourcesOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>

          {resourcesOpen ? (
            <div id={resourcesPanelId} className="flex flex-col gap-1 pb-2 pl-3">
              {RESOURCES_DROPDOWN_ITEMS.map((item) => {
                const Icon = item.icon
                const active = isResourceItemActive(item.id, pathname)
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    onClick={handleNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-[8px] p-2.5 text-[14px] font-medium leading-[19px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
                      active
                        ? 'bg-accent-subtle text-accent-text'
                        : 'text-foreground hover:bg-surface-hover',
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
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </div>
          ) : null}
        </div>

        <Link
          to="/"
          hash={LANDING_ANCHOR_IDS.faq}
          onClick={handleNavigate}
          aria-current={faqActive ? 'page' : undefined}
          className={cn(
            'flex items-center rounded-[6px] py-3 text-[15px] font-medium leading-[21px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
            faqActive
              ? 'bg-accent-subtle px-2.5 text-accent-text'
              : 'text-foreground hover:text-foreground-secondary',
          )}
        >
          FAQ
        </Link>
      </nav>

      <div className="flex flex-col gap-2.5 border-t border-border p-5">
        <Link
          to={TOP_LEVEL_AUTH_ACTIONS.login.to}
          onClick={handleNavigate}
          className="inline-flex h-[42px] w-full items-center justify-center rounded-[6px] border border-border bg-surface text-[14px] font-medium leading-[20px] text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {TOP_LEVEL_AUTH_ACTIONS.login.label}
        </Link>
        <Link
          to={TOP_LEVEL_AUTH_ACTIONS.getStarted.to}
          onClick={handleNavigate}
          className="inline-flex h-10 w-full items-center justify-center rounded-[6px] bg-accent text-[14px] font-medium leading-[20px] text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {TOP_LEVEL_AUTH_ACTIONS.getStarted.label}
        </Link>
      </div>
    </div>
  )
}
