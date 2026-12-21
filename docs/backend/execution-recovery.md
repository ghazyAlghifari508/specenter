# Specenter — Execution Recovery and Reliability (P11)

P11 hardens the durable AI execution architecture established in P06–P10. It
does not replace the AI gateway, the pg-boss queue, the worker, the operation
state machine or the canonical artifact acceptance stores. The authoritative
implementation lives in:

- `src/server/ai/operations-store.ts` (claim, lease, fencing, attempt/usage)
- `src/server/ai/recovery-store.ts` (orphan detection, recovery transitions,
  operational read model)
- `src/server/ai/recovery.ts` (recovery policy, coordinator)
- `src/server/ai/reliability-config.ts` (validated defaults)
- `src/server/ai/queue.ts` (idempotent dispatch port)
- `src/server/ai/worker-handler.ts`, `worker-runtime.ts`, `worker-entry.ts`

## Failure model

The matrix below is grounded in the current code. "Existing protection" names
the mechanism that already handles the window; "remaining risk" is what P11
cannot remove.

| #   | Failure window                                             | Existing protection                                                                                              | Remaining risk / P11 behavior                                                                            |
| --- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1   | Registration succeeds, dispatch fails                      | Operation row is the durable dispatch intent; bounded `dispatch_attempts`; recovery re-sends                     | The immediate response may be `unavailable` while recovery later dispatches. No provider call yet.       |
| 2   | Dispatch succeeds, job-id persistence fails                | pg-boss job id equals the operation id, so reconciliation finds the job without `worker_job_id`                  | Correlation column may lag; logged safely. No provider call yet.                                         |
| 3   | Same operation dispatched multiple times                   | Deterministic job id + pg-boss `ON CONFLICT DO NOTHING`; atomic `queued -> running` claim gate                   | Exactly one authoritative execution; duplicate deliveries are skipped.                                   |
| 4   | Worker receives job, crashes before claim                  | Job expires (`retryLimit: 0`); operation still queued; dispatch reconciliation replaces the terminal job         | Up to queue expiry (480 s) delay. No provider call.                                                      |
| 5   | Worker claims, crashes before provider                     | Lease expires; `attempt_count = 0`; recovery requeues within the recovery budget                                 | No provider call occurred. Bounded redispatch.                                                           |
| 6   | Worker crashes after provider may have started             | Lease expires; `attempt_count > 0` proves a provider attempt began; recovery finalizes `interrupted`             | External provider execution is ambiguous and may have incurred usage. Never automatically replayed.      |
| 7   | Provider completes, worker crashes before recording result | Same as #6; no persisted result exists                                                                           | The external result is lost. Usage is unknown unless the attempt recorded it.                            |
| 8   | Usage persistence succeeds, operation finalization fails   | Usage is unique per attempt; operation stays nonterminal; recovery finalizes it                                  | No double counting. Terminal attempt evidence preserved.                                                 |
| 9   | Operation success committed, queue acknowledgment fails    | Terminal operation is not redispatchable; a delivered job is skipped                                             | Harmless duplicate delivery.                                                                             |
| 10  | Queue expiration while operation nonterminal               | Expired job becomes failed (retry disabled); recovery handles the operation by lease/attempt evidence            | No automatic replay of ambiguous provider execution.                                                     |
| 11  | Worker loses database connectivity                         | Heartbeat failures do not prove ownership loss; the lease expiry remains authoritative                           | Provider may continue while the worker cannot commit. Recovered as ambiguous if attempts exist.          |
| 12  | Worker loses ownership while provider active               | Fencing generation rejects attempt/finalization writes; heartbeat failure aborts the request                     | Provider cancellation is best-effort. Late usage for its own attempt can still be recorded idempotently. |
| 13  | Cancellation races successful completion                   | `cancellation_requested` blocks `finalizeOperationSuccess`; cancellation wins the terminal transition            | Provider work may have completed; reported honestly as cancelled.                                        |
| 14  | Cancellation races recovery                                | Row-locked conditional transitions; a cancellation-requested orphan is finalized as cancelled                    | One winner; terminal states never resurrect.                                                             |
| 15  | Source artifacts change while queued/running               | Pre-claim and post-execution source revalidation in every operation handler                                      | A change after the last check is handled by acceptance revision checks.                                  |
| 16  | Project archived or deleted during execution               | Access policy and canonical context revalidation before claim/execution                                          | Operation fails honestly; no artifact is written.                                                        |
| 17  | Browser disconnects during generation                      | Durable execution is server-owned; polling is only a consumer                                                    | Operation continues; no browser dependency.                                                              |
| 18  | Successful result never accepted by browser                | Stored operation result is authoritative; generation-manager recovery adopts it on return                        | Remains until the existing retention policy changes (never auto-accepted).                               |
| 19  | Acceptance commits, response lost                          | Acceptance is idempotent per operation identity and returns the current canonical artifact                       | Manual edits, progress and layout are preserved on retry.                                                |
| 20  | Worker shutdown during active provider attempt             | pg-boss `job.signal` aborts the provider request; handler leaves the operation nonterminal with attempt evidence | Recovery decides: requeue only if no attempt started, otherwise interrupted.                             |
| 21  | Interactive operation interrupted by web restart           | Interactive claims carry a deadline-based lease; recovery finalizes expired interactive executions               | Usage stays unknown, never zero. No automatic replay of the original user interaction.                   |
| 22  | Multiple recovery processes recover the same operation     | `SELECT ... FOR UPDATE` plus conditional transitions; fencing generation advances                                | Exactly one coordinator wins; others observe no row.                                                     |

## Operation state machine

Persisted operation status (unchanged public values):

```text
queued -> running             (atomic claim; owner + lease + generation+1)
queued -> cancelled           (explicit cancellation)
running -> succeeded          (fenced to owner + generation)
running -> failed             (fenced, or pre-claim queued failure)
running -> cancellation_requested (explicit cancellation)
cancellation_requested -> cancelled (fenced worker, or recovery after lease expiry)
running -> queued             (recovery only: worker, attempt_count = 0, generation > 0, budget left)
running -> failed             (recovery: interrupted)
cancellation_requested -> failed/cancelled (recovery)
terminal -> unchanged         (never resurrected)
```

Separate concepts that must not be conflated:

- **Queue job state** (`created`, `retry`, `active`, `completed`, `cancelled`,
  `failed`) is pg-boss delivery state, not AI operation outcome.
- **Worker process health** is process liveness, not operation ownership.
- **Provider request status** is external and not fully knowable.
- **Canonical acceptance status** is whether the stored result became an
  artifact; a successful operation is not an accepted artifact.
- A stale heartbeat does not prove the provider stopped processing.

## Durable dispatch

- The operation row is the dispatch intent. No outbox table was added.
- The pg-boss job id is the operation id (`send(..., { id: operationId })`).
  pg-boss's own insert conflict makes dispatch idempotent: a duplicate send
  returns `null` and creates no second job.
- `dispatch_attempts`/`last_dispatch_at` bound and observe dispatch. The
  increment and budget check are one conditional statement, so concurrent
  reconcilers cannot exceed the budget.
- Reconciliation resolves the job through `getJobById` using `worker_job_id`
  (legacy) or the deterministic id, deletes a terminal job that still blocks
  insertion, and re-sends. Only supported pg-boss APIs are used; pg-boss tables
  are never mutated directly.
- A queued operation whose job is `created`/`retry`/`active` is left alone.
- Terminal operations and cancelled operations are never redispatched.
- Deliveries for terminal/missing operations are skipped by the worker.

Retention: completed jobs are kept for 7 days (`retentionSeconds`) and deleted
after 1 day (`deleteAfterSeconds`). Authoritative operation, attempt and usage
history lives in application tables and does not depend on a retained job.

## Execution ownership, lease and fencing

`execution_operations` gained:

- `execution_owner` (unique owner identity per execution)
- `execution_generation` (fencing token, advanced on every claim/recovery)
- `lease_expires_at`, `last_heartbeat_at`
- `dispatch_attempts`, `last_dispatch_at`
- `recovery_attempts`, `last_recovery_at`, `interruption_reason`

The claim (`claimQueuedOperation`) atomically sets `running`, owner, lease and
`generation + 1`. Renewal (`renewExecutionLease`) verifies owner and generation.
Lease expiry uses PostgreSQL time (`now()`), not only process clocks.

Defaults (all overridable through validated server environment values):

| Concern                   | Default                             |
| ------------------------- | ----------------------------------- |
| Execution lease           | 60 s                                |
| Heartbeat                 | 15 s (must be ≤ half the lease)     |
| Recovery interval         | 30 s                                |
| Recovery batch            | 20                                  |
| Dispatch grace            | 20 s                                |
| Max dispatch attempts     | 3                                   |
| Max recovery attempts     | 3                                   |
| Recovery error backoff    | 60 s (doubles to at most 4×)        |
| Worker shutdown timeout   | 30 s                                |
| Interactive lease grace   | 120 s beyond the operation deadline |
| Legacy interruption grace | 15 min after `started_at`           |

Fencing applies to attempt creation, lease renewal, success, failure and
terminal cancellation. It is enforced by SQL predicates in PostgreSQL, not by
an in-memory comparison. A stale worker cannot create attempts, overwrite a
newer result, reopen a cancelled operation or finalize another worker's
attempt.

Late usage is a separate concern from execution authority: a stale worker's
already-registered attempt may still record real usage. Attempt finalization is
idempotent, the usage row is unique per attempt, and unknown measurements can
be enriched by late evidence but never overwritten.

## Recovery policy

Recovery scans are bounded (`recoveryBatchSize`), ordered by `started_at`
through a partial index, and only consider nonterminal rows.

- **Before provider execution** (`attempt_count = 0`, worker mode, generation
  > 0, recovery budget left): the operation is requeued, generation advances,
  > and dispatch reconciliation sends it again. Safe because no provider attempt
  > was ever registered.
- **After provider execution may have started** (`attempt_count > 0`): the
  operation is finalized as `failed` with error code `interrupted`. The
  external outcome is ambiguous; it is never automatically replayed. The user
  may explicitly start a new generation.
- **Persisted result already committed**: the operation is already `succeeded`;
  the stored result is recovered and accepted without another provider call.
- **Canonical acceptance already committed**: a repeated acceptance returns the
  current artifact without creating a version, attempt or usage.
- **Cancellation requested**: an orphaned cancellation request is finalized as
  `cancelled`.
- **Interactive execution**: interrupted after the deadline-based lease; never
  requeued, because the original user interaction no longer exists.
- **Legacy/pre-migration rows** (`generation = 0` or no owner): never
  redispatched automatically; they are finalized as interrupted once far beyond
  any legitimate deadline.

Recovery is not exactly-once provider execution. The goal is effectively-once
authoritative result commitment with honest accounting of external
uncertainty.

## Recovery coordinator

The coordinator runs inside the standalone worker process
(`runWorkerMain` → `startAiWorker({ recovery: { enabled: true } })`). The
low-level `startAiWorker` defaults recovery off so parallel test suites never
recover each other's work.

- Initial bounded cycle at startup, then periodic cycles.
- One cycle at a time per process; cross-process correctness comes from
  PostgreSQL transitions, not the in-process guard.
- Failed cycles back off (60 s, doubling to 240 s) and never terminate the
  worker.
- `stop()` prevents new cycles, clears the timer and awaits the in-flight
  cycle before the worker closes database resources.
- No browser tab, SessionStorage or frontend timer participates in recovery.

## Retry categories

| Category                       | Owner                                 | May call provider again?                      |
| ------------------------------ | ------------------------------------- | --------------------------------------------- |
| Status retrieval retry         | Browser consumer                      | No                                            |
| Canonical acceptance retry     | Generation manager / acceptance store | No                                            |
| Queue dispatch retry           | Dispatch reconciliation               | No (dispatch only)                            |
| Structured output repair       | `executeStructured`                   | Yes, within the same operation attempt budget |
| Provider transport retry       | `executeStructured` classification    | Yes, within the same attempt budget           |
| Recovery redispatch            | Recovery coordinator                  | Only when no provider attempt started         |
| Explicit user generation retry | Browser start operation               | Yes, as a new operation                       |
| Operational redrive            | Not implemented (P13)                 | —                                             |

Attempt counters are never reset to make an exhausted operation eligible.
Successful and cancelled operations are never reopened.

## Cancellation races

Cancellation is a persisted, atomic transition: `queued -> cancelled` or
`running -> cancellation_requested`. A requested cancellation cannot be
overwritten by an unauthorized success; the worker observes it through the
500 ms persisted-state monitor, aborts the provider signal, and finalizes
`cancelled`. If the worker disappears, recovery finalizes the orphan as
cancelled after lease expiry. Provider-side cancellation remains best-effort
and is reported honestly.

## Attempt and usage consistency

- Every attempt has a persisted identity `(operation_id, attempt_number)`.
- Attempt intent is recorded before the provider request (`beginOperationAttempt`).
  It does not prove the provider received the request.
- Usage is unique per attempt (`ux_usage_records_attempt_id`), so duplicate
  finalization never double-counts.
- Unknown usage stays `unknown`; reported zero stays `reported` with zero;
  missing metadata stays `missing`; partial metadata stays `partial`.
- Abandoned attempts are reconciled to `failed` with `unknown` usage and an
  idempotent usage record.
- A duplicate queue delivery creates no usage unless it actually starts an
  attempt (the claim gate prevents that).
- No billing deduction, allowance consumption or credit conversion exists in
  P11. Usage evidence is prepared for P12.

## Interactive operations

Interactive operations now claim with a unique owner and a lease equal to
their operation deadline plus the interactive grace. They have no heartbeat
because the in-process deadline is the authoritative bound. If the web process
dies, recovery finalizes the expired execution as interrupted and reconciles
abandoned attempts. It does not replay the request, consume an active-operation
slot forever, or claim success.

## Worker readiness and shutdown

Readiness is distinct from process liveness:

- **Process liveness:** the Node process exists.
- **Worker readiness:** configuration valid, database reachable, pg-boss
  started, queue subscribed, recovery coordinator initialized.
- **Queue availability / provider availability:** independent; a provider
  outage does not make the worker process unusable.

Shutdown: mark draining → stop recovery scheduling → `offWork` stops fetching →
pg-boss graceful stop waits for in-flight handlers up to the timeout → the job
signal aborts remaining provider requests → attempts stay honest → operation
left nonterminal for recovery → pg-boss pool closed once. SIGINT/SIGTERM are
handled once; a repeated signal does not double-close resources. Windows
console signal delivery differs from Linux and is not claimed to be identical.

## Operational read model

`getAiOperationalSummary()` (`src/server/ai/recovery-store.ts`) is server-only
and bounded: queued/running/cancellation-requested counts, terminal failures,
expired leases, recoverable dispatches, unfinished attempts and oldest queued
age. It never returns prompts or artifact content. P13 can build authorized
administration on this contract; P11 adds no admin UI or public endpoint.

## Structured events

Pino events are emitted for dispatch failure/reconciliation, recovery
decisions, lease/ownership loss, interruption, terminal finalization, worker
readiness/draining/stopped and recovery-cycle failure, with safe correlation
metadata (operation id, type, generation, attempt count, job id, safe error
code, duration, recovery reason/outcome). Credentials, prompts, generated
content, design HTML, Build plans and raw provider responses are never logged.
Successful heartbeats are not logged. No metrics stack was added.

## Test isolation

- Integration suites create isolated Better Auth users/accounts/projects and
  delete only test-owned rows.
- Recovery scans in tests are scoped to the test account, so parallel suites
  cannot recover each other's operations.
- Dispatch/reconciliation suites use a unique pg-boss queue namespace per
  suite; the worker-backed P06 integration suite also runs on its own private
  queue namespace and enqueue port, so extension tests never consume
  development or other test jobs.
- Lease-expiration tests backdate timestamps instead of sleeping for real
  lease durations.
- Deterministic provider doubles inject failures; no paid provider calls are
  made to simulate crashes.

## Remaining limitations

- External provider execution is not exactly-once. A crash after the provider
  received a request may leave usage or output unknowable.
- Provider-side cancellation is best-effort.
- Queue waiting time is bounded by pg-boss retention (7 days), not by the
  operation deadline, which starts when a worker claims the operation.
- Windows console signal delivery is platform-dependent.
- No metrics/tracing/alerting stack, dead-letter workflow or admin redrive UI
  (P13/P14).
- Pre-migration ambiguous rows are finalized, not replayed.

## Administrative monitoring and redrive (P13)

- The admin operation list/detail reuse the P11 execution records: status, attempts, provider usage quality, dispatch/recovery counters, interruption reason, lease/heartbeat presence, cancellation and canonical acceptance provenance. No prompts, results or fencing tokens are projected.
- Redrive is dispatch reconciliation only: a queued operation with zero provider attempts and an eligible account/project may re-enter the idempotent enqueue path. Terminal operations are never reset, attempt counters are never reset, and ambiguous provider execution is refused. It never creates a new generation or calls the provider.
- Booking a usage review writes administrative audit evidence; it does not modify usage.
- Worker readiness for administration comes from bounded `worker_health` heartbeats written by the standalone worker. Stale evidence is reported as unknown, never as a live worker. The recovery coordinator remains a single P11 implementation.
