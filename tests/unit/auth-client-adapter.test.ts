// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { betterAuthService, readCallbackErrorOutcome } from '@/services/auth-client-adapter'

const signInSocial = vi.hoisted(() => vi.fn())

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    signIn: {
      social: signInSocial,
    },
  },
}))

describe('Better Auth OAuth initiation', () => {
  beforeEach(() => {
    signInSocial.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('hands successful callbacks to the server completion route with the sanitized destination', async () => {
    signInSocial.mockResolvedValueOnce({
      data: { url: 'https://accounts.google.com/o/oauth2/auth' },
    })
    const result = await betterAuthService.signInWithProvider({
      provider: 'google',
      redirectTo: '/projects/proj_1/discovery',
    })
    expect(result).toEqual({ ok: true })
    expect(signInSocial).toHaveBeenCalledWith({
      provider: 'google',
      callbackURL: '/auth/complete?redirect=%2Fprojects%2Fproj_1%2Fdiscovery',
      errorCallbackURL: '/login?error=1',
      disableRedirect: true,
    })
    signInSocial.mockResolvedValueOnce({ data: { url: 'https://accounts.github.com/login' } })
    await expect(
      betterAuthService.signInWithProvider({
        provider: 'github',
        redirectTo: 'https://evil.example',
      }),
    ).resolves.toEqual({ ok: true })
    expect(signInSocial).toHaveBeenLastCalledWith({
      provider: 'github',
      callbackURL: '/auth/complete',
      errorCallbackURL: '/login?error=1',
      disableRedirect: true,
    })
  })

  it('maps callback error codes to recoverable failure outcomes', () => {
    expect(readCallbackErrorOutcome('1')).toBe('authentication-error')
    expect(readCallbackErrorOutcome('account_not_linked')).toBe('account-conflict')
    expect(readCallbackErrorOutcome(null)).toBeNull()
  })
})
