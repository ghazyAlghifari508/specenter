# Operations and Monitoring

Status: operational mechanisms exist and are documented; external monitoring services are
**not deployed or configured**. Related: [deployment.md](deployment.md),
[backup-restore.md](backup-restore.md), [execution-recovery.md](execution-recovery.md).

## 1. Process topology

| Process  | Responsibility                                                   | Restart policy |
| -------- | ---------------------------------------------------------------- | -------------- |
| web      | TanStack Start/Nitro HTTP server                                 | unless-stopped |
| worker   | pg-boss durable AI execution + recovery coordinator + heartbeats | unless-stopped |
| migrate  | One controlled migration run                                     | none           |
| postgres | Canonical database                                               | unless-stopped |
| caddy    | TLS and reverse proxy                                            | unless-stopped |

The web process never starts a worker. The worker is a separate supervised process.

## 2. Health endpoints

| Path                              | Meaning                                                       | Expected                                                   |
| --------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| `/api/health`, `/api/health/live` | Liveness: the process answers                                 | 200 `{"status":"ok"}`                                      |
| `/api/ready`, `/api/health/ready` | Readiness: runtime configuration valid and database reachable | 200 `{"status":"ready"}` or 503 `{"status":"unavailable"}` |

Readiness evaluates the same production configuration validator used at startup and issues a
bounded `SELECT 1` (2 s timeout). It never calls providers or creates payments. Bodies are
minimal; details stay in logs and authenticated administrative read models.

## 3. Worker health evidence

P13 persists one `worker_health` row per worker instance: `starting`, `ready`, `draining`,
`stopped`, with a 30-second heartbeat refresh. Freshness bound for "live" is 90 seconds.
An idle worker with a fresh heartbeat is ready; an old heartbeat is unknown liveness, never
an active worker. Multiple instances are independent rows. Rows are retained history.

Administrative health page: `/admin/system-health`.

Limitations: heartbeat proves the worker loop is alive, not that a specific provider call
will succeed. Provider and payment availability are reported as configuration presence
(`unknown`), never as operational.

## 4. Logging (Pino)

- Structured JSON logs; level from `LOG_LEVEL` (default `debug` in development, `info` in
  production).
- Safe error serialization and request/operation correlation through ids.
- Redacted: credentials, cookies, authorization headers, Snap tokens, raw provider payloads,
  full request bodies, private project content, raw model prompts and generated artifacts.
- Worker lifecycle and recovery outcomes are logged; polling/heartbeat paths avoid
  log floods.

Operational collection: stdout/stderr are captured by the container runtime
(`docker compose logs`). Rotation is the operator's responsibility (Docker log driver
limits or an external collector). No external log aggregation service is configured.

Recommended Docker logging configuration: `json-file` with `max-size: 20m`,
`max-file: 5` per service.

## 5. Sentry

- Browser initialization only when `VITE_SENTRY_DSN` is set at build time.
- Server initialization only when `SENTRY_DSN` is set; disabled otherwise.
- Environment labeling from the deployment; no project content, tokens or payment payloads
  are sent.
- Delivery is **not verified** in this environment (no configured receiving project). Do not
  claim events arrived until an operator confirms one bounded test event.

## 6. Monitoring runbook

Observed metrics come from health endpoints, `worker_health`, execution operations, billing
tables and logs. Thresholds below are **recommended**, not approved commitments.

| Signal                         | How to observe                                   | Recommended alert                      |
| ------------------------------ | ------------------------------------------------ | -------------------------------------- |
| Web availability               | External check on `https://<domain>/api/health`  | 2 consecutive failures                 |
| Database connectivity          | `/api/ready`                                     | 503 for 2 minutes                      |
| Worker readiness               | `worker_health` freshness + state                | no fresh `ready` row for 5 minutes     |
| Worker heartbeat freshness     | `last_heartbeat_at`                              | older than 90 s during expected uptime |
| Queue backlog                  | pg-boss queue depth / oldest job age             | oldest job > 10 minutes                |
| Interrupted AI operations      | `execution_operations.status = 'interrupted'`    | more than expected baseline            |
| Repeated provider failures     | attempts with provider error classification      | 5 failures in 15 minutes               |
| Unknown usage observations     | usage records with `unknown` quality             | review daily, not auto-zeroed          |
| Pending payment reconciliation | paid-verification orders without activation      | any older than 15 minutes              |
| Payment activation review      | orders `requires-review`                         | any new row                            |
| Administrative audit anomalies | `admin_audit_events` unexpected outcomes         | daily review                           |
| Database storage growth        | disk usage / table sizes                         | > 75% disk                             |
| Backup success                 | backup command exit status + newest artifact age | missing daily artifact                 |
| Application error rate         | Sentry or structured error logs                  | 5xx rate > 1% for 10 minutes           |

Uptime Kuma (recommended in earlier architecture) can monitor:
`https://<domain>/api/health` (HTTP keyword `"ok"`), `https://<domain>/api/ready`
(HTTP 200), TCP `postgres:5432` from inside the network only, and a push monitor for the
daily backup script. It is not deployed or configured here.

## 7. Common incident procedures

- **Worker stale/offline:** check `docker compose ps worker`, logs, database connectivity.
  Restarting is safe: queued operations are dispatch intents and running operations are
  fenced by their lease generation.
- **Interrupted AI operation:** read the operation detail; retry from the UI starts a new
  operation or accepts an existing result. Never replay an ambiguous provider request.
- **Payment pending:** use the canonical status refresh / administrative verification; never
  mark paid manually. Confirm the notification URL and Midtrans dashboard if external
  delivery is suspected.
- **Readiness 503:** inspect server logs for the configuration diagnostic variable name
  (values are never logged) or database connectivity. Liveness 200 with readiness 503 means
  "process up, not ready".
- **High disk usage:** review database growth, logs and backups; do not prune artifact
  versions without an approved retention decision.

## 8. Maintenance windows

Required for non-additive migrations, PostgreSQL major upgrades, or restoring a backup.
Additive migrations can run while web/worker keep the previous version, then restart.

## 9. Remaining external configuration

- Deploy Sentry or another error monitor and confirm one bounded test event.
- Deploy Uptime Kuma or an equivalent uptime check.
- Configure log rotation/aggregation.
- Configure backup scheduling and its alert.
- Approve on-call ownership and thresholds.
