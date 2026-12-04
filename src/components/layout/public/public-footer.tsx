import { Link } from '@tanstack/react-router'
import { SpecenterLogo } from '@/components/brand'
import { PublicContainer } from './public-container'
import { FOOTER_BRAND_COPY, FOOTER_COLUMNS, FOOTER_COPYRIGHT } from './public-navigation'

/**
 * Shared public footer. Semantic theme tokens keep its surface and controls aligned
 * with the public page in Light, Dark, and System themes.
 */
export function PublicFooter() {
  return (
    <footer className="mt-auto w-full bg-background text-foreground">
      <PublicContainer className="pt-10 md:pt-12 lg:pt-14">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between md:gap-10 md:pb-8 lg:gap-16 lg:pb-10">
          {/* Brand Column */}
          <div className="flex shrink-0 flex-col gap-2.5 pb-6 md:w-[200px] md:gap-3 md:pb-0 lg:w-[280px] lg:gap-3.5">
            <Link
              to="/"
              className="inline-flex w-fit items-center gap-2 rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:gap-2.5"
            >
              <span className="inline-flex md:hidden">
                <SpecenterLogo
                  kind="lockup"
                  size={96}
                  tone="inherit"
                  style={{ color: 'var(--foreground)' }}
                />
              </span>
              <span className="hidden md:inline-flex lg:hidden">
                <SpecenterLogo
                  kind="lockup"
                  size={108}
                  tone="inherit"
                  style={{ color: 'var(--foreground)' }}
                />
              </span>
              <span className="hidden lg:inline-flex">
                <SpecenterLogo
                  kind="lockup"
                  size={118}
                  tone="inherit"
                  style={{ color: 'var(--foreground)' }}
                />
              </span>
            </Link>
            <p className="text-[13px] leading-[21px] text-foreground-secondary lg:text-[14px] lg:leading-[22px]">
              {FOOTER_BRAND_COPY}
            </p>
          </div>

          {/* 3 Navigation Columns: 2-column grid on Mobile, 3 columns on Tablet/Desktop */}
          <div className="grid grid-cols-2 gap-6 pb-6 md:flex md:flex-1 md:justify-between md:gap-8 md:pb-0">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.id} className="flex flex-col gap-2 lg:gap-3">
                <h2 className="text-[12px] font-medium leading-[18px] text-foreground lg:text-[13px] lg:leading-[20px]">
                  {column.title}
                </h2>
                <ul className="flex flex-col gap-2 lg:gap-2.5">
                  {column.links.map((item) => (
                    <li key={`${column.id}-${item.label}`}>
                      <Link
                        to={item.to}
                        params={item.params}
                        search={item.search}
                        hash={item.hash}
                        className="inline-block rounded-[4px] text-[13px] leading-[20px] text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:text-[14px] lg:leading-[21px]"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Row */}
        <div className="border-t border-border py-4 lg:py-5">
          <p className="text-[12px] leading-[18px] text-foreground-secondary md:text-[13px] md:leading-[20px]">
            {FOOTER_COPYRIGHT}
          </p>
        </div>
      </PublicContainer>
    </footer>
  )
}
