import { Link } from '@tanstack/react-router'
import { Globe } from 'lucide-react'
import { BrandMark } from '@/components/shared/brand-mark'
import { PublicContainer } from './public-container'
import { FOOTER_BRAND_COPY, FOOTER_COLUMNS, FOOTER_COPYRIGHT } from './public-navigation'

/**
 * Intentionally dark public footer matching FigCraft `Footer` across
 * `10 · Legal`, `04 · Help Center`, `06 · Changelog`, `07 · Contact`, and `11 · 404 Page`.
 * Keeps `#161616` surface in both Light and Dark themes while adapting the Brand Mark
 * background (`#FFFFFF` Light vs `#1C1C1C` Dark) and icon tones per FigCraft Dark artboards.
 * Social icons and language indicator remain non-navigational until official external URLs
 * and localization options are established.
 */
export function PublicFooter() {
  return (
    <footer className="mt-auto w-full bg-[#161616] text-white">
      <PublicContainer className="pt-12 md:pt-16 lg:pt-20">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between md:gap-10 md:pb-12 lg:gap-16 lg:pb-16">
          {/* Brand Column */}
          <div className="flex shrink-0 flex-col gap-2.5 pb-6 md:w-[200px] md:gap-3 md:pb-0 lg:w-[280px] lg:gap-3.5">
            <Link
              to="/"
              className="inline-flex w-fit items-center gap-2 rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:gap-2.5"
            >
              <span className="inline-flex md:hidden">
                <BrandMark size={22} tone="inverse" />
              </span>
              <span className="hidden md:inline-flex lg:hidden">
                <BrandMark size={24} tone="inverse" />
              </span>
              <span className="hidden lg:inline-flex">
                <BrandMark size={26} tone="inverse" />
              </span>
              <span className="text-[15px] font-medium leading-[23px] tracking-[-0.02em] text-white lg:text-[16px] lg:leading-[24px]">
                Specenter
              </span>
            </Link>
            <p className="text-[13px] leading-[21px] text-[#B9B9B9] lg:text-[14px] lg:leading-[22px]">
              {FOOTER_BRAND_COPY}
            </p>
          </div>

          {/* 4 Navigation Columns: 2x2 grid on Mobile, 4 columns on Tablet/Desktop */}
          <div className="grid grid-cols-2 gap-6 pb-6 md:flex md:flex-1 md:justify-between md:gap-8 md:pb-0">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.id} className="flex flex-col gap-2 lg:gap-3">
                <h2 className="text-[12px] font-medium leading-[18px] text-white lg:text-[13px] lg:leading-[20px]">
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
                        className="inline-block rounded-[4px] text-[13px] leading-[20px] text-[#B9B9B9] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:text-[14px] lg:leading-[21px]"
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
        <div className="flex flex-col items-start gap-3 border-t border-white/20 py-5 md:flex-row md:items-center md:justify-between lg:py-6">
          <p className="order-2 text-[12px] leading-[18px] text-[#B9B9B9] md:order-1 md:text-[13px] md:leading-[20px]">
            {FOOTER_COPYRIGHT}
          </p>

          <div className="order-1 flex items-center gap-4 md:order-2 lg:gap-5">
            <div
              className="flex items-center gap-3 text-[#B9B9B9] dark:text-[#8E8E8A]"
              aria-label="Social channels"
            >
              <span
                title="GitHub (URL not yet configured)"
                className="inline-flex size-4 items-center justify-center"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                  aria-label="GitHub"
                  role="img"
                >
                  <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
                  <path d="M9 18c-4.51 2-5-2-7-2" />
                </svg>
              </span>
              <span
                title="Twitter (URL not yet configured)"
                className="inline-flex size-4 items-center justify-center"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                  aria-label="Twitter"
                  role="img"
                >
                  <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
                </svg>
              </span>
              <span
                title="LinkedIn (URL not yet configured)"
                className="inline-flex size-4 items-center justify-center"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                  aria-label="LinkedIn"
                  role="img"
                >
                  <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                  <rect width="4" height="12" x="2" y="9" />
                  <circle cx="4" cy="4" r="2" />
                </svg>
              </span>
            </div>

            <div
              aria-label="Language: English"
              className="hidden h-[34px] items-center gap-2 rounded-[6px] border border-white/20 px-2.5 py-1.5 text-[13px] leading-[20px] text-[#B9B9B9] md:inline-flex"
            >
              <Globe className="size-3.5 text-[#B9B9B9] dark:text-[#8E8E8A]" aria-hidden="true" />
              <span>English</span>
            </div>
          </div>
        </div>
      </PublicContainer>
    </footer>
  )
}
