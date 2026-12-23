import { describe, expect, it } from 'vitest'
import { evaluateRuntimeConfiguration } from '@/server/config/production'
import { evaluateHealthRequest } from '@/server/health/endpoints'
import { applySecurityHeaders, buildSecurityHeaders } from '@/server/security/headers'

const validProductionEnv: Record<string, string> = {
  NODE_ENV: 'production',
  APP_URL: 'https://app.specenter.test',
  BETTER_AUTH_URL: 'https://app.specenter.test',
  DATABASE_URL: 'postgres://user:placeholder@db.internal:5432/specenter',
  BETTER_AUTH_SECRET: 'x'.repeat(48),
  GOOGLE_CLIENT_ID: 'google-client-id',
  GOOGLE_CLIENT_SECRET: 'google-client-secret',
  GITHUB_CLIENT_ID: 'github-client-id',
  GITHUB_CLIENT_SECRET: 'github-client-secret',
}

const variablesIn = (report: ReturnType<typeof evaluateRuntimeConfiguration>) =>
  [...report.errors, ...report.warnings].map((diagnostic) => diagnostic.variable)

describe('P14 production configuration validation', () => {
  it('keeps an ordinary development environment ready without backend secrets', () => {
    const report = evaluateRuntimeConfiguration({ NODE_ENV: 'development' })
    expect(report.ready).toBe(true)
    expect(report.errors).toEqual([])
    expect(report.integrations.auth).toBe(false)
  })

  it('rejects a production environment missing core configuration', () => {
    const report = evaluateRuntimeConfiguration({ NODE_ENV: 'production' })
    expect(report.ready).toBe(false)
    const variables = variablesIn(report)
    expect(variables).toContain('APP_URL')
    expect(variables).toContain('BETTER_AUTH_URL')
    expect(variables).toContain('DATABASE_URL')
    expect(variables).toContain('BETTER_AUTH_SECRET')
  })

  it('rejects non-HTTPS public production URLs while allowing loopback verification', () => {
    const report = evaluateRuntimeConfiguration({
      ...validProductionEnv,
      APP_URL: 'http://app.specenter.test',
      BETTER_AUTH_URL: 'http://app.specenter.test',
    })
    expect(report.ready).toBe(false)
    expect(variablesIn(report)).toContain('APP_URL')

    const loopback = evaluateRuntimeConfiguration({
      ...validProductionEnv,
      APP_URL: 'http://localhost:3000',
      BETTER_AUTH_URL: 'http://localhost:3000',
    })
    expect(loopback.ready).toBe(true)
  })

  it('accepts a complete production environment and keeps commercial checkout gated', () => {
    const report = evaluateRuntimeConfiguration(validProductionEnv)
    expect(report.errors).toEqual([])
    expect(report.ready).toBe(true)
    expect(report.integrations.auth).toBe(true)
    expect(report.integrations.googleOAuth).toBe(true)
    expect(report.integrations.githubOAuth).toBe(true)
    expect(report.integrations.midtrans).toBe('disabled')
    expect(report.warnings.map((warning) => warning.variable)).toContain('MIDTRANS_PRICE_*')
  })

  it('rejects production Midtrans mode without server and client keys', () => {
    const report = evaluateRuntimeConfiguration({
      ...validProductionEnv,
      MIDTRANS_IS_PRODUCTION: 'true',
    })
    expect(report.ready).toBe(false)
    expect(variablesIn(report)).toContain('MIDTRANS_SERVER_KEY')
    expect(variablesIn(report)).toContain('MIDTRANS_CLIENT_KEY')
  })

  it('rejects ambiguous boolean values instead of guessing', () => {
    const report = evaluateRuntimeConfiguration({
      ...validProductionEnv,
      MIDTRANS_IS_PRODUCTION: 'yes',
    })
    expect(report.ready).toBe(false)
    expect(variablesIn(report)).toContain('MIDTRANS_IS_PRODUCTION')
  })

  it('reports contact delivery as unavailable for an invalid public webhook', () => {
    const report = evaluateRuntimeConfiguration({
      ...validProductionEnv,
      CONTACT_DELIVERY_WEBHOOK_URL: 'http://contact.example.com/hook',
    })
    expect(report.integrations.contactDelivery).toBe(false)
    expect(report.warnings.map((warning) => warning.variable)).toContain(
      'CONTACT_DELIVERY_WEBHOOK_URL',
    )
  })

  it('never echoes configured secret values in diagnostics', () => {
    const secret = 'super-secret-value-that-must-not-leak-123456'
    const report = evaluateRuntimeConfiguration({
      ...validProductionEnv,
      BETTER_AUTH_SECRET: 'short',
      MIDTRANS_SERVER_KEY: secret,
      MIDTRANS_CLIENT_KEY: secret,
      MIDTRANS_IS_PRODUCTION: 'true',
    })
    const serialized = JSON.stringify(report)
    expect(serialized).not.toContain(secret)
    expect(serialized).not.toContain('placeholder')
  })
})

describe('P14 security headers', () => {
  it('sets baseline headers and a justified CSP without unsafe-eval', () => {
    const headers = buildSecurityHeaders({ isHttps: true })
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(headers['x-frame-options']).toBe('DENY')
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(headers['content-security-policy']).toContain("object-src 'none'")
    expect(headers['content-security-policy']).not.toContain('unsafe-eval')
    expect(headers['strict-transport-security']).toContain('max-age=')
  })

  it('does not send HSTS over plain HTTP', () => {
    expect(buildSecurityHeaders({ isHttps: false })['strict-transport-security']).toBeUndefined()
  })

  it('preserves the response body, status and existing headers', async () => {
    const response = new Response('hello', {
      status: 201,
      headers: { 'content-type': 'text/plain', 'x-existing': 'kept' },
    })
    const secured = applySecurityHeaders(response, new Request('https://app.specenter.test/'))
    expect(secured.status).toBe(201)
    expect(secured.headers.get('x-existing')).toBe('kept')
    expect(secured.headers.get('content-type')).toBe('text/plain')
    expect(secured.headers.get('x-content-type-options')).toBe('nosniff')
    expect(await secured.text()).toBe('hello')
  })
})

describe('P14 health endpoints', () => {
  const readyConfig = () => ({ ready: true })

  it('answers liveness without touching the database', async () => {
    let checked = false
    const response = await evaluateHealthRequest(
      { method: 'GET', pathname: '/api/health' },
      {
        checkDatabase: async () => {
          checked = true
        },
        evaluateConfiguration: readyConfig,
      },
    )
    expect(response).toEqual({ status: 200, body: { status: 'ok' } })
    expect(checked).toBe(false)
  })

  it('reports readiness only after configuration and database checks succeed', async () => {
    const ready = await evaluateHealthRequest(
      { method: 'GET', pathname: '/api/ready' },
      { checkDatabase: async () => {}, evaluateConfiguration: readyConfig },
    )
    expect(ready).toEqual({ status: 200, body: { status: 'ready' } })

    const databaseDown = await evaluateHealthRequest(
      { method: 'GET', pathname: '/api/ready' },
      {
        checkDatabase: async () => {
          throw new Error('connection refused')
        },
        evaluateConfiguration: readyConfig,
      },
    )
    expect(databaseDown).toEqual({ status: 503, body: { status: 'unavailable' } })

    const configurationInvalid = await evaluateHealthRequest(
      { method: 'GET', pathname: '/api/ready' },
      { checkDatabase: async () => {}, evaluateConfiguration: () => ({ ready: false }) },
    )
    expect(configurationInvalid).toEqual({ status: 503, body: { status: 'unavailable' } })
  })

  it('ignores unrelated paths and non-GET health methods', async () => {
    const deps = { checkDatabase: async () => {}, evaluateConfiguration: readyConfig }
    expect(await evaluateHealthRequest({ method: 'GET', pathname: '/pricing' }, deps)).toBeNull()

    const post = await evaluateHealthRequest({ method: 'POST', pathname: '/api/health' }, deps)
    expect(post?.status).toBe(405)
  })
})
