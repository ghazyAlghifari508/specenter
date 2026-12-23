# Release Readiness

This is the P14 release gate record. It deliberately keeps four independent statuses instead
of one boolean. Evidence is automated unless explicitly marked manual.

## 1. Readiness statuses

| Dimension                          | Status                                      | Meaning                                                                                                                                  |
| ---------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Implementation readiness**       | **COMPLETE** for the approved P00–P14 scope | All approved implementation responsibilities are addressed; deferred product capabilities stay deferred.                                 |
| **Technical deployment readiness** | **PREPARED — NOT VERIFIED ON A HOST**       | Build, runtime, configuration, migrations and backup are verified locally; no host, domain, TLS or container runtime has been exercised. |
| **Manual verification readiness**  | **CHECKLIST READY — NOT EXECUTED**          | The cumulative checklist exists; no P10–P14 browser scenario has been executed by this agent.                                            |
| **Commercial launch readiness**    | **NOT READY**                               | Prices, allowance, usage unit, renewal/refund policy and production payment authorization are unapproved.                                |

A successful build does not prove deployment; a local migration does not prove production
database readiness; a sandbox Snap creation does not prove settlement.

## 2. Technical implementation gates

| Gate                            | Status               | Evidence                                                                                                       | Remaining action                                    | Responsible        | Blocks     |
| ------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------ | ---------- |
| Approved roadmap implementation | PASS                 | P00–P13 committed; P14 implementation in this phase                                                            | None                                                | Engineering        | —          |
| Canonical runtime authority     | PASS                 | [migration-matrix.md](migration-matrix.md) P14 audit; deferred mocks explicit                                  | None                                                | Engineering        | —          |
| Security boundaries             | PASS (automated)     | [security.md](security.md); authorization matrix; focused tests                                                | Browser-level verification                          | Engineering + user | Deployment |
| Database integrity              | PASS                 | Drizzle schema + constraints; `pnpm db:check`; `scripts/verify-db.mjs` (`10 passed, 0 failed`)                 | None                                                | Engineering        | —          |
| Migration verification          | PASS                 | Existing DB migrated and rerun; fresh disposable DB applied the full chain twice (second no-op); 14 migrations | None                                                | Engineering        | —          |
| Build verification              | PASS                 | `pnpm build` (Nitro `.output/`)                                                                                | Re-run on the release commit                        | Engineering        | Deployment |
| Worker verification             | PASS (process/tests) | Worker integration, failure, dispatch and shutdown suites; heartbeat mechanism                                 | Container/host supervision run                      | Operations         | Deployment |
| Automated regression            | PASS                 | Final full suite: 1,451 passed, 0 failed, 7 skipped; 163 files passed, 5 skipped                               | Re-run if the tree changes                          | Engineering        | Deployment |
| Backup and restoration          | PASS (local drill)   | `pnpm db:drill`: 27 tables, 40 FKs, 87 indexes, 14 migrations preserved; data and read path verified           | Production-scale drill with an approved destination | Operations         | Deployment |
| Deployment documentation        | PASS                 | [deployment.md](deployment.md), [operations.md](operations.md), [backup-restore.md](backup-restore.md)         | None                                                | Engineering        | —          |

## 3. Manual verification gates

| Gate                                          | Status  | Evidence                                         | Remaining action                     | Responsible            | Blocks            |
| --------------------------------------------- | ------- | ------------------------------------------------ | ------------------------------------ | ---------------------- | ----------------- |
| P10–P14 cumulative manual verification        | PENDING | [manual-verification.md](manual-verification.md) | Execute every pending scenario       | User (browser session) | Deployment        |
| Final critical workflow regression            | PENDING | P14-RELEASE-01                                   | Execute after earlier scenarios      | User                   | Commercial launch |
| Visual compatibility (light/dark, responsive) | PENDING | P10–P14 sections                                 | Execute                              | User                   | Deployment        |
| Actual sandbox settlement                     | PENDING | P12 scenarios 5–7, 10                            | Execute with sandbox credentials     | User                   | Commercial launch |
| External Midtrans webhook delivery            | PENDING | P12 scenario 9                                   | Public URL + dashboard configuration | User/Operations        | Commercial launch |
| Browser CSP/header compatibility              | PENDING | P14-SEC-01                                       | Execute                              | User                   | Deployment        |

## 4. Deployment gates

| Gate                                 | Status      | Evidence                                          | Remaining action                    | Responsible | Blocks     |
| ------------------------------------ | ----------- | ------------------------------------------------- | ----------------------------------- | ----------- | ---------- |
| Approved hosting environment         | NOT STARTED | No host purchased/provisioned                     | Select and approve host             | User        | Deployment |
| Production environment configuration | PREPARED    | `.env.example`, [deployment.md](deployment.md)    | Fill real values securely           | Operations  | Deployment |
| Domain                               | NOT STARTED | Placeholder `APP_DOMAIN`                          | Acquire/point domain                | User        | Deployment |
| TLS                                  | NOT STARTED | Caddy prepared only                               | Deploy and confirm issuance         | Operations  | Deployment |
| OAuth callbacks                      | NOT STARTED | Documented exact paths                            | Configure provider consoles         | User        | Deployment |
| Database backup destination          | NOT STARTED | Scripts prepared                                  | Choose storage + retention          | Operations  | Deployment |
| Worker supervision                   | PREPARED    | Compose worker service, stop grace period         | Run on host                         | Operations  | Deployment |
| Public health monitoring             | PREPARED    | Health endpoints + [operations.md](operations.md) | Deploy uptime monitor               | Operations  | Deployment |
| Production observability             | PREPARED    | Pino + Sentry integration                         | Configure DSN and confirm one event | Operations  | Deployment |

## 5. Commercial launch gates

| Gate                                    | Status  | Evidence                                          | Remaining action                        | Responsible     | Blocks            |
| --------------------------------------- | ------- | ------------------------------------------------- | --------------------------------------- | --------------- | ----------------- |
| Approved prices (IDR)                   | BLOCKED | `MIDTRANS_PRICE_*` unset                          | Commercial decision                     | User            | Commercial launch |
| Approved allowance                      | BLOCKED | Commercial usage policy disabled                  | Decide UD02/UD03 allowance              | User            | Commercial launch |
| Approved usage unit                     | BLOCKED | UD02 unresolved                                   | Decide                                  | User            | Commercial launch |
| Approved subscription transition policy | BLOCKED | UD01/UD09 unresolved, no proration/upgrade policy | Decide                                  | User            | Commercial launch |
| Approved renewal policy                 | BLOCKED | UD09 unresolved; manual renewal only              | Decide                                  | User            | Commercial launch |
| Applicable refund policy                | BLOCKED | Refund policy not approved                        | Decide                                  | User            | Commercial launch |
| Production Midtrans authorization       | BLOCKED | Sandbox configuration only                        | Explicit user authorization             | User            | Commercial launch |
| External notification delivery          | BLOCKED | Not verified externally                           | Configure dashboard + verify            | User/Operations | Commercial launch |
| Commercial configuration verification   | BLOCKED | Depends on the above                              | Re-run config validation after approval | Operations      | Commercial launch |

## 6. Commercial configuration checklist (operator-facing)

- [ ] Approve subscription vs credit model (UD01).
- [ ] Approve usage accounting unit (UD02).
- [ ] Approve plan entitlements and project limits (UD03).
- [ ] Approve exact IDR checkout prices per plan/interval.
- [ ] Approve checkout currency policy.
- [ ] Approve commercial allowance, top-up availability and carryover.
- [ ] Approve refund, proration and upgrade/downgrade timing.
- [ ] Approve renewal policy (UD09) and interrupted/unknown usage treatment.
- [ ] Decide project deletion retention (UD04) and artifact version retention (UD05).
- [ ] Decide prototype data migration (UD06) and administrator provisioning policy (UD08).
- [ ] Authorize production Midtrans mode and complete the provider setup.
- [ ] Fill `MIDTRANS_*` production values and re-run production configuration validation.

Until these are approved, paid checkout stays unavailable. The Free plan, project limit
resolution and the rest of the application continue to work.

## 7. Unresolved decisions (UD01–UD09)

| ID   | Topic                         | Status (P14)                                                        |
| ---- | ----------------------------- | ------------------------------------------------------------------- |
| UD01 | Subscription vs credit top-up | UNRESOLVED                                                          |
| UD02 | Usage accounting unit         | UNRESOLVED                                                          |
| UD03 | Plan entitlements             | UNRESOLVED                                                          |
| UD04 | Project deletion/retention    | UNRESOLVED (provisional soft delete; no purge)                      |
| UD05 | Artifact version retention    | UNRESOLVED (no pruning implemented)                                 |
| UD06 | Prototype data migration      | UNRESOLVED (no automatic migration; browser data preserved)         |
| UD07 | AI model selection            | RESOLVED: 9Router model `specenter` by default, server-configurable |
| UD08 | Administrator provisioning    | POLICY UNRESOLVED; secure operator CLI implemented                  |
| UD09 | Subscription renewal          | UNRESOLVED (manual renewal only)                                    |

Also unresolved: D29 physical account deletion (no approved lifecycle/retention policy).

## 8. Skipped tests (justified opt-in)

| File                                      | Gate                                                 | Release relevance       | Justification                                                           |
| ----------------------------------------- | ---------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------- |
| `tests/unit/ai-live-provider.test.ts`     | `RUN_AI_LIVE_TESTS=1` + credentials                  | Provider liveness       | Expensive real provider calls; deterministic doubles cover the contract |
| `tests/unit/p08-live-generation.test.ts`  | `RUN_P08_LIVE_TEST=1`                                | Live Spec/AC generation | Requires real provider + database                                       |
| `tests/unit/p09-live-generation.test.ts`  | `RUN_P09_LIVE_TEST=1`                                | Live Design generation  | Requires real provider + database                                       |
| `tests/unit/p10-live-generation.test.ts`  | `RUN_P10_LIVE_TEST=1`                                | Live Build generation   | Requires real provider + database                                       |
| `tests/unit/p12-midtrans-sandbox.test.ts` | `RUN_MIDTRANS_SANDBOX_TESTS=1` + sandbox credentials | Real Snap creation      | Never runs against production; requires credentials                     |

Seven tests in five files are skipped in the default suite; all are intentional opt-in live
tests, not untriaged failures. `p07-planning-integration` runs with deterministic provider
behavior by default and exercises live behavior only with `RUN_P07_LIVE_TEST=1`.

## 9. Final operator handoff sequence

1. **Final manual verification:** execute [manual-verification.md](manual-verification.md)
   (P10 → P14) in a real browser with disposable accounts and sandbox payments.
2. **Confirmed bug remediation:** fix any FAILED scenario in a follow-up change; re-run the
   affected automated gates.
3. **Commercial decisions:** resolve UD01/UD02/UD03/UD04/UD05/UD06/UD08/UD09 and approve
   prices, allowance, refunds, renewal and proration.
4. **External configuration:** provision the host/domain, OAuth applications, Midtrans
   dashboard, contact delivery webhook, Sentry and uptime monitoring, backup destination.
5. **Deployment approval:** the user explicitly authorizes deployment.
6. **Production deployment:** follow [deployment.md](deployment.md) §7.
7. **Post-deployment verification:** `/api/ready`, worker heartbeat, one bounded AI request,
   one sandbox payment notification, a backup, and the production-specific manual scenarios.

No additional implementation phase is invented. Remaining work is user-directed verification,
commercial decisions, external configuration and deployment approval.
