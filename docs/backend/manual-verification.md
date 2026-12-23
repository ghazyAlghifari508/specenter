# Cumulative Manual Verification Backlog

The user explicitly deferred manual browser verification until after P14
implementation. This document accumulates every pending manual scenario so
P12, P13 and P14 can extend the same list and the final acceptance pass can
execute it once.

Rules for this backlog:

- Every unexecuted scenario is marked **PENDING**.
- Automated tests do not prove layout, visual quality or real browser
  interaction; they are not a substitute for these checks.
- Do not repeat already completed P00–P09 manual checks unless a relevant
  regression scenario requires them during final end-to-end verification.
- This is not a blocker for P11 → P12 handoff.

Suggested execution order (dependency-first): environment and startup → authentication and account → planning workflow → workspace persistence → AI reliability → billing → administration → public functionality → production-specific checks. The phase sections below keep their original intent; the P14 section adds only new scenarios.

Status vocabulary: `PENDING`, `PASSED` (only when actually executed), `FAILED` (only when actually executed), `BLOCKED BY COMMERCIAL CONFIGURATION`, `BLOCKED BY EXTERNAL DEPLOYMENT CONFIGURATION`, `PREVIOUSLY VERIFIED` (user-reported earlier), `NOT APPLICABLE`.

## Carried forward from P10 (PENDING)

1. Start `pnpm dev` and a fresh `pnpm worker`. Restart any worker that predates
   P10.
2. Use a disposable UI-bearing project with committed Spec, AC and Design (or
   complete planning first), or a non-UI project with Spec and AC.
3. Trigger **Generate Build** from the Build workspace (or the AC/Design
   workspace action).
4. Verify truthful queued/running behavior; no fake percentages.
5. Verify the generated phases and tasks are specific to the project.
6. Inspect task objectives, implementation scope and verification requirements
   in the inspector.
7. Inspect feature, requirement, AC and Design screen traceability.
8. Verify Map hierarchy and dependency relationships.
9. Refresh during a separate generation and verify durable recovery.
10. Switch between Phases, Map and Board.
11. Exercise version history and restoration.
12. Apply an existing Build proposal where the assistant offers one.
13. Export the current implementation plan and inspect its contents.
14. Modify an upstream artifact meaningfully and verify honest Build review
    behavior while existing tasks, progress and layout remain intact.
15. Open the same project in another browser using the same account.
16. Cancel and retry a separate disposable generation.
17. Verify a non-UI project can generate Build without unnecessary Design.

## P11 (PENDING)

Use disposable projects and a disposable worker. Do not run these against a
project you care about; recovery may finalize interrupted operations.

1. Start `pnpm dev` and a fresh `pnpm worker`; confirm the worker logs
   readiness and does not report ready before the queue subscription exists.
2. Run a normal generation end to end (Spec, AC, Design or Build) and confirm
   queued/running/completed states are truthful with no fake percentages.
3. Refresh the browser during a separate generation; confirm the operation is
   recovered from the server record and not marked interrupted while it is
   genuinely still running.
4. Simulate a temporary status-retrieval failure (e.g. briefly stop or
   disconnect the database from the web process, if practical). Confirm the
   UI retries with backoff and does not start a second provider generation.
5. Kill the worker process during a disposable generation, then restart it.
   Confirm the operation is either safely redispatched (no provider attempt had
   started) or finalized as **interrupted** with an honest message, never left
   running forever.
6. Confirm an interrupted operation is never silently replayed and that usage
   is not shown as zero when it is unknown.
7. Use the existing Retry action after an interruption and confirm it starts a
   new generation (or retries acceptance when a result already exists) instead
   of polling a dead operation forever.
8. Cancel a queued operation and a running operation; confirm both reach a
   coherent cancelled state and that a cancelled operation is never revived.
9. Let a generation succeed while the browser is closed, reopen the project,
   and confirm the successful result is recovered and can be accepted.
10. Force an acceptance failure (e.g. interrupt the network during acceptance),
    then retry acceptance. Confirm the artifact is accepted exactly once and
    that no extra provider attempt or usage record is created.
11. After acceptance retry, confirm existing manual edits, Build progress,
    Design layout and version history are not reset.
12. Confirm no misleading generation status remains after recovery (no stale
    spinner, no "running" label on a terminal operation, no duplicate loading
    indicator).
13. Verify a non-UI project still skips Design and that recovery respects its
    existing artifact prerequisites.
14. Stop the worker with Ctrl+C and confirm it drains, stops fetching, closes
    resources once, and leaves any in-flight operation recoverable rather than
    falsely succeeded.

## P12 (PENDING)

All scenarios are pending. Do not execute them now. Billing sandbox checks
require the already configured Midtrans sandbox credentials; none of these
checks has been performed in a browser.

1. Public pricing consistency: open `/pricing` and confirm Free/Starter/Pro/Max
   names, project limits (1/3/Unlimited/Unlimited) and feature availability
   match the authenticated billing modal, including the "Coming soon" labels
   for AI Agent implementation and extra credit purchases.
2. Default Free entitlement: sign in as an account with no billing history and
   confirm Plan & billing shows Free with no paid entitlements.
3. Project limit behavior: on a Free account, create one project, then confirm
   a second creation is blocked with an actionable project-limit message;
   archive the project and confirm it still counts; restore it.
4. Billing dashboard retrieval: open Plan & billing and confirm plan, period,
   usage (or the honest "not configured" state), and history come from the
   server with no prototype localStorage dependence.
5. Midtrans Snap opening: with configured IDR checkout amounts, choose a paid
   plan, confirm the order summary amount is server-resolved, and open Snap.
6. Sandbox checkout completion: complete a sandbox payment in the Snap UI and
   confirm the app does not show a paid plan until the server verifies it.
7. Pending payment behavior: start a payment, leave it pending, and confirm
   the payment page reports pending and offers a bounded status refresh.
8. Checkout cancellation: close Snap without paying and confirm no
   subscription change and no fake success message.
9. Actual external notification delivery: confirm Midtrans can reach
   `/api/midtrans/notification` from outside the machine (requires a public
   URL/tunnel; localhost may not be reachable). This is not verified
   automatically.
10. Verified subscription activation: after a sandbox settlement, confirm the
    account shows the paid plan with a coherent period and that a duplicate
    notification does not extend it twice.
11. Payment history: confirm the payment appears once with its amount,
    currency, status and date; refunds/reversals are recorded without
    inventing a subscription revocation.
12. Usage allowance behavior under an approved policy: BLOCKED until an
    approved commercial usage policy exists (UD01/UD02/UD03).
13. Usage reservation and settlement: BLOCKED until an approved commercial
    usage policy exists.
14. Subscription expiration: let a sandbox-paid period end (or use a seeded
    expired period) and confirm the effective plan returns to Free while the
    expired plan remains visible, and project creation respects the Free limit.
15. Relevant account-isolation scenarios: open billing in a second browser as
    another account and confirm no billing data from the first account is
    shown; a foreign payment order id is reported as not found.
16. Refresh and cross-browser billing persistence: refresh and reopen in
    another browser with the same account; confirm the same canonical billing
    state is shown.

Blocked by unresolved commercial configuration: scenarios 12 and 13 (and the
real-money parts of 5–6 until IDR prices are approved). Production launch
readiness is separate from P12 implementation completion.

## P13 (PENDING)

All scenarios are pending. Use disposable test-owned accounts; do not restrict
your own primary account. Nothing here has been executed in a browser.

1. Administrator provisioning: create a disposable account, run
   `pnpm admin grant --email <test-account> --reason "<test reason>"`, and
   confirm `pnpm admin list` shows it as usable while a repeat grant reports
   `already-administrator`.
2. Administrator login and dashboard: sign in as that administrator, open
   `/admin`, and confirm the overview metrics match the database (accounts,
   active paid subscribers, verified paid revenue, new users) with no invented
   growth or engagement numbers.
3. Ordinary account rejection: sign in as the disposable non-administrator and
   open `/admin`; confirm access is denied and no administrative data renders.
4. Canonical user list and detail: search the test account, open it, and confirm
   identity, effective plan, restriction status and real account history (no
   fabricated sign-in events).
5. Account suspension: suspend the ordinary account for one day with a reason;
   confirm the status and end time appear and that a second equivalent request
   is idempotent.
6. Account ban and restoration: ban with the `BAN` confirmation, verify the
   banned screen, then restore with a reason and confirm access returns while
   the original action remains in history.
7. Restriction in an existing session: with the ordinary account already signed
   in, suspend it from the admin session; confirm the next protected action and
   a page refresh are blocked without signing out and back in.
8. Subscription monitoring: open subscriptions and a detail; confirm effective
   status (expired periods show Free), unconfigured usage, and no fake rows.
9. Subscription administration actions: confirm grant/extend/plan-change/revoke
   and usage correction are unavailable with their policy explanation, and that
   no success is simulated.
10. Payment monitoring: open transactions and a detail; confirm amount,
    currency, canonical status, activation state and refund/reversal visibility.
11. Payment reconciliation: use "Verify payment status" on a test-owned order
    and confirm it queries the provider through the canonical path without
    letting you submit a status; repeat within 15 s and confirm no extra provider
    request.
12. AI operation monitoring: open AI operations and a detail; confirm attempts,
    usage quality, recovery/cancellation evidence, and that terminal operations
    cannot be redriven.
13. Safe operational actions: for a queued, unattempted test operation, run the
    dispatch reconciliation and confirm no attempt counter is reset and no
    provider call is duplicated; review usage and confirm audit evidence.
14. Worker health: with `pnpm worker` running, confirm the health page reports a
    fresh ready worker; stop it and confirm the evidence becomes stale/unknown
    rather than claiming a live worker. Provider and payment services should
    read Unknown/Not configured, and CLI synchronization Not implemented.
15. Audit history: confirm the P13 actions appear with the correct actor,
    target, outcome, and that filtering by action/administrator/date and paging
    work without loading the whole history.
16. Administrator privilege revocation: while the administrator session is
    open, run `pnpm admin revoke` (with another usable admin present); confirm
    the next authoritative request is denied.
17. Account switching: switch between administrator and ordinary sessions and
    confirm no cached administrative data leaks to the ordinary account.
18. Refresh persistence: refresh and reopen in another browser with the same
    administrator account; confirm restrictions, audit history and dashboard
    state are canonical.
19. Light and dark theme compatibility: check the admin pages in both themes.

Blocked by unresolved commercial policy: the real-money parts of scenarios 8–11
and any subscription grant/change/revoke or usage-correction scenario. Manual
verification remains deferred until after P14.

## P14 (PENDING)

All scenarios are pending; none was executed in a browser during P14 implementation. Automated checks already covered startup, health endpoints, headers over HTTP and the backup/restore drill; these scenarios verify them in a real browser/production configuration.

### P14-ENV-01 — Production web startup

- Feature: Production web runtime (Nitro output)
- Preconditions: `.output/` built from the final tree; production-like environment.
- Action: start the web process and open `/`.
- Expected: the landing page renders without a hydration error or 500.
- Evidence: server log shows startup; page content visible.
- Status: PENDING
- Configuration dependency: `APP_URL`, `BETTER_AUTH_URL`, `DATABASE_URL`, `BETTER_AUTH_SECRET`.

### P14-ENV-02 — Worker startup, readiness and shutdown

- Feature: Supervised worker
- Preconditions: web running; disposable queued work if desired.
- Action: start `pnpm worker` (or the compose worker), watch logs, then send Ctrl+C.
- Expected: queue subscription, initial recovery cycle, `ready` heartbeat; on stop it drains, stops fetching, closes resources once and exits within the shutdown timeout.
- Evidence: worker logs; `/admin/system-health` shows a fresh ready worker while running and stale/unknown after stopping.
- Status: PENDING
- Configuration dependency: `DATABASE_URL`; optional `AI_*` reliability values.

### P14-ENV-03 — Readiness and configuration diagnostics

- Feature: Health endpoints
- Preconditions: web running.
- Action: open `/api/health` and `/api/ready`; then temporarily unset a required production value in a disposable environment.
- Expected: liveness always `{"status":"ok"}` while the process is up; readiness 200 `ready` when valid and 503 `unavailable` when invalid; no secret or stack trace appears.
- Evidence: HTTP status and body.
- Status: PENDING
- Configuration dependency: required core values.

### P14-AUTH-01 — Google OAuth production callback

- Feature: Authentication
- Preconditions: production domain with HTTPS; provider console redirect URI
  `https://<domain>/api/auth/callback/google`.
- Action: sign in with Google.
- Expected: redirect succeeds, session cookie is HttpOnly/Secure, user lands in the app.
- Evidence: provider console, browser cookie panel (name only), app session.
- Status: BLOCKED BY EXTERNAL DEPLOYMENT CONFIGURATION
- Configuration dependency: `GOOGLE_CLIENT_ID/SECRET`, `APP_URL`, `BETTER_AUTH_URL`.

### P14-AUTH-02 — GitHub OAuth production callback

- Same as P14-AUTH-01 with `/api/auth/callback/github` and GitHub credentials.
- Status: BLOCKED BY EXTERNAL DEPLOYMENT CONFIGURATION

### P14-AUTH-03 — Session persistence, switching and logout

- Feature: Account lifecycle
- Preconditions: at least two test accounts.
- Action: sign in, refresh, reopen in another tab, switch account, sign out.
- Expected: canonical account data only; no admin data leaks between accounts; logout clears the session.
- Evidence: UI state and network responses.
- Status: PENDING

### P14-CONTACT-01 — Contact without configured delivery

- Feature: Public contact form
- Preconditions: `CONTACT_DELIVERY_WEBHOOK_URL` unset.
- Action: fill valid fields and send.
- Expected: an honest failure message ("Message delivery isn't available right now..."), no "Message sent" state, values preserved.
- Evidence: UI message; server log shows no PII.
- Status: PENDING
- Configuration dependency: contact delivery.

### P14-CONTACT-02 — Contact with configured delivery

- Feature: Public contact form
- Preconditions: an operator test webhook is configured; `pnpm dev` restarted.
- Action: send a valid message.
- Expected: "Message sent" appears only after the adapter accepted it; the webhook receives one bounded JSON payload with the documented fields.
- Evidence: webhook receipt; UI success.
- Status: PENDING
- Configuration dependency: `CONTACT_DELIVERY_WEBHOOK_URL`, optional token.

### P14-CONTACT-03 — Contact abuse protection

- Feature: Public contact form
- Preconditions: delivery configured.
- Action: submit the same message twice, then more than five messages within ten minutes.
- Expected: the duplicate is idempotent (no second delivery); further submissions show the rate-limit message.
- Evidence: webhook receipt count; UI messages.
- Status: PENDING

### P14-SEC-01 — Security headers and CSP in a browser

- Feature: Security headers
- Preconditions: production-like server.
- Action: open the app, DevTools Network/Console, visit public, workspace, Design preview, editing mode and a Snap checkout.
- Expected: CSP, nosniff, frame denial, referrer and permissions policies present; no CSP violations for legitimate features; design preview still sandboxed.
- Evidence: response headers and console.
- Status: PENDING

### P14-SEC-02 — Cross-account spot check in the browser

- Feature: Ownership boundaries
- Preconditions: two test accounts, one project owned by A.
- Action: as B, try the project URL, an artifact version id, an operation id and a payment order id from A.
- Expected: not found/denied with no existence disclosure; no data renders.
- Evidence: UI and network results.
- Status: PENDING

### P14-BACKUP-01 — Operator backup

- Feature: Backup procedure
- Preconditions: production-like `DATABASE_URL`; `PG_BIN` if needed.
- Action: run `pnpm db:backup -- --out <dir>`.
- Expected: a non-empty timestamped dump appears; no credential is printed.
- Evidence: file path and size.
- Status: PENDING

### P14-BACKUP-02 — Operator restore into a separate database

- Feature: Restoration
- Preconditions: the P14-BACKUP-01 artifact; a separate disposable database.
- Action: run `pnpm db:restore -- --file <dump> --target <disposable-url> --yes`.
- Expected: restore succeeds; schema/data verify; the configured database is never targeted (the script refuses).
- Evidence: restore output and verification queries.
- Status: PENDING
- Note: never restore over your existing database.

### P14-OPS-01 — Worker health evidence

- Feature: Administrative health
- Preconditions: administrator account; worker running.
- Action: open `/admin/system-health`; stop the worker; wait past the freshness bound.
- Expected: fresh `ready` while running; stale/unknown after stopping (never "offline because idle").
- Evidence: page state.
- Status: PENDING

### P14-OPS-02 — Bounded Sentry test event

- Feature: Monitoring
- Preconditions: a configured, operator-owned Sentry project.
- Action: trigger one explicitly identified test error and confirm receipt.
- Expected: exactly one event with no private project content, tokens or payment payloads.
- Evidence: Sentry event id.
- Status: BLOCKED BY EXTERNAL DEPLOYMENT CONFIGURATION

### P14-DEPLOY-01 — HTTPS, domain and reverse proxy

- Feature: Caddy/TLS
- Preconditions: approved domain pointing at the host.
- Action: open `https://<domain>`; check HTTP redirects to HTTPS; check `/api/health` and `/api/ready`.
- Expected: valid certificate, redirect, healthy endpoints, HSTS present over HTTPS.
- Evidence: certificate details and headers.
- Status: BLOCKED BY EXTERNAL DEPLOYMENT CONFIGURATION
- Configuration dependency: `APP_DOMAIN`.

### P14-DEPLOY-02 — Reverse proxy behavior

- Feature: Caddy
- Preconditions: deployed stack.
- Action: run a long AI streaming operation behind the proxy; send an oversized request body.
- Expected: streaming is not buffered; oversized bodies are rejected; worker and PostgreSQL are not reachable publicly.
- Evidence: proxy/access logs and response behavior.
- Status: BLOCKED BY EXTERNAL DEPLOYMENT CONFIGURATION

### P14-BILL-01 — Commercial checkout honesty

- Feature: Billing
- Preconditions: unapproved prices (current state).
- Action: open pricing/checkout for each paid plan.
- Expected: checkout is unavailable with an honest explanation; no charge is created; Free entitlement still works.
- Evidence: UI and payment order table (no new order).
- Status: BLOCKED BY COMMERCIAL CONFIGURATION
- Configuration dependency: `MIDTRANS_PRICE_*`, UD01/UD02/UD03/UD09.

### P14-RELEASE-01 — Final critical workflow regression

- Feature: Whole product
- Preconditions: all earlier pending scenarios reviewed; disposable project.
- Action: create a project, complete Discovery, Tech Stack, Feature Canvas, Wireframe, Spec, AC, Design and Build; refresh; open in a second browser; export.
- Expected: no artifact loss or phantom state; honest deferred assistant behavior; export matches canonical content.
- Evidence: notes per step.
- Status: PENDING

### P14-RELEASE-02 — Deferred capability honesty

- Feature: Workspace assistant / CLI
- Preconditions: any project with a workspace.
- Action: open the assistant panel and the CLI/implementation surface.
- Expected: the panel identifies local preview behavior, does not claim provider AI, and CLI progress cannot mutate canonical Build progress.
- Evidence: screenshots/text.
- Status: PENDING

## Extension template for P12–P14

Append new scenarios under a new phase heading. Keep the phase, scenario,
status (`PENDING`/`PASSED`/`FAILED` with evidence) and any environment notes.
