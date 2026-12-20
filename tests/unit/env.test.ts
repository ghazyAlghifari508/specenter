import { describe, expect, it } from 'vitest'
import { DEFAULT_AI_MODEL_ID, resolveAiModelId } from '@/server/ai'
import { getPublicEnv } from '@/lib/env'
import { getServerEnv, requireServerEnvKeys } from '@/server/env'

describe('environment parsing', () => {
  it('parses public environment when optional values are unset or blank', () => {
    const parsed = getPublicEnv({
      VITE_APP_URL: '',
      VITE_SENTRY_DSN: '   ',
    })

    expect(parsed).toEqual({})
  })

  it('parses server environment without requiring backend credentials', () => {
    const parsed = getServerEnv({
      NODE_ENV: 'development',
      DATABASE_URL: '',
      SENTRY_DSN: '',
    })

    expect(parsed.NODE_ENV).toBe('development')
    expect(parsed.DATABASE_URL).toBeUndefined()
    expect(parsed.SENTRY_DSN).toBeUndefined()
  })

  it('throws a clear error when deferred backend keys are explicitly required but missing', () => {
    expect(() => requireServerEnvKeys(['DATABASE_URL'], {})).toThrowError(
      /Missing required server environment variables: DATABASE_URL/,
    )
  })

  it('defaults the 9Router model to specenter while allowing explicit overrides', () => {
    expect(getServerEnv({ NINE_ROUTER_MODEL: 'specenter' }).NINE_ROUTER_MODEL).toBe('specenter')
    expect(getServerEnv({ NINE_ROUTER_MODEL: '   ' }).NINE_ROUTER_MODEL).toBeUndefined()
    expect(DEFAULT_AI_MODEL_ID).toBe('specenter')
    expect(resolveAiModelId({ NINE_ROUTER_MODEL: undefined })).toBe('specenter')
    expect(resolveAiModelId({ NINE_ROUTER_MODEL: 'openrouter/custom-model' })).toBe(
      'openrouter/custom-model',
    )
  })
})
