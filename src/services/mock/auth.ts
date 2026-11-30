import type { AuthOutcome, AuthProvider, MockSessionUser } from '@/schemas/auth-onboarding'

export interface MockAuthRequest {
  provider: AuthProvider
  mode: 'login' | 'register'
  outcomeOverride?: AuthOutcome
  delayMs?: number
}

export type MockAuthResult =
  | {
      ok: true
      user: MockSessionUser
    }
  | {
      ok: false
      outcome: Exclude<AuthOutcome, 'success'>
      message: string
    }

export interface AuthService {
  authenticateWithProvider: (request: MockAuthRequest) => Promise<MockAuthResult>
}

const DEFAULT_AUTH_DELAY_MS = 320

const FIXTURE_USERS: Record<AuthProvider, MockSessionUser> = {
  google: {
    id: 'mock-user-google-01',
    displayName: 'Jordan Lee',
    email: 'jordan.lee@example.com',
    provider: 'google',
    avatar: null,
    providerAccountId: 'google-mock-user-google-01',
    providerUsername: null,
  },
  github: {
    id: 'mock-user-github-01',
    displayName: 'Alex Rivera',
    email: 'alex.rivera@example.com',
    provider: 'github',
    avatar: null,
    providerAccountId: 'github-mock-user-github-01',
    providerUsername: 'alex.rivera',
  },
}

const ERROR_MESSAGES: Record<Exclude<AuthOutcome, 'success'>, string> = {
  'authentication-error': "Couldn't sign in. Please try again.",
  'network-error': "Couldn't connect. Check your connection and try again.",
  'account-conflict': 'An account already exists',
}

function wait(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export function createMockAuthService(): AuthService {
  return {
    async authenticateWithProvider(request: MockAuthRequest): Promise<MockAuthResult> {
      const delay = request.delayMs ?? DEFAULT_AUTH_DELAY_MS
      await wait(delay)

      const outcome = request.outcomeOverride ?? 'success'
      if (outcome !== 'success') {
        return {
          ok: false,
          outcome,
          message: ERROR_MESSAGES[outcome],
        }
      }

      return {
        ok: true,
        user: FIXTURE_USERS[request.provider],
      }
    },
  }
}

export const mockAuthService: AuthService = createMockAuthService()
