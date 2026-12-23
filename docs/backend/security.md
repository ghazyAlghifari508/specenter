# Security Boundaries

Status: P14 review of the implemented boundaries. No browser-based penetration testing was
performed (explicitly excluded); structural verification uses the existing unit, component,
integration, HTTP and database tests plus the checks documented here.

## 1. Trust boundaries

| Boundary                   | Authority                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| Browser session            | Better Auth session cookie; validated server-side on every request                       |
| Application identity       | `accounts.id`, derived from the authenticated session; never a browser-supplied owner id |
| Administrator identity     | Persisted `accounts.is_admin`, re-read on every administrative request                   |
| Account restriction        | Persisted `account_restrictions` row evaluated with server time                          |
| Subscription entitlement   | PostgreSQL billing records resolved with server time                                     |
| Payment success            | Midtrans signature + official status API; never Snap browser callbacks                   |
| Project/artifact authority | PostgreSQL rows scoped by `owner_id`; browser overlay is deferred-only                   |
| AI execution authority     | `execution_operations` ownership, fencing generation and lease                           |
| Worker health              | Persisted heartbeat with freshness bound, not a process guess                            |
| Contact delivery           | Server-owned HTTPS webhook destination; browser never supplies a recipient               |
| Forwarded headers          | Trusted only at the Caddy reverse-proxy boundary; never used for authorization           |

## 2. Authorization and ownership matrix

Legend: **A** authentication, **O** ownership, **ADM** administrator, **R** restriction check,
**V** input validation, **P** state preconditions, **C** concurrency protection.

| Entry point                                                     | A                        | O                       | ADM           | R   | V                                  | P                                            | C                                         | Unauthorized response                  |
| --------------------------------------------------------------- | ------------------------ | ----------------------- | ------------- | --- | ---------------------------------- | -------------------------------------------- | ----------------------------------------- | -------------------------------------- |
| Public routes (`/`, pricing, help, contact, legal, auth pages)  | no                       | n/a                     | no            | n/a | search params only                 | n/a                                          | n/a                                       | n/a                                    |
| Authenticated app routes (`/_user/*`, project/workspace routes) | yes (route+boundary)     | via server functions    | no            | yes | yes                                | lifecycle/planning stage                     | revisions                                 | redirect to login / restricted screen  |
| Account profile read/update                                     | yes                      | self                    | no            | yes | Zod profile/avatar                 | account revision                             | expected revision                         | `{ok:false, reason:'session'}`         |
| Onboarding commit                                               | yes                      | self                    | no            | yes | Zod preferences                    | onboarding status                            | atomic preference write                   | `{ok:false, reason}`                   |
| Project creation                                                | yes                      | owner = session account | no            | yes | Zod project input                  | plan project limit                           | account-scoped advisory lock              | typed failure / limit message          |
| Project read and mutation (rename/archive/restore/delete)       | yes                      | `owner_id` predicate    | no            | yes | strict schemas                     | lifecycle, deleted state                     | integer `revision` + atomic SQL predicate | `not-found` / typed reason             |
| Discovery persistence (draft/complete)                          | yes                      | project row             | no            | yes | content + revision validation      | planning stage, workspace lock               | row lock + expected revisions             | typed reason                           |
| Tech Stack persistence/completion                               | yes                      | project row             | no            | yes | catalog/custom/compatibility       | stage, handoff identity                      | row lock + write revision                 | typed reason                           |
| Feature Canvas / Wireframe persistence                          | yes                      | project row             | no            | yes | bounded artifact mutation          | `features` stage + complete source chain     | expected project revision                 | typed reason                           |
| Spec persistence (save/checkpoint/proposal/restore)             | yes                      | project row             | no            | yes | Tiptap document validation + size  | committed Spec, write revision               | write revision + expected revision        | typed reason                           |
| Acceptance Criteria persistence                                 | yes                      | project row             | no            | yes | criteria document validation       | committed Spec, AC revision                  | write revision                            | typed reason                           |
| Design persistence (content/layout/version/proposal/restore)    | yes                      | project row             | no            | yes | HTML safety validator + bounds     | committed Spec+AC, base version identity     | content vs layout revisions independently | typed reason                           |
| Build persistence (plan/progress/layout/version/proposal)       | yes                      | project row             | no            | yes | plan/reference/graph validation    | AC+Design-or-legacy prerequisites            | plan/progress/layout revisions            | typed reason                           |
| Version history read                                            | yes                      | project owner           | no            | yes | ids + bounds                       | artifact exists                              | n/a                                       | `not-found`                            |
| Version restoration                                             | yes                      | project owner           | no            | yes | version identity                   | current artifact revision                    | expected revision + provenance            | typed reason                           |
| Artifact proposal application                                   | yes                      | project owner           | no            | yes | proposal base revision             | proposal `ready` and base matches            | base revision check                       | typed reason (`outdated`)              |
| AI operation registration (interactive/durable)                 | yes                      | project owner           | no            | yes | strict executable input            | source revisions, active-operation limit     | fingerprint/idempotency + row lock        | safe operation error                   |
| AI operation status / cancellation                              | yes                      | operation owner         | no            | yes | operation id                       | operation state                              | atomic state transition                   | not-found (no cross-account existence) |
| AI result acceptance                                            | yes                      | operation owner         | no            | yes | stored operation result            | successful owner operation, source freshness | acceptance identity / idempotent          | typed reason                           |
| Billing reads                                                   | yes                      | account-scoped          | no            | yes | pagination/filters                 | n/a                                          | n/a                                       | empty/not-found, no cross-account rows |
| Checkout creation                                               | yes                      | account-scoped          | no            | yes | plan/interval, approved price      | pricing configured, idempotency              | atomic order creation                     | unavailable when unconfigured          |
| Payment reconciliation                                          | yes (user) / ADM (admin) | order owner / admin     | admin variant | yes | order id                           | terminal-aware transition                    | provider reconciliation guard             | not-found / rate-limited               |
| Administrative reads                                            | yes                      | n/a (platform)          | yes           | yes | bounded filters/cursor             | n/a                                          | n/a                                       | `unauthenticated` / `forbidden`        |
| Administrative mutations                                        | yes                      | target validation       | yes           | yes | reason/target/idempotency          | action-specific, last-admin/self guards      | advisory locks + row locks                | stable denial code                     |
| Contact submission                                              | no                       | n/a                     | no            | n/a | strict bounded Zod + header safety | delivery configured                          | fixed-window limiter + duplicate cache    | honest `unavailable`/`rate-limited`    |
| Health endpoints (`/api/health`, `/api/ready`)                  | no                       | n/a                     | no            | n/a | minimal response only              | readiness: config + DB                       | n/a                                       | 503 with minimal body                  |
| Midtrans notification (`POST /api/midtrans/notification`)       | provider signature       | order identity          | no            | n/a | bounded body, documented fields    | signature + official status lookup           | deduplicated events, atomic activation    | 4xx/5xx with no internal detail        |

Enforcement lives in `requireAuthenticatedAccount`
(`src/server/auth/request-account.ts`) and `requireAdminActor`
(`src/server/admin/authorization.ts`), plus owner-scoped SQL predicates and row locks in
each store. Route guards are UX only.

## 3. Cross-account isolation

Existing integration suites derive identity from authenticated sessions and use disposable
account pairs; they assert that a second account cannot read or mutate the first account's
projects, artifacts, versions, operations, usage or payment orders, and that foreign ids are
reported as not found rather than as an existence oracle. P14 did not weaken these checks.
Focused suites include P04–P05 project/planning integration, P08–P10 workspace integration,
P11 execution authority, P12 billing/payment notifications and P13 administrative
authorization. No browser-supplied owner id is an authorization input anywhere in the matrix
above.

## 4. Administrator security

- `requireAdminActor` re-reads the session, canonical account, `is_admin` and effective
  restriction on every request. Revocation takes effect on the next request.
- Ordinary accounts receive `forbidden`; restricted administrators receive `restricted`.
- Operator provisioning is a CLI only (`pnpm admin`), attributed and audited; no public
  self-promotion path or environment allowlist is consulted at runtime.
- Self-restriction and last-usable-administrator protections are enforced with advisory
  locks and row locks (P13 concurrency tests).
- Administrative actions are action-specific; unsupported commercial mutations stay
  unavailable with their policy reason.
- Administrative audit evidence is durable and append-only.
- Stale client caches are keyed by account and are not an authority; server denial applies
  even if a browser shows a cached page.

## 5. Account restrictions

Persisted and enforced at: existing and new sessions' protected operations, project
creation/mutation, workspace mutation, interactive and durable AI registration/execution/
acceptance, checkout creation and administrative access. Expiry uses authoritative server
time; restoration preserves history and never deletes user data. Midtrans notifications
remain functional for existing orders, and provider usage evidence is preserved for
restricted accounts. In-flight operations follow the documented P13 behavior
([administration.md](administration.md#7-restriction-enforcement)).

## 6. Input validation and bounds

Every server function validates unknown input with the domain Zod schema before use and
rejects unexpected fields at sensitive boundaries (`strictObject`). Existing bounds include:
request body caps for contact and payment notifications, message/instruction lengths,
artifact sizes, array lengths, enum values, UUID/project ids, cursor pagination limits,
monetary amounts as explicit integer IDR, operation types and idempotency keys. Client-side
validation is duplicated, never trusted.

Errors are bounded unions (`{ok:false, reason}`) and do not echo sensitive input.

## 7. CSRF, origin and HTTP methods

- Better Auth owns authentication endpoint protections, including its explicit
  `trustedOrigins` list (`BETTER_AUTH_URL` and `APP_URL`; no wildcard).
- TanStack Start server functions are POST/GET RPCs under the application origin; the app does
  not enable permissive CORS.
- All state-changing operations are POST (or provider POST); no administrative or billing
  mutation uses GET.
- The Midtrans notification endpoint intentionally does not require a browser session; its
  authority is the provider signature plus the status API.
- Forwarded protocol/host headers are used only for HSTS and URL presentation at the trusted
  proxy boundary, never to widen trusted origins.

## 8. Security headers

Implemented in `src/server/security/headers.ts` for every response:

| Header                      | Value                                                 |
| --------------------------- | ----------------------------------------------------- |
| `Content-Security-Policy`   | see below                                             |
| `X-Content-Type-Options`    | `nosniff`                                             |
| `X-Frame-Options`           | `DENY`                                                |
| `Referrer-Policy`           | `strict-origin-when-cross-origin`                     |
| `Permissions-Policy`        | `camera=(), microphone=(), geolocation=(), usb=()`    |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` only over HTTPS |

CSP:

```text
default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none';
form-action 'self' https://accounts.google.com https://github.com;
script-src 'self' 'unsafe-inline' https://app.sandbox.midtrans.com https://app.midtrans.com;
style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:;
font-src 'self' data:; connect-src 'self' https:;
frame-src 'self' https://app.sandbox.midtrans.com https://app.midtrans.com;
worker-src 'self' blob:; manifest-src 'self'
```

Justified exceptions:

- `'unsafe-inline'` for scripts/styles: TanStack Start hydration markup and the sandboxed
  Design editing bridge use inline code. `'unsafe-eval'` is **not** allowed.
- Midtrans Snap is the only third-party script/frame origin.
- `connect-src https:` covers Sentry ingest and provider APIs without pinning unstable
  hostnames.
- `img-src https:` supports project/generated content images.

Verified locally against the production server response headers. Browser-level CSP
compatibility was **not** manually verified (no browser QA in P14) and must be checked in the
manual pass.

## 9. Generated HTML and Design preview

- Generated, edited, proposed and restored Design HTML passes the parser-based allowlist/CSS/
  URL/bounds validator (`src/features/design/domain/html-safety.ts`).
- Display uses `sandbox=""`; editing uses `allow-scripts` only, never `allow-same-origin`.
- `postMessage` input is validated for source window, session, project, artifact, version and
  screen. A message is never trusted because its `type` looks familiar.
- Canonical documents contain no scripts, external navigation or form submission.
- Existing P09 tests cover structural safety; no browser penetration testing was performed.

## 10. Rich text and export

Tiptap documents are validated against the installed extension set and bounded. Markdown/JSON
export serializes canonical content only; filenames are derived from safe project/artifact
names and never used as raw filesystem paths. Exports contain no server secrets, provider
configuration or private execution metadata.

## 11. External providers

| Integration     | Boundary                                                                              |
| --------------- | ------------------------------------------------------------------------------------- |
| Google / GitHub | OAuth redirect + callback through Better Auth; server-owned client secrets            |
| 9Router         | Server-only base URL and key; manual redirects, timeout, cancellation, bounded output |
| Midtrans        | Server key server-only; client key intentionally public; amount server-resolved       |
| Sentry          | DSN configuration only; no project content, tokens or payment payloads                |
| Contact webhook | Server-owned HTTPS URL; optional bearer token; redirects rejected; timeout bounded    |

Browser-provided URLs never become server fetch destinations. TLS verification is never
disabled.

## 12. Rate limits and abuse protection

| Boundary                 | Mechanism                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Contact submission       | Process-local fixed window: 5 per 10 minutes per client bucket; 10-minute duplicate idempotency cache; 32 KiB body bound |
| AI operations            | Existing active-operation limits, attempt budgets, timeouts and output bounds                                            |
| Payment notifications    | Signature + status API; no browser-oriented rate limit that would block legitimate retries                               |
| Administrative reconcile | Existing provider-status reconciliation guard (repeated calls within the guard are no-ops)                               |
| Checkout                 | Existing idempotent order creation and entitlement rules                                                                 |

The contact limiter is per process: with multiple web instances each has its own window. This
is documented operational protection, not a distributed guarantee. It is not CAPTCHA and does
not replace provider-side spam filtering; no third-party tracking service is introduced.
Client buckets use only the last forwarded hop at the trusted proxy and are hashed in logs.

## 13. Secrets and configuration

Server-only: `DATABASE_URL`, `BETTER_AUTH_SECRET`, OAuth client secrets, `NINE_ROUTER_API_KEY`,
`MIDTRANS_SERVER_KEY`, `CONTACT_DELIVERY_TOKEN`, `SENTRY_DSN`.

Intentionally public: `APP_URL`/`VITE_APP_URL`, `MIDTRANS_CLIENT_KEY`, optional public Sentry
DSN.

`.env*` is gitignored except `.env.example`; `.dockerignore` excludes env files from images.
Logs redact credentials, cookies, authorization headers, Snap tokens and raw provider
payloads. The production bundle is checked by the server-only import protection and the
existing client-bundle scan (no PostgreSQL/Drizzle/AI/queue internals or secret values).

No credential exposure was confirmed in P14. If one is discovered later, report the location
(never the value) and rotate the credential.

## 14. Confirmed P14 security-related defects

- Production SSR crashed on every page (`jsxDEV is not a function`) because the build
  compiled JSX with the development runtime. Fixed in `scripts/build.mjs` by forcing
  `NODE_ENV=production` for the Vite build. Re-verified against the production server.
- Stale prototype copy in administrator/billing surfaces was corrected; no authority changed.

## 15. Remaining limitations

- Browser-level CSP/header compatibility and visual security checks are pending manual
  verification.
- Contact delivery requires operator configuration; no real email was sent in verification.
- External Midtrans webhook delivery and interactive sandbox settlement remain unverified.
- Process-local rate limiting does not provide distributed guarantees.
- OAuth provider-side console configuration is pending.
- No dependency audit result is claimed unless the advisory source was reachable (see
  [release-readiness.md](release-readiness.md)).
