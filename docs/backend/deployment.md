# Production Deployment

Status: prepared and statically verified; **no production deployment exists**. Bracketed
placeholders must be supplied by the operator. Related documents:
[security.md](security.md), [backup-restore.md](backup-restore.md),
[operations.md](operations.md), [release-readiness.md](release-readiness.md).

## 1. Supported architecture

Self-hosted single Linux host (approved architecture, not a new hosting choice):

```text
Internet -> Caddy (80/443, automatic TLS)
          -> web (TanStack Start / Nitro, port 3000, no public port)
          -> worker (separate supervised pg-boss process)
          -> PostgreSQL (internal network only)
          -> 9Router / Midtrans / Sentry (outbound HTTPS)
```

Repository assets:

| Asset                          | Purpose                                             |
| ------------------------------ | --------------------------------------------------- |
| `infrastructure/Dockerfile`    | Web + worker + migration image from one lockfile    |
| `infrastructure/compose.yml`   | Caddy, web, migrate, worker, PostgreSQL topology    |
| `infrastructure/Caddyfile`     | TLS termination, SSE-safe proxy, request size limit |
| `scripts/migrate.mjs`          | Controlled production migration entry               |
| `scripts/backup-db.mjs`        | `pg_dump` backup with credential-safe output        |
| `scripts/restore-db.mjs`       | Guarded restore into an explicit target             |
| `scripts/p14-backup-drill.mjs` | Disposable restore verification                     |

Local development does not require Docker: `pnpm dev`, `pnpm worker`,
`pnpm db:migrate`.

## 2. Configuration model

Precedence everywhere: explicit process environment > `.env.local` > `.env`.
VITE_ values are compile-time; everything else is runtime.

| Class                      | Variables                                                                                                       | Behavior when missing                                           |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Required core (production) | `APP_URL`, `BETTER_AUTH_URL`, `DATABASE_URL`, `BETTER_AUTH_SECRET`                                              | `/api/ready` returns 503; startup diagnostics name the variable |
| Optional integrations      | `GOOGLE_*`, `GITHUB_*`, `NINE_ROUTER_*`, `SENTRY_DSN`, `CONTACT_DELIVERY_*`                                     | Capability disabled honestly; never silently faked              |
| Commercial launch          | `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_IS_PRODUCTION`, `MIDTRANS_CURRENCY`, `MIDTRANS_PRICE_*` | Free deployment still starts; paid checkout stays unavailable   |
| Development-only           | `.env.local` `NODE_ENV`, prototype fixtures                                                                     | Never accepted as production authority                          |
| Deployment                 | `APP_DOMAIN`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `VITE_APP_URL`, `VITE_SENTRY_DSN`            | Compose substitution fails for required values                  |

Validation lives in `src/server/env.ts` (format) and
`src/server/config/production.ts` (classification). Diagnostics list variable
names only; values and secrets are never echoed.

`MIDTRANS_IS_PRODUCTION` accepts exactly `true` or `false`. An unset value behaves
as sandbox; ambiguous values are rejected.

## 3. Build

```bash
pnpm install --frozen-lockfile
pnpm build        # node scripts/build.mjs -> vite build
```

`scripts/build.mjs` forces `NODE_ENV=production` for the Vite process. A local
`.env.local` may define `NODE_ENV=development`; Vite would otherwise compile JSX
with the development runtime (`jsxDEV`), and React's production runtime does not
export it, so the built SSR server crashed on every page. The build wrapper makes
the output deterministic regardless of local env files. `vite dev` keeps the
development runtime.

Output: `.output/server/index.mjs` (Nitro node-server) and `.output/public/`.

Build success does **not** prove runtime startup; both are verified separately
below.

## 4. Runtime verification performed

Verified locally against the production build with the local environment:

| Check                                            | Result                                                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Server startup (`node .output/server/index.mjs`) | PASS; listens on the configured port                                                                              |
| `/api/health` (liveness)                         | 200 `{"status":"ok"}`                                                                                             |
| `/api/ready` (readiness)                         | 200 `{"status":"ready"}` (configuration valid, database reachable)                                                |
| Public landing `/`                               | 200, contains application content                                                                                 |
| Static asset under `/assets/*`                   | 200                                                                                                               |
| Unauthenticated `/admin`                         | 200 shell with "Checking your access"; redirects to login client-side; **no administrative data in the SSR body** |
| Security headers                                 | Present on every response (see [security.md](security.md))                                                        |
| Process shutdown                                 | Process exits; port released                                                                                      |

Graceful-drain semantics on POSIX signals are covered by worker/server tests;
Windows console signal delivery is platform-dependent and is not claimed as Linux
container evidence.

## 5. Container image

`infrastructure/Dockerfile` builds one image used by three roles:

- web: `node .output/server/index.mjs`
- worker: `pnpm worker`
- migrate: `node scripts/migrate.mjs`

Reproducibility notes:

- Dependencies install from `pnpm-lock.yaml` with `--frozen-lockfile`.
- The runtime keeps the full installed dependency tree because the worker
  executes TypeScript through `tsx` and the migration step needs `drizzle-orm`/`pg`.
  This is a documented size trade-off, not an accident.
- `node:24-slim` is a floating minor tag. Pin a digest on the production host if
  byte-for-byte reproducibility is required.
- Runs as the unprivileged `node` user, exposes only port 3000, and uses an
  image-level liveness healthcheck.
- `.env.local` is excluded by `.dockerignore` and never copied.

Container runtime verification is **not performed** in this environment (Docker
daemon unavailable). The compose file passes static validation
(`docker compose config`).

## 6. Database migration during deployment

Production uses one controlled migration step; web and worker never migrate on
startup.

Sequence:

1. Announce the maintenance window if the migration is not purely additive.
2. Take a verified backup ([backup-restore.md](backup-restore.md)).
3. Build and pull the new image.
4. Run `docker compose ... run --rm migrate` (or the compose `migrate` service).
   It applies the committed chain through `scripts/migrate.mjs` and is a no-op
   when already applied.
5. Verify exit status and migration journal count.
6. Start web and worker only after the migration succeeded.
7. Verify `/api/ready` and administrative health.

Compatibility rules:

- Migrations are additive by policy. The previous application version must keep
  working against the new schema during a rolling restart.
- A migration that renames, drops or tightens a constraint requires coordinated
  shutdown and is called out in the phase handoff.
- Application rollback does **not** downgrade the schema automatically.

## 7. Deployment runbook

1. **Host prerequisites:** Linux host, 2+ vCPU, 4 GB+ RAM recommended, Docker
   Engine with Compose, outbound HTTPS, inbound 80/443.
2. **Runtime versions:** Node.js 24 (`>=24.15.0 <25`), pnpm 11.17.0 (image
   provides both).
3. **Release artifact:** checkout the approved tag/commit on `fullstack` (or an
   approved release branch) on the host.
4. **Environment:** create the operator env file with every value from
   `.env.example`; set `DATABASE_URL` to
   `postgres://<user>:<pass>@postgres:5432/<db>` for the compose network.
5. **Secrets:** inject via the operator env file or host secret store; never
   commit. Restrict file permissions.
6. **Database:** set `POSTGRES_PASSWORD`, start PostgreSQL, confirm health.
7. **Backup:** run the backup procedure before any migration.
8. **Migration:** run the controlled `migrate` service; verify exit code.
9. **Web build:** `docker compose ... build web` (or build once; all roles share
   the image).
10. **Web startup:** `docker compose ... up -d web`; verify `/api/health`.
11. **Worker startup:** `up -d worker`; verify a `ready` worker heartbeat in the
    admin health page or `worker_health` table.
12. **Reverse proxy:** set `APP_DOMAIN`; start Caddy; verify it resolves the web
    service.
13. **TLS:** confirm Caddy issued a certificate for the public domain. For
    `localhost` Caddy uses its internal CA (browser trust warning expected).
14. **Health verification:** `curl -fsS https://<domain>/api/health` and
    `/api/ready`.
15. **OAuth callbacks:** configure provider-side redirect URIs (section 9).
16. **Administrator provisioning:** set server-only `ADMIN_EMAILS` to the exact
    verified owner address(es) (see [administration.md](administration.md) §2.1)
    and either let the owner's next request promote the account or run
    `pnpm admin bootstrap` from an operator shell with the production
    `DATABASE_URL`. Explicit grants remain available:
    `pnpm admin grant --email <operator> --reason "<reason>"`.
17. **Midtrans notification:** set the dashboard URL to
    `https://<domain>/api/midtrans/notification` (section 10).
18. **Monitoring:** configure Sentry DSN and an external uptime check against
    `/api/health` ([operations.md](operations.md)).
19. **Final release verification:** execute the manual checklist
    ([manual-verification.md](manual-verification.md)) and the release gates
    ([release-readiness.md](release-readiness.md)).
20. **Rollback:** see section 11.

## 8. Networking

Public: Caddy on 80/443 only.

Internal (never published): PostgreSQL 5432, web 3000 (reached only through
Caddy), worker (no ports), pg-boss tables, administrative CLI, backups.

Outbound required: 9Router base URL, Midtrans API/Snap, Sentry ingest, OAuth
providers, contact delivery webhook.

Do not publish PostgreSQL. Do not route worker traffic through Caddy.

## 9. OAuth production configuration

For each provider (Google, GitHub) in its console:

- Application URL / homepage: `https://<domain>`
- Redirect URI: `https://<domain>/api/auth/callback/google`
- Redirect URI: `https://<domain>/api/auth/callback/github`
- HTTPS is required for production cookies and provider policies.

Application side: `BETTER_AUTH_URL=https://<domain>`, `APP_URL=https://<domain>`,
matching provider client id/secret. `trustedOrigins` is the explicit set of those
two origins; no wildcard is added. Localhost callbacks do not work for production.

Provider-side verification is **pending** (no OAuth console access here).

## 10. Midtrans notification configuration

- Route: `POST /api/midtrans/notification` (`src/routes/api/midtrans/notification.ts`).
- Required public URL: `https://<domain>/api/midtrans/notification`.
- Dashboard: Payment Notification URL field, using the production or sandbox
  dashboard that matches `MIDTRANS_IS_PRODUCTION`.
- The endpoint is session-independent; authority is the provider signature plus
  the status API. It is intentionally exempt from browser-session CSRF rules but
  is bounded, signature-verified and idempotent.
- Expected responses: 2xx on handled/duplicate notifications, 4xx for invalid
  payload/signature, 5xx only for transient infrastructure failure so Midtrans
  retries.
- Retries: Midtrans retries non-2xx deliveries. Keep the endpoint idempotent.
- Troubleshooting: check the payment event rows and Pino logs by order id; never
  paste the server key or raw notification payload into tickets.

Actual external webhook delivery is **not verified**; it is listed in the manual
checklist.

## 11. Rollback

Application rollback is separate from database restoration.

1. Identify the deployed version (image tag/commit).
2. Identify the previous compatible version.
3. Stop or drain the worker (`docker compose stop worker`; allow the 45s stop
   grace period). Queued and terminal records are preserved.
4. Keep queued operations as dispatch intents; recovery resumes them.
5. Restore the previous web image/artifact.
6. Check schema compatibility (newer additive migrations are usually compatible
   with the older app).
7. Restart web and worker.
8. Verify `/api/ready` and worker heartbeat.
9. Reconcile AI operations and pending payments through their canonical paths.

Do **not** automatically restore an old database backup as part of application
rollback: it discards newer legitimate data. Database restoration is a separate,
explicitly approved disaster-recovery action documented in
[backup-restore.md](backup-restore.md).

## 12. Remaining operator actions

- Approve and provision the production host/domain.
- Supply OAuth production applications and secrets.
- Approve commercial pricing and allowances before paid checkout.
- Configure the contact delivery webhook.
- Configure Sentry and external uptime monitoring.
- Execute the manual verification checklist.
- Approve the deployment itself.
