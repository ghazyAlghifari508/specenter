import '@tanstack/react-start/server-only'

/**
 * Production security headers.
 *
 * The CSP is derived from actual application requirements with documented
 * exceptions (see docs/backend/security.md):
 * - `'unsafe-inline'` for scripts/styles is required by TanStack Start
 *   hydration markup and the sandboxed Design editing bridge. `'unsafe-eval'`
 *   is never allowed.
 * - Midtrans Snap scripts/frames are the only third-party script origin.
 * - `connect-src https:` covers Sentry transport and OAuth/provider calls
 *   without pinning unstable ingest hostnames.
 * - Design previews render inside sandboxed iframes that inherit this policy;
 *   their generated HTML is separately validated and restricted.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://accounts.google.com https://github.com",
  "script-src 'self' 'unsafe-inline' https://app.sandbox.midtrans.com https://app.midtrans.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "frame-src 'self' https://app.sandbox.midtrans.com https://app.midtrans.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
].join('; ')

export interface SecurityHeaderOptions {
  /** True only when the request is known to be served over HTTPS. */
  isHttps: boolean
}

export function buildSecurityHeaders(options: SecurityHeaderOptions): Record<string, string> {
  const headers: Record<string, string> = {
    'content-security-policy': CONTENT_SECURITY_POLICY,
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), usb=()',
  }

  if (options.isHttps) {
    headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains'
  }

  return headers
}

/**
 * HTTPS detection behind the trusted Caddy reverse proxy, which sets
 * X-Forwarded-Proto. The header is only used to decide whether HSTS is safe to
 * send; it never grants authorization.
 */
export function isHttpsRequest(request: Request): boolean {
  if (request.url.startsWith('https:')) {
    return true
  }
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase()
  return forwardedProto === 'https'
}

export function applySecurityHeaders(response: Response, request: Request): Response {
  const headers = new Headers(response.headers)
  const securityHeaders = buildSecurityHeaders({ isHttps: isHttpsRequest(request) })
  for (const [name, value] of Object.entries(securityHeaders)) {
    headers.set(name, value)
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}
