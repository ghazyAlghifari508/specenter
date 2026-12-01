import { Link } from '@tanstack/react-router'
import { PublicContainer } from '@/components/layout/public/public-container'
import { getButtonClassName } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { MissingDocumentIllustration } from './missing-document-illustration'

/**
 * Approved Public 404 experience (`11 · 404 Page`: Desktop `22048`/`40405`, Tablet `22353`/`40713`, Mobile `22646`/`41013`).
 * Intended to render inside `PublicLayout` cleanly (never standalone duplicating navbar/footer).
 */
export function PublicNotFound() {
  return (
    <section
      aria-labelledby="public-404-heading"
      data-testid="public-404-page"
      className="bg-background py-14 md:py-20 lg:py-24"
    >
      <PublicContainer>
        <div className="mx-auto flex max-w-[460px] flex-col items-center text-center">
          <MissingDocumentIllustration />

          <div className="mt-8 flex flex-col items-center">
            <span className="inline-flex h-6 items-center rounded-full bg-accent-subtle px-2.5 font-mono text-[12px] font-medium leading-[16px] text-accent-text bg-accent-subtle dark:text-accent-text">
              ERROR 404
            </span>

            <h1
              id="public-404-heading"
              className="mt-3 text-[30px] font-normal leading-[1.15] tracking-[-0.025em] text-foreground md:text-[36px] lg:text-[42px] lg:leading-[48px]"
            >
              Page not found
            </h1>

            <p className="mt-3 text-[15px] leading-[1.55] text-foreground-secondary md:text-[16px] md:leading-[25px]">
              The page you&apos;re looking for may have been moved or no longer exists.
            </p>
          </div>

          <div className="mt-7 flex w-full max-w-[350px] flex-col gap-2.5 md:mt-8 md:w-auto md:max-w-none md:flex-row md:items-center md:justify-center md:gap-3">
            <Link
              to="/"
              className={cn(
                getButtonClassName({ variant: 'primary', size: 'md' }),
                'w-full rounded-[8px] md:w-auto',
              )}
            >
              Back to home
            </Link>
            <Link
              to="/help"
              className={cn(
                getButtonClassName({ variant: 'secondary', size: 'md' }),
                'w-full rounded-[8px] md:w-auto',
              )}
            >
              Help center
            </Link>
          </div>
        </div>
      </PublicContainer>
    </section>
  )
}
