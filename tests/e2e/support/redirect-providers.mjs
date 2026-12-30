/**
 * Preloaded into the E2E web server. Requests to the OAuth and payment
 * providers go to the local stand-ins, and any other outside request fails, so
 * a test run can never reach a real service.
 */
import http from 'node:http'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'

const providers = new URL(process.env.E2E_PROVIDERS_URL)
const HOSTS = new Set([
  'oauth2.googleapis.com',
  'github.com',
  'api.github.com',
  'app.sandbox.midtrans.com',
  'api.sandbox.midtrans.com',
])
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]'])

function assertStandIn(hostname) {
  if (!HOSTS.has(hostname)) throw new Error(`E2E blocked a request to ${hostname}`)
}

const nativeFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init)
  const url = new URL(request.url)
  if (LOCAL.has(url.hostname)) return nativeFetch(input, init)
  assertStandIn(url.hostname)
  return nativeFetch(new URL(`/${url.hostname}${url.pathname}${url.search}`, providers), {
    method: request.method,
    headers: request.headers,
    ...(request.body ? { body: await request.text() } : {}),
  })
}

// The Midtrans client uses node:https with an options object.
https.request = (options, callback) => {
  const hostname = options.hostname ?? options.host
  assertStandIn(hostname)
  return http.request(
    {
      method: options.method,
      headers: { ...options.headers, host: providers.host },
      hostname: providers.hostname,
      port: providers.port,
      path: `/${hostname}${options.path}`,
    },
    callback,
  )
}
syncBuiltinESMExports()
