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

## Extension template for P12–P14

Append new scenarios under a new phase heading. Keep the phase, scenario,
status (`PENDING`/`PASSED`/`FAILED` with evidence) and any environment notes.
