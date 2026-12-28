import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { AlertCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  resolvePostAuthDestination,
  sanitizeInternalRedirect,
  type AuthOutcome,
  type AuthProvider,
} from '@/schemas/auth-onboarding'
import { resolvePendingIdeaDestination } from '@/lib/pending-idea'
import { betterAuthService, readCallbackErrorOutcome } from '@/services/auth-client-adapter'
import type { AuthService } from '@/services/auth'
import { useSessionStore } from '@/stores/session'
import { AccountConflict } from './components/account-conflict'
import { AuthLayout } from './components/auth-layout'
import { ProviderButton } from './components/provider-button'

interface AuthPageProps {
  mode: 'login' | 'register'
  redirectParam?: string
  authService?: AuthService
  /** Optional forced outcome, used only by isolated UI tests. */
  outcomeOverride?: AuthOutcome
}

interface AuthFormCardProps {
  mode: 'login' | 'register'
  safeRedirect: string | null
  authService: AuthService
  outcomeOverride?: AuthOutcome
  initialErrorOutcome?: Exclude<AuthOutcome, 'success'> | null
}

function AuthFormCard({
  mode,
  safeRedirect,
  authService,
  outcomeOverride,
  initialErrorOutcome = null,
}: AuthFormCardProps) {
  const navigate = useNavigate()

  const [pendingProvider, setPendingProvider] = useState<AuthProvider | null>(null)
  const [errorState, setErrorState] = useState<{
    outcome: Exclude<AuthOutcome, 'success'>
    message: string
  } | null>(() =>
    initialErrorOutcome
      ? {
          outcome: initialErrorOutcome,
          message: AUTH_OUTCOME_MESSAGES[initialErrorOutcome],
        }
      : null,
  )

  const mountedRef = useRef(true)
  const requestIdRef = useRef(0)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      requestIdRef.current += 1
    }
  }, [])

  const isLogin = mode === 'login'
  const heading = isLogin ? 'Sign in to Specenter' : 'Create your account'
  const subtitle = isLogin
    ? 'Choose a provider to continue to your workspace'
    : 'Start planning your software architecture today'

  async function handleProviderSelect(provider: AuthProvider) {
    if (pendingProvider !== null) {
      return
    }

    if (outcomeOverride && outcomeOverride !== 'success') {
      setErrorState({
        outcome: outcomeOverride,
        message: AUTH_OUTCOME_MESSAGES[outcomeOverride],
      })
      return
    }

    const requestId = ++requestIdRef.current
    setPendingProvider(provider)
    setErrorState(null)

    const result = await authService.signInWithProvider({
      provider,
      redirectTo: resolvePendingIdeaDestination(safeRedirect),
    })

    if (!mountedRef.current || requestId !== requestIdRef.current) {
      return
    }

    setPendingProvider(null)

    if (!result.ok) {
      setErrorState({ outcome: result.outcome, message: result.message })
      return
    }
    // Success hands the browser to the provider; the post-callback effect below
    // routes the account once a real session exists.
  }

  if (errorState?.outcome === 'account-conflict') {
    return (
      <AccountConflict
        onBackToSignIn={() => {
          setErrorState(null)
          if (!isLogin) {
            void navigate({
              to: '/login',
              search: safeRedirect ? { redirect: safeRedirect } : {},
            })
          }
        }}
      />
    )
  }

  return (
    <section aria-labelledby="auth-page-heading" className="text-center">
      <div className="mb-7 space-y-2">
        <h1
          id="auth-page-heading"
          className="text-[28px] leading-[1.2] font-normal tracking-[-0.025em] text-foreground md:text-[32px]"
        >
          {heading}
        </h1>
        <p className="text-[14px] leading-[1.5] text-foreground-secondary md:text-[15px]">
          {subtitle}
        </p>
      </div>

      {errorState ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-danger/30 bg-danger-subtle/60 px-3.5 py-2.5 text-left text-[13px] leading-[1.45] text-danger-text dark:border-danger/40 dark:bg-danger/15"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorState.message}</span>
        </div>
      ) : null}

      <div className="space-y-3">
        <ProviderButton
          provider="google"
          isLoading={pendingProvider === 'google'}
          isDisabled={pendingProvider !== null}
          onClick={(provider) => void handleProviderSelect(provider)}
        />

        <ProviderButton
          provider="github"
          isLoading={pendingProvider === 'github'}
          isDisabled={pendingProvider !== null}
          onClick={(provider) => void handleProviderSelect(provider)}
        />
      </div>

      <p className="mt-5 text-[12px] leading-[1.55] text-foreground-muted">
        By continuing, you agree to Specenter&apos;s{' '}
        <Link
          to="/terms"
          className="underline decoration-border underline-offset-3 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-sm"
        >
          Terms of Service
        </Link>{' '}
        and{' '}
        <Link
          to="/privacy"
          className="underline decoration-border underline-offset-3 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-sm"
        >
          Privacy Policy
        </Link>
        .
      </p>
    </section>
  )
}

const AUTH_OUTCOME_MESSAGES: Record<Exclude<AuthOutcome, 'success'>, string> = {
  'authentication-error': "Couldn't sign in. Please try again.",
  'network-error': "Couldn't connect. Check your connection and try again.",
  'account-conflict': 'An account already exists',
}

export function AuthPage({
  mode,
  redirectParam,
  authService = betterAuthService,
  outcomeOverride,
}: AuthPageProps) {
  const navigate = useNavigate()
  const status = useSessionStore((state) => state.status)
  const onboardingStatus = useSessionStore((state) => state.onboardingStatus)
  const safeRedirect = sanitizeInternalRedirect(redirectParam)
  const callbackError = useRouterState({
    select: (state) => {
      const searchStr = state.location.searchStr
      if (typeof searchStr === 'string' && searchStr.length > 0) {
        const params = new URLSearchParams(searchStr)
        if (params.has('error')) {
          return readCallbackErrorOutcome(params.get('error'))
        }
      }
      const search: unknown = state.location.search
      if (search && typeof search === 'object' && 'error' in search) {
        return readCallbackErrorOutcome(search.error)
      }
      return null
    },
  })

  useEffect(() => {
    if (status !== 'authenticated') {
      return
    }
    const intended = resolvePendingIdeaDestination(safeRedirect)
    const destination = resolvePostAuthDestination(onboardingStatus, intended)
    if (destination === '/onboarding' || destination.startsWith('/onboarding?')) {
      void navigate({
        to: '/onboarding',
        search: intended ? { redirect: intended } : {},
        replace: true,
      })
      return
    }
    void navigate({ to: destination as never, replace: true })
  }, [navigate, onboardingStatus, safeRedirect, status])

  return (
    <AuthLayout mode={mode} safeRedirect={safeRedirect}>
      <AuthFormCard
        key={mode}
        mode={mode}
        safeRedirect={safeRedirect}
        authService={authService}
        outcomeOverride={outcomeOverride}
        initialErrorOutcome={callbackError}
      />
    </AuthLayout>
  )
}
