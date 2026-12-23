import { describe, expect, it, vi } from 'vitest'
import {
  createContactSubmissionService,
  normalizeContactHeaderText,
  resolveContactClientKey,
} from '@/server/contact/service'
import { createFixedWindowRateLimiter } from '@/server/contact/rate-limit'
import {
  createHttpWebhookContactDeliveryAdapter,
  loadContactDeliveryConfig,
  type ContactDeliveryAdapter,
  type ContactDeliveryMessage,
} from '@/server/contact/delivery'

const silentLogger = { info: () => {}, warn: () => {}, error: () => {} }

const validPayload = {
  name: 'Alex Morgan',
  email: 'alex@example.com',
  topic: 'technical' as const,
  subject: 'Export question',
  message: 'How does task export handle links?',
}

function createDeliveredAdapter(): ContactDeliveryAdapter & {
  calls: ContactDeliveryMessage[]
} {
  const calls: ContactDeliveryMessage[] = []
  return {
    calls,
    async deliver(message) {
      calls.push(message)
      return { status: 'delivered' }
    },
  }
}

describe('P14 contact abuse protection', () => {
  it('allows submissions up to the window limit and rejects the next one with a retry hint', () => {
    let now = 1_000_000
    const limiter = createFixedWindowRateLimiter({ windowMs: 10_000, max: 2, now: () => now })

    expect(limiter.consume('1.2.3.4').allowed).toBe(true)
    expect(limiter.consume('1.2.3.4').allowed).toBe(true)

    const blocked = limiter.consume('1.2.3.4')
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterMs).toBeGreaterThan(0)

    // A different client keeps its own window.
    expect(limiter.consume('5.6.7.8').allowed).toBe(true)

    now += 10_001
    expect(limiter.consume('1.2.3.4').allowed).toBe(true)
  })

  it('never trusts browser-supplied owner identity and uses only the proxy-appended hop', () => {
    const headers = new Headers({
      'x-forwarded-for': '203.0.113.9, 198.51.100.7',
    })
    expect(resolveContactClientKey(headers)).toBe('198.51.100.7')

    expect(resolveContactClientKey(new Headers({ 'x-forwarded-for': 'not-an-ip' }))).toBe('unknown')
    expect(resolveContactClientKey(new Headers({ 'x-real-ip': '198.51.100.8' }))).toBe(
      '198.51.100.8',
    )
    expect(resolveContactClientKey(new Headers())).toBe('unknown')
  })
})

describe('P14 contact submission service', () => {
  it('rejects malformed and oversized payloads before delivery', async () => {
    const adapter = createDeliveredAdapter()
    const service = createContactSubmissionService({
      adapter,
      limiter: createFixedWindowRateLimiter({ windowMs: 1000, max: 10 }),
      logger: silentLogger,
    })

    const tooLong = await service({ ...validPayload, message: 'x'.repeat(5001) }, '1.2.3.4')
    expect(tooLong).toEqual({ ok: false, reason: 'invalid' })

    const badEmail = await service({ ...validPayload, email: 'not-an-email' }, '1.2.3.4')
    expect(badEmail).toEqual({ ok: false, reason: 'invalid' })

    const extraField = await service({ ...validPayload, ownerId: 'someone-else' }, '1.2.3.4')
    expect(extraField).toEqual({ ok: false, reason: 'invalid' })

    expect(adapter.calls).toHaveLength(0)
  })

  it('strips CR/LF and control characters from header-bound fields', () => {
    expect(normalizeContactHeaderText('Hello\r\nBcc: victim@example.com')).toBe(
      'Hello Bcc: victim@example.com',
    )
    expect(normalizeContactHeaderText('A\u0000B\tC')).toBe('A B C')
  })

  it('returns an honest unavailable result when no delivery adapter is configured', async () => {
    const service = createContactSubmissionService({
      adapter: null,
      limiter: createFixedWindowRateLimiter({ windowMs: 1000, max: 10 }),
      logger: silentLogger,
    })

    expect(await service(validPayload, '1.2.3.4')).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('delivers once and treats a repeated identical submission as the same accepted message', async () => {
    const adapter = createDeliveredAdapter()
    const service = createContactSubmissionService({
      adapter,
      limiter: createFixedWindowRateLimiter({ windowMs: 60_000, max: 10 }),
      now: () => 5_000_000,
      logger: silentLogger,
    })

    const first = await service(validPayload, '1.2.3.4')
    expect(first.ok).toBe(true)
    const second = await service(validPayload, '1.2.3.4')
    expect(second).toEqual(first)

    expect(adapter.calls).toHaveLength(1)
    expect(adapter.calls[0]?.email).toBe('alex@example.com')
  })

  it('reports a failed delivery without leaking the message content', async () => {
    const failingAdapter: ContactDeliveryAdapter = {
      deliver: async () => ({ status: 'failed', retryable: true }),
    }
    const service = createContactSubmissionService({
      adapter: failingAdapter,
      limiter: createFixedWindowRateLimiter({ windowMs: 1000, max: 10 }),
      logger: silentLogger,
    })

    const result = await service(validPayload, '1.2.3.4')
    expect(result).toEqual({ ok: false, reason: 'submission-failed' })
  })

  it('rejects a client that exhausted its submission window', async () => {
    const adapter = createDeliveredAdapter()
    const service = createContactSubmissionService({
      adapter,
      limiter: createFixedWindowRateLimiter({ windowMs: 60_000, max: 1 }),
      logger: silentLogger,
    })

    expect((await service(validPayload, '1.2.3.4')).ok).toBe(true)
    expect(await service({ ...validPayload, subject: 'Second' }, '1.2.3.4')).toEqual({
      ok: false,
      reason: 'rate-limited',
    })
    expect(adapter.calls).toHaveLength(1)
  })
})

describe('P14 contact delivery configuration', () => {
  it('requires a server-owned https webhook and never accepts a browser-supplied destination', () => {
    expect(loadContactDeliveryConfig({})).toBeNull()
    expect(
      loadContactDeliveryConfig({ CONTACT_DELIVERY_WEBHOOK_URL: 'http://example.com/hook' }),
    ).toBeNull()
    expect(
      loadContactDeliveryConfig({
        CONTACT_DELIVERY_WEBHOOK_URL: 'https://contact.example.com/hook',
      }),
    ).toEqual({
      webhookUrl: 'https://contact.example.com/hook',
      token: undefined,
      timeoutMs: 8000,
    })
  })

  it('bounded HTTP webhook adapter posts JSON without following redirects', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(null, { status: 204 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    try {
      const adapter = createHttpWebhookContactDeliveryAdapter({
        webhookUrl: 'https://contact.example.com/hook',
        token: 'secret-token',
        timeoutMs: 5000,
      })
      const result = await adapter.deliver({
        referenceId: 'CT-1',
        name: 'Alex',
        email: 'alex@example.com',
        topic: 'general',
        subject: 'Hi',
        message: 'Hello',
        submittedAt: '2026-01-01T00:00:00.000Z',
      })
      expect(result).toEqual({ status: 'delivered' })

      const call = fetchMock.mock.calls[0]
      expect(call).toBeDefined()
      const [url, init] = call ?? [undefined, undefined]
      expect(String(url)).toBe('https://contact.example.com/hook')
      expect(init?.method).toBe('POST')
      expect(init?.redirect).toBe('error')
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer secret-token')
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>
      expect(body.referenceId).toBe('CT-1')
      expect(body.email).toBe('alex@example.com')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('maps provider failures honestly instead of reporting success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 503 })),
    )
    try {
      const adapter = createHttpWebhookContactDeliveryAdapter({
        webhookUrl: 'https://contact.example.com/hook',
        timeoutMs: 5000,
      })
      expect(
        await adapter.deliver({
          referenceId: 'CT-2',
          name: 'Alex',
          email: 'alex@example.com',
          topic: 'general',
          subject: 'Hi',
          message: 'Hello',
          submittedAt: '2026-01-01T00:00:00.000Z',
        }),
      ).toEqual({ status: 'failed', retryable: true })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
