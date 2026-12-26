import { Link } from '@tanstack/react-router'
import { CheckCircle2, ShieldQuestion, XCircle } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { SpecenterLogo } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  deviceAuthorizationService,
  type DeviceAuthorizationService,
  type DeviceAuthorizationStatus,
} from '@/services/device-authorization'
import { useSessionStore } from '@/stores/session'

interface DeviceApprovalPageProps {
  /** The CLI-provided user code, if the URL included one. */
  userCode: string | null
  /** Injectable for isolated UI tests. */
  service?: DeviceAuthorizationService
}

interface VerifyResult {
  /** Request key the result belongs to, so stale responses are ignored. */
  key: string
  status: DeviceAuthorizationStatus | null
  error: string | null
}

/**
 * `/device` — approve a CLI sign-in request.
 *
 * The user must be signed in. Viewing a pending code claims it for their
 * account; only they can then approve or deny it. Approving hands the CLI a
 * revocable session token; it never elevates privileges.
 */
export function DeviceApprovalPage({
  userCode,
  service = deviceAuthorizationService,
}: DeviceApprovalPageProps) {
  const sessionStatus = useSessionStore((state) => state.status)
  const signedIn = sessionStatus === 'authenticated'

  const [code, setCode] = useState(userCode?.trim() ?? '')
  const [submittedCode, setSubmittedCode] = useState(userCode?.trim() ?? '')
  const [attempt, setAttempt] = useState(0)
  const [deciding, setDeciding] = useState(false)
  const [result, setResult] = useState<VerifyResult>({ key: '', status: null, error: null })

  const requestKey = signedIn && submittedCode ? `${submittedCode}#${attempt}` : ''
  const resultForRequest = result.key === requestKey && requestKey.length > 0 ? result : null
  const loading = requestKey.length > 0 && resultForRequest === null && !deciding

  useEffect(() => {
    if (!requestKey) return
    let cancelled = false
    void service.verify(submittedCode).then((response) => {
      if (cancelled) return
      setResult(
        response.ok
          ? { key: requestKey, status: response.view.status, error: null }
          : { key: requestKey, status: null, error: response.message },
      )
    })
    return () => {
      cancelled = true
    }
  }, [requestKey, submittedCode, service])

  async function handleDecision(decision: 'approve' | 'deny') {
    if (deciding) return
    setDeciding(true)
    const response =
      decision === 'approve'
        ? await service.approve(submittedCode)
        : await service.deny(submittedCode)
    setDeciding(false)
    setResult(
      response.ok
        ? { key: requestKey, status: response.view.status, error: null }
        : { key: requestKey, status: null, error: response.message },
    )
  }

  function handleSubmitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = code.trim().toUpperCase()
    if (trimmed.length === 0) {
      setResult({ key: '', status: null, error: 'Enter the code shown in your terminal.' })
      return
    }
    setAttempt((value) => value + 1)
    setSubmittedCode(trimmed)
  }

  const signedInRedirect = submittedCode
    ? `/device?user_code=${encodeURIComponent(submittedCode)}`
    : '/device'

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-16 shrink-0 items-center px-5 md:h-[72px] md:px-8 lg:px-12">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 rounded-sm text-[15px] font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <SpecenterLogo kind="lockup" size={112} />
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-8">
        <div className="w-full max-w-[420px]">
          <div className="rounded-[14px] border border-border bg-surface p-6 shadow-[var(--shadow-composer)] md:p-7">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-border bg-surface-muted text-foreground-secondary">
                <ShieldQuestion className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-[18px] font-semibold leading-6 text-foreground">
                  Authorize Specenter CLI
                </h1>
                <p className="mt-1 text-[13px] leading-5 text-foreground-secondary">
                  Approve a coding agent on this computer to retrieve your planning artifacts and
                  update task progress for the projects you own.
                </p>
              </div>
            </div>

            {!signedIn ? (
              <div className="mt-6">
                <p className="text-[13px] leading-5 text-foreground-secondary">
                  Sign in first, then approve the code shown in your terminal.
                </p>
                <Link
                  to="/login"
                  search={{ redirect: signedInRedirect }}
                  className="mt-4 inline-flex h-[34px] w-full items-center justify-center rounded-[6px] bg-accent px-[14px] text-[13px] font-medium text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Sign in to continue
                </Link>
              </div>
            ) : !submittedCode ? (
              <form onSubmit={handleSubmitCode} className="mt-6 flex flex-col gap-4">
                <Field label="Device code" htmlFor="device-code">
                  <Input
                    id="device-code"
                    name="user_code"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder="e.g. 9PWZ9652"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    autoFocus
                  />
                </Field>
                <Button type="submit" variant="primary" disabled={code.trim().length === 0}>
                  Continue
                </Button>
              </form>
            ) : resultForRequest && resultForRequest.error ? (
              <DeviceErrorState
                message={resultForRequest.error}
                onRetry={() => setAttempt((value) => value + 1)}
              />
            ) : loading ? (
              <p className="mt-6 text-[13px] text-foreground-secondary" role="status">
                Checking authorization code…
              </p>
            ) : resultForRequest?.status === 'approved' ? (
              <DeviceOutcomeState
                icon={<CheckCircle2 className="h-4.5 w-4.5 text-success" aria-hidden="true" />}
                title="Device approved"
                description="You can return to your terminal. The CLI is now signed in."
              />
            ) : resultForRequest?.status === 'denied' ? (
              <DeviceOutcomeState
                icon={<XCircle className="h-4.5 w-4.5 text-danger" aria-hidden="true" />}
                title="Request denied"
                description="The CLI was not authorized. Run `specenter login` again if this was a mistake."
              />
            ) : (
              <div className="mt-6">
                <div className="rounded-[10px] border border-border bg-surface-muted px-4 py-3">
                  <p className="text-[12px] uppercase tracking-[0.08em] text-foreground-muted">
                    Code
                  </p>
                  <p className="mt-0.5 font-mono text-[20px] font-semibold tracking-[0.12em] text-foreground">
                    {submittedCode}
                  </p>
                </div>
                <p className="mt-3 text-[13px] leading-5 text-foreground-secondary">
                  Only approve if you just ran <code className="font-mono">specenter login</code> in
                  your terminal. This grants access to your own projects, never administrator
                  privileges.
                </p>
                <div className="mt-5 flex gap-2">
                  <Button
                    variant="primary"
                    className="flex-1"
                    loading={deciding}
                    onClick={() => void handleDecision('approve')}
                  >
                    Approve
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1"
                    disabled={deciding}
                    onClick={() => void handleDecision('deny')}
                  >
                    Deny
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

function DeviceErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mt-6">
      <div
        role="alert"
        className="rounded-[10px] border border-danger/30 bg-danger-subtle px-4 py-3 text-[13px] leading-5 text-danger-foreground"
      >
        {message}
      </div>
      <Button variant="secondary" className="mt-4 w-full" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

function DeviceOutcomeState({
  icon,
  title,
  description,
}: {
  icon: ReactNode
  title: string
  description: string
}) {
  return (
    <div className="mt-6 flex items-start gap-3" role="status">
      <div className="mt-0.5">{icon}</div>
      <div>
        <p className="text-[14px] font-medium text-foreground">{title}</p>
        <p className="mt-1 text-[13px] leading-5 text-foreground-secondary">{description}</p>
      </div>
    </div>
  )
}
