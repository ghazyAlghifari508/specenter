import { Loader2 } from 'lucide-react'
import { GitHubMark, GoogleMark } from '@/components/shared/provider-logo'
import type { AuthProvider } from '@/schemas/auth-onboarding'
import { cn } from '@/lib/cn'

interface ProviderButtonProps {
  provider: AuthProvider
  isLoading: boolean
  isDisabled: boolean
  onClick: (provider: AuthProvider) => void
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
        <GoogleMark />
      ) : (
        <GitHubMark />
      )}
      <span>{label}</span>
    </button>
  )
}
