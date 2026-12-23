# Backup and Restoration

Status: procedures implemented and a real restoration drill executed against disposable
databases. No production backup destination exists yet.

## 1. What is backed up

PostgreSQL is the canonical store for accounts, projects, all planning/workspace artifacts,
AI operations and attempts, provider usage, subscriptions, payment orders/events, commercial
usage, account restrictions, administrative audit and worker health. Browser-local data
(deferred assistant metadata, theme) is not canonical and is not part of this backup.

pg-boss queue tables live in the same database and are included in a full logical backup;
they are transient dispatch state, while `execution_operations` is the durable intent.

## 2. Backup procedure

```bash
# Uses DATABASE_URL (explicit env > .env.local > .env) and pg_dump from PATH or PG_BIN.
pnpm db:backup -- --out <backup-directory> --label <label>
```

Behavior:

- Refuses to overwrite an existing artifact.
- Custom-format dump (`pg_dump --format=custom --no-owner --no-acl`).
- Credentials go to the child through `PGPASSWORD`, never argv or stdout.
- Prints only the artifact path and byte size.
- Non-zero exit on failure or an empty artifact.
- Never uploads anywhere by itself.

Artifacts default to `backups/`, which is gitignored. Never commit a dump.

## 3. Restore procedure

```bash
pnpm db:restore -- --file <backup.dump> --target <postgres-url> --yes
```

Safety:

- The target is explicit; nothing is inferred.
- Restoring over the configured `DATABASE_URL` database is refused.
- `--yes` is required for non-interactive operation.
- `pg_restore --no-owner --no-acl --exit-on-error`; failures are reported honestly.
- Credentials are never printed.

A restore into a non-empty database can overwrite objects. Use a fresh/disposable target
unless the operator has deliberately approved a disaster recovery.

## 4. Executed verification drill (P14)

Command: `pnpm db:drill` (`scripts/p14-backup-drill.mjs`).

Sequence actually executed:

1. Created two disposable databases: `specenter_p14_drill_source` and
   `specenter_p14_drill_restore` (guarded: refuses if either already exists).
2. Applied the complete migration chain to the source via the production entry
   `scripts/migrate.mjs`; re-ran it and confirmed a no-op.
3. Seeded representative canonical records: Better Auth user, application account,
   onboarding preferences, owned project.
4. Produced a real `pg_dump` backup artifact.
5. Restored it into the separate restore database.
6. Compared source and restored snapshots.

Observed evidence:

| Measure             | Source | Restored |
| ------------------- | ------ | -------- |
| Public base tables  | 27     | 27       |
| Foreign keys        | 40     | 40       |
| Indexes             | 87     | 87       |
| Recorded migrations | 14     | 14       |

- Representative data and ownership relationships preserved: **true**
  (project owner id, account owner email, onboarding preferences).
- Migration state preserved: **true**.
- Application read path: `scripts/verify-db.mjs` against the restored database passed
  (`Results: 10 passed, 0 failed`), including the real Vitest database-boundary integration.
- Cleanup: both drill databases and the drill backup artifact were removed; only
  test-owned resources were touched.

Limitations: this was a small local drill. It does not prove production recovery time,
network transfer time, backup retention, or restoration of years of data.
pg-boss internal tables are restored as data but in-flight queue behavior after restore is
not claimed.

## 5. Recovery objectives

No RPO/RTO commitments are approved. Recommendations (clearly labeled, not commitments):

| Scenario                        | Recommended objective                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| Database backup recovery        | Daily backups + 7–30 day retention; RPO ≤ 24 h, RTO measured on the real host         |
| Application deployment rollback | Keep the previous image; RTO minutes                                                  |
| Worker restart                  | Automatic restart; operations resume through recovery                                 |
| Orphaned AI execution           | Recovery coordinator finalizes within its bounded intervals                           |
| Payment reconciliation          | Re-run provider status reconciliation; never fabricate paid                           |
| Lost browser session            | Re-authenticate; canonical state reloads from PostgreSQL                              |
| Lost HTTP response              | Retry the same idempotent request or refresh                                          |
| Lost server process             | Compose restart policy; readiness gate before traffic                                 |
| Lost deployment host            | Provision a new host, restore backup, reconfigure DNS/TLS; requires explicit approval |

Production RPO/RTO must be measured after the deployment environment is selected.

## 6. Production operator requirements

- Storage destination: operator-owned disk or approved object storage. No destination is
  configured or assumed in the repository (an R2-style integration is not configured).
- Encryption at rest for backup artifacts and encrypted transport when copied off-host.
- Access control: backup files contain full application data; restrict to operators.
- Retention: not invented by the implementation. Recommended minimum 7–30 days, with a
  longer archive before schema changes.
- Verification: run a restore drill after each schema migration and at a fixed interval.
- Monitoring: alert on backup command failure and on missing recent artifacts
  ([operations.md](operations.md)).

## 7. When restoration is necessary

Restoration is a disaster-recovery action, not part of ordinary rollback. It can discard
legitimate newer data created after the backup. Required before executing:

1. Confirm the failure is not recoverable by application rollback or provider reconciliation.
2. Preserve the damaged database (do not delete it).
3. Identify the newest backup that satisfies the business cut-off.
4. Get explicit operator approval for the data-loss window.
5. Restore into a new database first, verify, then switch the application connection.
6. Re-run readiness, worker recovery and payment reconciliation.

## 8. Remaining operator configuration

- Choose and provision the backup destination.
- Approve retention and RPO/RTO.
- Schedule backups and monitor them.
- Execute and record a production-scale restore drill.
