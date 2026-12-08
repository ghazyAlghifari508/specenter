import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { getButtonClassName } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { NotFoundArtwork } from './not-found-artwork'

/**
 * Standalone not-found presentation.
 *
 * It renders without the marketing navbar, footer, badge, or illustration card:
 * the artwork itself is `4 · Specenter mark · 4`. The root not-found boundary and
 * any public route that reaches a genuine not-found condition render this page,
 * so a missing route keeps its not-found status and stays standalone.
 */
export function PublicNotFound() {
  return (
    <main
      aria-labelledby="public-404-heading"
      data-testid="public-404-page"
      className="flex min-h-dvh items-center justify-center bg-background px-6 py-8"
    >
      <div className="w-full max-w-[520px] text-center">
        <NotFoundArtwork />

        <h1
          id="public-404-heading"
          className="mt-8 text-[30px] font-medium leading-[1.2] tracking-[-0.02em] text-foreground sm:text-[38px]"
        >
          Page not found
        </h1>

        <p className="mx-auto mt-3.5 max-w-[440px] text-[15px] leading-[24px] text-foreground-secondary sm:text-[16px] sm:leading-[26px]">
          The page you&apos;re looking for doesn&apos;t exist or may have been moved.
        </p>

        <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            to="/"
            className={cn(
              getButtonClassName({ variant: 'primary', size: 'md' }),
              'h-10 w-full gap-1.5 sm:w-auto',
            )}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
          <Link
            to="/help"
            className="inline-flex h-10 items-center rounded-[6px] px-3 text-[14px] leading-[21px] font-medium text-foreground-secondary underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Help center
          </Link>
        </div>
      </div>
    </main>
  )
}
