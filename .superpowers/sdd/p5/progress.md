# SDD ledger — plan: docs/prompts/p5.md (P13 Admin & Operational Backend)

Repository: specenter, branch `fullstack`, starting HEAD `f65f6d5` (P12 final).
User-owned working-tree changes: docs/prompts/p1.md–p5.md (preserved, never committed by P13).
Migration journal at start: 13 entries, last `0012_sudden_chat`.
Admin route inventory at start: /admin (shell+access boundary), /admin/{index,users,users.$userId,subscriptions,subscriptions.$subscriptionId,transactions,transactions.$transactionId,ai-operations,ai-operations.$operationId,plans,system-health,audit-logs}.
AdminService inventory at start: 26 methods (see src/services/admin.ts).
Production consumers of mock administration: every admin page/hook defaults to `mockAdminService`.

## Tasks

1. [ ] Baseline recon (docs, admin inventory, schema, migration journal) + ledger
2. [x] P13 persistence: account restrictions, admin audit events, admin action idempotency, worker health evidence; migration 0013; apply + rerun
   - Done: drizzle/0013_strong_killraven.sql applied, rerun no-op; schema in src/db/schema/admin.ts.
3. [x] Admin authorization boundary + provisioning CLI + final-admin protection
   - Done: requireAdminActor, loadAdministrativeAccess, pnpm admin CLI, final-admin guard; tests/unit/p13-admin-authorization.test.ts 13/13.
   - Commit 23861c6.
4. [ ] Account restriction lifecycle + enforcement across application boundaries
5. [ ] Admin transport: strict server functions + canonical AdminService client
6. [x] Canonical read models: overview dashboard, users, subscriptions
7. [x] Canonical read models: transactions/payment, AI operations, health, catalog, audit
8. [x] Supported mutations: restrictions, payment verification, activation retry, operation reconciliation/review
   - Commits 1304d0e (restrictions+enforcement), cc425f3 (transport, read models, client, UI adaptation, worker health).
9. [x] Unavailable/deferred mutations represented honestly (subscription admin, usage correction, catalog edits, packages)
10. [x] Wire existing admin UI to canonical service; query lifecycle isolation
11. [x] Mock retirement M17/M18 + migration matrix
12. [ ] Focused automated verification (authorization, restrictions, reads, billing, AI/recovery, audit/health, UI)
    - Done: p13-admin-authorization 13, p13-account-restrictions 12, p13-admin-read-models 10, p13-admin-client 5, p13-admin-redrive 2 (real PostgreSQL + real pg-boss).
13. [x] Bounded live infrastructure verification
    - Covered by the real-PostgreSQL/real-pg-boss suites above; no new paid AI or Midtrans transaction was required.
14. [x] Full quality gates (typecheck, lint, format, full tests, build, db:check, db:verify, migration rerun, server-only bundle)
    - PASS: typecheck, lint (pre-existing warnings only), build, db:check, verify-db 10/10, migration apply + no-op rerun, P13-owned formatting.
    - Final full suite: PASS - 1426 passed, 0 failed, 7 skipped (1433 tests; 161 files passed, 5 skipped).
    - Client bundle scan: 290 client files, 0 matches for MIDTRANS_SERVER_KEY / requireAdminActor / admin table names.
15. [x] Documentation: P13.md, administration.md, updates, manual-verification backlog, P14 handoff
    - Done: P13.md, administration.md, decisions D91-D98, migration-matrix, manual-verification, progress, roadmap, architecture, database, authentication, billing, execution-recovery, workflows, data-model, worker/README.
16. [x] Atomic commits + final report
    - Commits: 23861c6, 1304d0e, cc425f3, 3bb6742, 9d2e0c8.

## Pre-flight

Pre-flight: p5.md is a phase spec, not a task plan; it is the binding authority. AGENTS.md and docs/backend/* provide repository rules. Where p5.md assumes prototype-era shapes (AdminService mock schemas), the spec text is binding and the actual code is adapted at the transport boundary.

## Rulings

- Slice 1 production code was written before its tests existed (TDD order violated under the no-subagent inline constraint). Covered immediately by a real-PostgreSQL suite that asserts each contract; future slices write the failing test first.
- Restriction final-administrator guard is defense-in-depth: with self-restriction blocked and the caller being a usable admin, the "last usable admin" case is normally unreachable from the restriction UI. Kept for concurrency/future callers; provisioning is the real enforcement point.
- The successful administrative redrive path is verified against a private real pg-boss queue (tests/unit/p13-admin-redrive.test.ts), never the shared default queue, so a live worker cannot consume test jobs.
- `workspace-boot.test.tsx` failed after P13 because its partial mock of `@/services/auth-functions` lacked the new `fetchAccountRestrictionFn`; the production behavior was correct and the mock was completed (not weakened).
