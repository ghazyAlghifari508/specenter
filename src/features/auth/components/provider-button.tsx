import { Loader2 } from 'lucide-react'
import googleLogoUrl from '@/assets/logos/google.svg'
import type { AuthProvider } from '@/schemas/auth-onboarding'
import { cn } from '@/lib/cn'

interface ProviderButtonProps {
  provider: AuthProvider
  isLoading: boolean
  isDisabled: boolean
  onClick: (provider: AuthProvider) => void
}

function GithubMark() {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      aria-hidden="true"
      className="h-5 w-5 shrink-0 text-foreground"
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10 1.667C5.397 1.667 1.667 5.398 1.667 10c0 3.687 2.388 6.809 5.698 7.912.416.077.569-.18.569-.401 0-.198-.008-.855-.011-1.552-2.318.503-2.807-.983-2.807-.983-.379-.962-.925-1.218-.925-1.218-.756-.517.057-.506.057-.506.836.059 1.277.858 1.277.858.742 1.272 1.948.905 2.423.692.075-.538.29-.905.528-1.113-1.85-.21-3.796-.925-3.796-4.118 0-.91.325-1.653.858-2.237-.086-.21-.372-1.058.081-2.206 0 0 .7-.224 2.292.854A7.99 7.99 0 0 1 10 5.692c.708.003 1.421.096 2.088.281 1.59-1.078 2.29-.854 2.29-.854.454 1.148.169 1.996.083 2.206.534.584.856 1.327.856 2.237 0 3.201-1.949 3.905-3.805 4.111.299.258.565.766.565 1.545 0 1.115-.01 2.014-.01 2.288 0 .222.15.482.573.4 3.307-1.106 5.692-4.226 5.692-7.911 0-4.602-3.73-8.333-8.333-8.333Z"
      />
    </svg>
  )
}

export function ProviderButton({ provider, isLoading, isDisabled, onClick }: ProviderButtonProps) {
  const providerName = provider === 'google' ? 'Google' : 'GitHub'
  const label = isLoading ? `Connecting to ${providerName}...` : `Continue with ${providerName}`

  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-busy={isLoading || undefined}
      onClick={() => onClick(provider)}
      className={cn(
        'flex h-[46px] w-full items-center justify-center gap-3 rounded-[10px] border border-border-input bg-surface px-4 text-[14px] font-medium text-foreground transition-colors',
        'hover:bg-surface-hover-solid dark:hover:bg-surface-hover',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'active:bg-surface-selected disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:bg-surface',
      )}
    >
      {isLoading ? (
        <Loader2
          className="h-4 w-4 shrink-0 animate-spin text-foreground-secondary"
          aria-hidden="true"
        />
      ) : provider === 'google' ? (
        <img src={googleLogoUrl} alt="" width={20} height={20} className="h-5 w-5 shrink-0" />
      ) : (
        <GithubMark />
      )}
      <span>{label}</span>
    </button>
  )
}
