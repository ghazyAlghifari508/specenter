# Specenter Dedicated AI Worker

Standalone Node.js worker for durable AI operations, built on the installed `pg-boss` v12 and shared server-only AI execution modules.

## Current Status (P10)

- **Status:** Active executable worker foundation.
- **Entry point:** `worker/index.ts` → `runWorkerMain()` in `src/server/ai/worker-entry.ts`.
- **Queue:** `ai-operation-execute` (queue protocol in `src/server/ai/worker-protocol.ts`).
- **Registered durable handlers:** `tech-stack.recommend-stack`, `tech-stack.generate-features` (P07), `spec.generate-document`, `ac.generate-criteria` (P08), `design.generate-screens` (P09) and `build.generate-plan` (P10).
- **Web application behavior:** `pnpm dev` never starts or registers this worker. Interactive Discovery and Tech Stack operations execute in the web process; durable worker-backed operations require `pnpm worker`. Restart any worker that predates the latest operation types.

## Commands

```bash
pnpm worker          # start the standalone worker (tsx runtime, repo root)
pnpm typecheck       # includes worker/**/*.ts
pnpm exec vitest run \
  tests/unit/ai-worker-integration.test.ts \
  tests/unit/ai-worker-entry.test.ts
```

There is no separate worker bundle/build step in P06; the worker runs TypeScript through the declared `tsx` dev dependency, which resolves the repository `@/*` path alias and shares source modules with the web application.

## Process Architecture

1. `worker/index.ts` calls `runWorkerMain()`.
2. `runWorkerMain()` loads environment files with the shared loader `scripts/lib/load-env.mjs` (explicit process env > `.env.local` > `.env`; never prints values).
3. `startAiWorker()` in `src/server/ai/worker-runtime.ts` starts a dedicated `PgBoss` instance against the existing `DATABASE_URL` configuration, using its own pg-boss connection pool and letting pg-boss manage its `pgboss` schema (separate from Drizzle-managed application migrations).
4. The worker creates the single `ai-operation-execute` queue with bounded defaults:
   - `policy: standard`
   - `retryLimit: 0` (provider retries are coordinated by the shared operation attempt budget; pg-boss must not multiply provider requests)
   - `expireInSeconds: 480` (`AI_OPERATION_QUEUE_EXPIRATION_SECONDS`, above the 420s Design generation deadline); existing queues are updated on startup
   - `retentionSeconds: 604800`, `deleteAfterSeconds: 86400`
5. `boss.work()` registers the queue handler with `localConcurrency = AI_WORKER_CONCURRENCY` (default `2`) and bounded polling (`pollingIntervalSeconds: 0.5`).

No worker handlers, polling loops, or queue registration run in the web process. The web process lazily creates a send-only pg-boss producer (`src/server/ai/queue.ts`) only when a durable operation is started.

## Job Payload and Executable Input

- Job payload is strictly `{ operationId: uuid }` validated by `AiOperationQueuePayloadSchema`.
- Executable context is stored on the server-owned `execution_operations` row in `executable_input` (migration `drizzle/0005_ai_worker_inputs.sql`) as a validated, strict object containing only server-computed project/discovery/stack/project revisions:
  - `projectId`
  - `expectedDiscoveryRevision`
  - `expectedStackWriteRevision`
  - `expectedProjectRevision`
  - `expectedStackRevision`
- No provider key, session cookie, raw prompt, arbitrary instructions, or full project record is placed in the job payload or executable input. The worker resolves canonical project context from PostgreSQL. P07–P10 operations use their own strict executable-input schemas documented in [workspace-persistence](../docs/backend/workspace-persistence.md), [design-persistence](../docs/backend/design-persistence.md) and [build-persistence](../docs/backend/build-persistence.md).

## Dispatch and Consistency

- `startDurableTechStackRecommendationOperation` authenticates the account, validates canonical confirmed Discovery, resolves the trusted server model configuration, registers a `worker` operation with its executable input, then enqueues the minimal job.
- pg-boss does not share the application Drizzle transaction here. There is no cross-store atomicity claim:
  - If enqueue fails or returns no job id, the operation is explicitly finalized as `failed` (`unavailable`) instead of being reported as queued.
  - If persisting `worker_job_id` fails after a successful enqueue, the job remains valid and queued; the correlation gap is logged safely without concealing the enqueue or pretending atomicity.
  - A queued operation without `worker_job_id` can be re-enqueued by an idempotent start retry with the same `operationId` and matching request fingerprint.
- Duplicate job delivery is safe: `claimQueuedOperation` atomically transitions `queued -> running`; a second delivery finds the operation non-queued and skips provider execution.

## Worker Execution Flow

`runDurableAiOperationJob()` in `src/server/ai/worker-handler.ts`:

1. Validates the minimal payload and loads the operation row.
2. Rejects unsupported execution modes/types.
3. Validates executable input, account eligibility, project ownership/deletion/lifecycle/planning lock, canonical confirmed Discovery, and captured source revisions before claiming.
4. Atomically claims `queued -> running`.
5. Starts a persisted-cancellation monitor (`AI_CANCELLATION_POLL_INTERVAL_MS = 500`) and persistent attempt/usage hooks.
6. Executes the shared Tech Stack recommendation boundary (`executeTechStackRecommendationCore`) with the real or injected model runtime.
7. Validates output and re-checks canonical freshness before success.
8. Records every attempt and factual usage in PostgreSQL.
9. Finalizes `succeeded`/`failed`/`cancelled` atomically; cancellation requested while running wins over success.

For P07/P08 operation types, the same claim/cancellation/usage lifecycle dispatches to `executeFeatureGeneration`, `executeSpecDocumentGeneration` or `executeAcceptanceCriteriaGeneration` after revalidating their canonical sources (see `worker-handler.ts`).

## Cancellation

- The authenticated transport (`cancelAiOperationFn` → `cancelAiOperationOperation`) marks queued operations `cancelled` immediately and running operations `cancellation_requested`.
- Interactive operations are aborted in-process via the active-controller registry.
- Workers observe persisted cancellation through `createOperationCancellationMonitor`, which aborts the provider `AbortSignal` and is also checked by execution hooks before/after attempts. The monitor clears on completion or cancellation.
- Cancellation of an upstream provider request is best-effort; unknown usage after interruption is recorded as `unknown`, never fabricated as zero. No exactly-once provider execution claim is made.

## Shutdown

- `SIGINT`/`SIGTERM` call `boss.stop({ graceful: true, timeout: 30000, close: true })`, then `closeDatabase()` once. The pg-boss pool is pg-boss-owned; the application Drizzle pool is closed separately and never double-closed.
- Startup failure logs a safe classified summary, closes the application database pool, and sets a non-zero exit code.
- `pnpm worker` was verified to start cleanly. Graceful stop is covered by `startAiWorker(...).stop()` integration tests and the signal lifecycle unit test; Windows console signal delivery is platform-dependent.

## Verification

- Unit/integration tests (real PostgreSQL + pg-boss, deterministic provider doubles):
  - `tests/unit/ai-worker-integration.test.ts` — registration/enqueue/worker pickup/result/usage/status authorization, queued cancellation, running cancellation, duplicate delivery, stale pre-claim rejection, bounded retry/usage accounting, idempotent graceful stop.
  - `tests/unit/ai-worker-entry.test.ts` — SIGTERM shutdown ordering and startup-failure cleanup.
- Opt-in real provider worker verification:
  - `RUN_AI_LIVE_TESTS=1 pnpm exec vitest run tests/unit/ai-live-provider.test.ts` starts the real worker (no provider doubles), runs a durable Tech Stack recommendation through the configured 9Router model, and verifies result/usage/status. Credentials are never printed.

## Known P11 Recovery Limitations

P06 deliberately does not implement advanced recovery:

- No orphaned-operation reconciliation for a worker crash between claim and finalization.
- No automatic re-drive/dead-letter recovery workflow.
- No distributed progress reporting or long-running workflow orchestration.
- A provider request may have completed externally even if the worker process lost the response; local operation state is idempotent, but external provider execution is not exactly-once.
- Advanced retry policies, crash recovery tooling, and production reliability hardening remain P11.

## Spec and Acceptance Criteria Generation (P08)

Run `pnpm worker` alongside `pnpm dev`. The existing `ai-operation-execute` queue
handles `spec.generate-document` and `ac.generate-criteria` with `{ operationId }`
as the job payload.

- `spec.generate-document` executable input stores only server-computed
  revisions: project, Discovery, Stack, Feature Canvas hierarchy/write, optional
  Wireframe revision, planning handoff fingerprint, optional Spec write revision
  and a bounded instruction. The worker reloads canonical planning context from
  PostgreSQL, executes the real structured Spec prompt, validates editor
  compatibility and re-checks sources before finalizing.
- `ac.generate-criteria` executable input stores the canonical Spec document
  id, document/meaningful/write revisions, feature hierarchy revision, optional
  existing AC write revision and a bounded instruction. The worker reloads the
  canonical Spec and validates references before/after execution.
- A successful result is not an artifact: the client (or a recovered page)
  accepts it through `acceptSpecGenerationFn`/`acceptAcGenerationFn`, which
  persist the current document and initial version atomically.
- The Spec operation uses a 240s deadline and 24k output tokens; AC uses 180s
  and 14k tokens, each with up to three coordinated attempts. The 480s job
  expiration covers them.

Advanced recovery remains P11.

## Design Generation (P09)

Run `pnpm worker` alongside `pnpm dev`. The existing `ai-operation-execute`
queue handles `design.generate-screens` with `{ operationId }` as the job
payload.

- Executable input stores only server-computed revisions: project, Spec
  document id/document/meaningful/write, AC document id/revision/write and source
  Spec revisions, Feature Canvas hierarchy, Wireframe revision, Design Direction
  id/revision, optional Design write revision and a bounded instruction.
- The worker reloads canonical Spec, AC, Feature Canvas, Wireframe and Direction
  from PostgreSQL, then runs a bounded pipeline: one validated screen manifest
  call followed by per-screen HTML calls with concurrency 2. Every call shares
  the 420s operation deadline, the persisted cancellation signal, the operation's
  attempt/usage hooks and a 14-call global budget. One failed screen aborts the
  siblings and fails the operation; partial output is never accepted.
- Generated, manually edited, proposed and restored HTML all pass the same
  parser-based safety validation before persistence.
- A successful result is not an artifact: `acceptDesignGenerationFn` accepts it
  atomically with the initial layout and generated version. Content and layout
  are then edited through separate revision-checked operations.
- Verification: deterministic worker-handler coverage in
  `tests/unit/p09-design-integration.test.ts` (including running cancellation)
  and one opt-in live operation via `RUN_P09_LIVE_TEST=1 pnpm exec vitest run
  tests/unit/p09-live-generation.test.ts`.

Advanced recovery remains P11.

## Build Generation (P10)

Run `pnpm worker` alongside `pnpm dev`. The existing `ai-operation-execute`
queue handles `build.generate-plan` with `{ operationId }` as the job payload.

- Executable input stores only server-computed revisions: project, Spec
  document id/document/meaningful/write, AC document id/revision/write and source
  Spec revisions, Feature Canvas hierarchy, Tech Stack revision, applicable
  Design artifact id/version/content revision/direction revision, and a bounded
  instruction.
- The worker reloads the canonical Spec, AC, Feature Canvas, Tech Stack and
  applicable Design from PostgreSQL. One bounded structured call produces an
  adaptive implementation plan; the server validates every reference and the
  complete dependency graph, constructs canonical identities, status, layout
  and provenance, and re-checks sources before finalizing.
- A successful result is not an artifact: `acceptBuildGenerationFn` accepts it
  atomically with the initial layout, board order, progress state and generated
  version. Plan, progress and layout are then edited through independent
  revision-checked operations.
- Verification: deterministic worker-handler coverage in
  `tests/unit/p10-build-integration.test.ts` and one opt-in live operation via
  `RUN_P10_LIVE_TEST=1 pnpm exec vitest run tests/unit/p10-live-generation.test.ts`.

Advanced recovery remains P11.

## Feature Generation (P07)

Run `pnpm worker` alongside `pnpm dev`. The existing
`ai-operation-execute` queue handles `tech-stack.generate-features` with
`{ operationId }` as its job payload. The worker reads validated source
revisions and context from PostgreSQL. A 140-second operation budget fits the
existing 480-second job expiration. Provider repair shares the three-attempt
budget. A queued operation stays pending until a worker processes it.
Restart an older local worker after updating code so it recognizes the new
operation. Advanced recovery remains P11.
