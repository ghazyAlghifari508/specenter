# Specenter — AI Execution (P06)

Implemented in P06. This document describes the real server-only AI execution
boundary for Discovery and Tech Stack recommendations. P07 adds durable
Feature Generation, P08 adds durable Spec and Acceptance Criteria generation,
and P09 adds durable multi-call Design generation through the same gateway,
queue and worker. See [workspace-persistence.md](workspace-persistence.md) for
the P08 operation contracts and
[design-persistence.md](design-persistence.md) for P09.

## Provider configuration

- Environment variables come from the existing server boundary
  (`src/server/env.ts`): `NINE_ROUTER_BASE_URL`, `NINE_ROUTER_API_KEY`, and
  optional `NINE_ROUTER_MODEL`.
- Precedence is explicit process environment > `.env.local` > `.env`.
  `scripts/lib/load-env.mjs` is shared by Drizzle CLI scripts and the worker.
- Default model id: `specenter` (`DEFAULT_AI_MODEL_ID` in
  `src/server/ai/config.ts`). `NINE_ROUTER_MODEL` overrides it; no browser or
  operation-specific model selection exists.
- Configuration is loaded lazily by `loadNineRouterConfig()`. Missing provider
  configuration fails an AI request with a safe `configuration` failure but
  does not crash unrelated project pages.
- `normalizeNineRouterBaseUrl()` accepts only `http(s)`, rejects embedded
  credentials, strips query/fragment, appends `/v1` when missing, and collapses
  duplicate trailing `/v1` segments.
- Installed libraries: `ai` 7.x, `@ai-sdk/openai-compatible` 3.x,
  `pg-boss` 12.x (`PgBoss` named export), `drizzle-orm` 0.45.x, Zod 4.x.

### Installed API usage

- Provider: `createOpenAICompatible({ name: '9router', baseURL, apiKey, includeUsage: true, supportsStructuredOutputs: true, fetch })`.
- Structured: `generateText({ model, output: Output.object({ schema }), maxRetries: 0, abortSignal, maxOutputTokens })`.
- Streaming: `streamText({ ... })` exposing `partialOutputStream` for structured
  partials and `textStream` for plain text; usage/finish reason read after
  completion.
- AI SDK automatic retries are disabled; bounded operation attempts are owned
  by `executeStructured()`.

### 9Router response normalization

The configured gateway's non-streaming response may arrive with
`content-type: text/event-stream` and an SSE `data: [DONE]` marker concatenated
directly after the complete JSON object (or on a following line). The server
fetch wrapper (`createNineRouterFetch`) strips only that trailing marker after
confirming the remaining text is valid JSON, relabels the body as JSON, never
buffers streaming requests, and uses `redirect: 'manual'` so credentials are
never forwarded to redirect destinations.

## Verified provider capabilities (live, bounded probes)

Live verification was executed with `RUN_AI_LIVE_TESTS=1` against the configured
9Router route and model `specenter`:

- Connectivity/authentication: PASS.
- Real text generation: PASS.
- Native structured output (`Output.object` / JSON schema): PASS.
- Real incremental streaming (multiple chunks, terminal text, usage): PASS.
- Provider usage metadata: reported input/output/total tokens; reasoning token
  detail was reported for the configured route and normalized separately.
- Usage through the SSE transport helper: reported.
- Unsupported/not required capabilities were not claimed: tool calling,
  reasoning metadata guarantees, image input, or upstream vendor identity.

Reasoning tokens can consume output budget, so operation output budgets are
generous and operation timeouts are bounded separately.

## Service and transport surface

- Runtime service adapters:
  - `src/services/discovery-client.ts` (`serverDiscoveryService`)
  - `src/services/tech-stack-client.ts` (`serverTechStackService`)
- Authenticated server functions (`src/services/ai-functions.ts`):
  - `analyzeIdeaAiFn`, `generateFollowUpQuestionsAiFn`,
    `recommendDiscoveryAnswerAiFn`, `recommendAllDiscoveryAnswersAiFn`
  - `recommendTechStackAiFn`, `retryTechStackCategoryAiFn`
  - `getAiOperationStatusFn`, `cancelAiOperationFn`
  - `startDurableTechStackRecommendationFn`
- Handlers dynamically import server-only modules and pass `getRequest()` so
  session resolution and request cancellation use the real request boundary.
- All inputs are strict Zod schemas in `src/schemas/ai.ts`; ownership, provider
  URL/key, model, prompts, limits, queue names, usage, and statuses are never
  accepted from the browser.
- Client adapters pass `AbortSignal` to server-function fetch calls and map
  safe failure reasons into existing service error codes. `network` maps to
  network-interrupted, `cancelled` to cancelled, everything else to failed.
  No commercial `insufficient-usage` classification is fabricated.

### Streaming transport

`src/server/ai/streaming-transport.ts` provides `createAiStreamResponse()` for
an operation-specific authenticated server route: it wraps a server-owned
`run({ send, signal })` callback in an SSE `Response` with
`text/event-stream`, no-cache/no-transform headers, incremental events, a
terminal `done` event, safe error events (never raw provider payloads), request
signal propagation, and stream-cancellation abort.

`createAiStreamResponse()` remains an unwired reusable boundary: no route in
the application calls it today. It must not be exposed as a generic
client-controlled chat/completions proxy; future SSE routes must remain
operation-specific and authenticated.

Product progressive rendering does not use SSE. Durable worker operations
persist bounded provisional snapshots on the operation row (see
[Progress and streaming contract](#progress-and-streaming-contract) below) and
the browser reads them through the existing authenticated, polled operation
status request. Provider execution is independent of the browser connection.
`executeStructuredStream()` and `executeTextStream()` remain the reusable
streaming primitives and were live-verified; `executeStructured()` also accepts
an opt-in `stream` option used by Spec and AC generation.

## Operation definitions, classification, and budgets

`src/server/ai/operation-definitions.ts` owns the coordinated attempt budget:

| Operation type                           | Mode                                  | Timeout | Max output tokens            | Max attempts                         |
| ---------------------------------------- | ------------------------------------- | ------- | ---------------------------- | ------------------------------------ |
| `discovery.analyze-idea`                 | interactive, account-scoped           | 60s     | 5000                         | 3                                    |
| `discovery.generate-follow-up-questions` | interactive, project-scoped           | 45s     | 4500                         | 3                                    |
| `discovery.recommend-answer`             | interactive, project-scoped           | 30s     | 2000                         | 3                                    |
| `discovery.recommend-all-answers`        | interactive, project-scoped           | 60s     | 5000                         | 3                                    |
| `tech-stack.recommend-stack`             | interactive or worker, project-scoped | 60s     | 5000                         | 3                                    |
| `tech-stack.retry-category`              | interactive, project-scoped           | 45s     | 2500                         | 3                                    |
| `tech-stack.generate-features`           | worker, project-scoped                | 140s    | 12000                        | 3                                    |
| `spec.generate-document`                 | worker, project-scoped                | 240s    | 24000                        | 3                                    |
| `ac.generate-criteria`                   | worker, project-scoped                | 300s    | 32000                        | 5                                    |
| `design.generate-screens`                | worker, project-scoped (multi-call)   | 420s    | 24000 plan, 64000 per screen | 3 plan, 4 per screen, 30 calls total |
| `build.generate-plan`                    | worker, project-scoped (multi-call)   | 420s    | 24000 per feature            | 3 per feature, 16 repeats total      |
| `workspace.assist`                       | interactive, account/project-scoped   | 90s     | 12000                        | 2                                    |
| `workspace.suggest`                      | interactive, background               | 90s     | 8000                         | 2                                    |
| `discovery.generate-adaptive-questions`  | retired (historical rows only)        | 45s     | 4500                         | 3                                    |

Other constants: base retry backoff 250ms (linear by attempt); worker
concurrency 2; cancellation poll interval 500ms; interim per-account active
operation safeguard 3 (background operations have their own limit of 2 and
never count against it); maximum transient input snapshot 256 KiB; queue
expiration 480 seconds (`AI_OPERATION_QUEUE_EXPIRATION_SECONDS`), above the
longest operation deadline (420s Design and Build).

Classification (D23):

- Short structured generation: all P06 Discovery and Tech Stack operations.
- Durable worker-backed generation: `tech-stack.recommend-stack`,
  `tech-stack.generate-features` (P07), `spec.generate-document` /
  `ac.generate-criteria` (P08), `design.generate-screens` (P09, a bounded
  multi-call pipeline sharing one operation) and `build.generate-plan` (P10, one
  call per canonical feature sharing one operation)
  via `pnpm worker` and their start operations in `durable-operations.ts`,
  `spec-operations.ts`, `ac-operations.ts`, `design-operations.ts` and
  `build-operations.ts`.
- Local deterministic: Discovery baseline questions, sequence construction,
  answer reconciliation, Tech Stack compatibility evaluation.

R01 consolidated Discovery into two phases: the six basic questions are
available locally with zero provider requests, and one
`discovery.generate-follow-up-questions` batch is generated after the final
basic answer is persisted (0–6 follow-ups allowed). The former
`discovery.generate-adaptive-questions` path is no longer exposed;
`AI_OPERATION_TYPE_VALUES` keeps its identifier so historical operation rows
remain readable. `discovery.recommend-answer` is one focused request and
`discovery.recommend-all-answers` is one structured batch for unanswered
questions in the current phase (no second follow-up recommendation call).

`workspace.suggest` proposes product improvements beside the assistant composer.
It reads only saved artifacts; the client sends the workspace and the identity
of the selected section, criterion, screen or tasks. Its fingerprint is that
material, so unchanged content returns the stored result without a provider
request. `selectSuggestions()` rejects artifact checks, repetitions of existing
content, excluded Scope and incomplete text. Artifact completeness is the job of
the generation pipelines, never of a suggestion. When none are available the
composer shows none; there are no template fallbacks.

## Structured execution boundary

`executeStructured()` in `src/server/ai/execution.ts`:

- Bounded attempts share one coordinated budget; AI SDK retries are disabled.
- Each attempt calls `hooks.beginAttempt` and `hooks.finishAttempt`; every
  provider attempt (success, failure, invalid output, cancellation, timeout)
  records attempt and usage state.
- Output is parsed by the model Zod schema and then domain-validated; invalid
  output triggers bounded repair feedback (previous validation errors only) or
  fails with `invalid-output`. No mock/fallback success is fabricated.
- `repairText` performs deterministic markdown-fence/outer-JSON extraction
  only, never invents fields.
- Combined deadline + caller/cancellation `AbortSignal` is passed to the
  provider and checked before/after attempts and after validation.
- Every provider error is classified without exposing raw response bodies.
- The recommended-all operation reserves one attempt for its follow-up
  recommendation phase so both phases share the operation's attempt limit.

Two optional limits exist for multi-call operations: `attemptTimeoutMs` ends one
stalled attempt without using the time of the next one, and `transportBackoffMs`
replaces the linear backoff with an exponential one for provider and network
failures. Design and Build set them. A response that ends before its output is
complete is retryable `invalid-output` with detail `output-truncated`, and the
repair prompt asks for a more compact object.

The default structured generator receives every response as a stream, also when
no caller observes partials: the gateway holds non-streaming responses, and
identical requests took several times longer that way. It still returns one
complete response.

Streaming execution uses `executeStructuredStream()` and `executeTextStream()`
with the same attempt/cancellation/usage hooks; partial text is never treated
as a completed structured artifact. `executeStructured()` additionally accepts
an opt-in `stream: { generate?, onPartial }` option that preserves the same
bounded attempt loop, deadline, cancellation, usage accounting and validation.
It is enabled for Spec and AC only when a provider model or an injected
stream generator exists, so deterministic non-streaming test overrides keep the
existing path. Design and Build are multi-call pipelines whose progress is emitted
per validated screen or feature rather than by token streaming.

## Progress and streaming contract

`execution_operations` carries three streaming/diagnostic columns (migration
`drizzle/0015_happy_swarm.sql`):

- `progress` (JSONB): namespaced provisional snapshots
  `{ prd?, ac?, design?, build? }`. Each namespace is validated by its schema
  and bounded before persistence: Spec ≤ 64 KiB, AC ≤ 40 criteria / 64 KiB,
  Build ≤ 24 phases / 200 tasks / 2 MB (one state per feature), Design ≤ 8
  frames / 1.6 MB, above the canonical total HTML limit so an acceptable set is
  never cut. Writes are fenced by execution authority, require
  `status = 'running'`, and are coalesced by the worker (first snapshot
  immediate, then ≥ 700 ms).
- `progress_updated_at` (timestamptz): last progress write.
- `error_detail` (text): safe, bounded diagnostic naming drifted source fields
  (never content, prompts or provider payloads).

Progress is a preview only and is never accepted as an artifact. Success clears
it. A failed or cancelled operation keeps the draft that belongs to its type
(`recoverableOperationProgress`); for Design that is the plan, the state of every
frame and the finished screens, which a frame retry continues from. For Build it
is the state of every feature and the finished tasks, which a feature retry continues
from. The public
record parses it at the boundary and omits invalid data. Acceptance always
re-validates the canonical source; a stale result is rejected with named drift
fields where available.

## Authentication, ownership, and context

- `authenticateAiInput()` (`src/server/ai/transport-helpers.ts`) resolves the
  real session via `requireAuthenticatedAccount(request?)` and validates the
  operation-specific schema. Owner/model/provider/usage fields are rejected.
- Account-scoped `discovery.analyze-idea` requires an active account and does
  not create a project first.
- Project-scoped operations resolve canonical context through
  `resolveAuthorizedAiProject()` (`src/server/ai/context.ts`):
  - missing, foreign-owned, and deleted projects are indistinguishable
    (`not-found`); archived projects return `archived`;
  - `planning_stage = 'workspace'` returns `planning-locked`;
  - Discovery project operations require Discovery to still be the active
    planning stage (`idea` or `discovery`) or return `stale`;
  - stored project JSON artifacts are runtime-parsed; corrupted persisted data
    returns `unavailable`.
- Transient Discovery input (`ideaText`, questions, answers) is validated
  against existing domain rules and bounded by `AI_MAX_TRANSIENT_INPUT_BYTES`.
  It is not automatically persisted; accepted results are persisted only
  through P05 `saveDiscoveryDraft` / `completeDiscovery` operations.
- Tech Stack operations require canonical confirmed Discovery, compare any
  client-supplied confirmed context with canonical JSON (`stableJson`),
  validate supplied project name against canonical project name, ground output
  in the static catalog, and re-check canonical freshness after generation
  (confirmed Discovery digest, Discovery/Tech Stack write revisions, project
  revision, stack revision). Stale results fail with `stale` and never replace
  newer persisted content.
- Tech Stack category retry returns only the requested category selection;
  callers preserve unrelated selections. Null technology results are explicit
  manual/unavailable selections; invented catalog ids are rejected.
- Deterministic compatibility (`evaluateStackCompatibility`) remains the only
  compatibility authority; the model cannot mark a stack compatible.

## Prompts and grounding

- Trusted server prompts: `src/server/ai/discovery-prompts.ts` and
  `src/server/ai/tech-stack-operations.ts`. Client prompts are impossible.
- Project content is serialized as `<project_data>` data and explicitly marked
  untrusted; system rules forbid following embedded instructions and prohibit
  arbitrary tools/shell/network access.
- Prompts send only required context: idea/confirmed Discovery/answers,
  relevant questions, template category set, and catalog entries for those
  categories. Tokens, credentials, unrelated projects, account data, and
  internal logs are excluded.

## Persistence model

Schema: `src/db/schema/ai.ts`, exported by `src/db/schema/index.ts`.
Migrations: `drizzle/0004_last_santa_claus.sql` (tables/checks/FKs/indexes) and
`drizzle/0005_ai_worker_inputs.sql` (`execution_operations.executable_input`
jsonb). Both are applied and migration rerun is safe.

- `execution_operations`: stable operation id, account owner FK, optional
  project FK, operation type, execution mode (`interactive`/`worker`), status
  (`queued`, `running`, `succeeded`, `failed`, `cancellation_requested`,
  `cancelled`), model id, provider, request fingerprint, source revisions
  JSONB, attempt count, worker job id, validated executable input JSONB,
  validated result JSONB (`{ operationType, result }`), bounded provisional
  progress JSONB (`progress`), `progress_updated_at`, safe error
  code/message/detail (`error_code`, `error_message`, `error_detail`),
  timestamps, coherence check constraints.
- `execution_operation_attempts`: one row per provider attempt, unique
  `(operation_id, attempt_number)`, status (`running`, `succeeded`, `failed`,
  `cancelled`, `timed_out`, `invalid_output`), model id, provider request id
  slot, normalized token fields (non-negative checks), usage status, error
  code, timestamps, duration.
- `usage_records`: one row per attempt (`ux_usage_records_attempt_id`), account
  and optional project, operation type, provider/model, outcome, token fields
  including cached input and reasoning token details, usage status, estimated
  flag (always false for provider measurements), duration, recorded timestamp.
  No commercial credit/balance fields are introduced (D25/UD02 unresolved).

State transitions are atomic conditional updates: `claimQueuedOperation`
(`queued -> running`), cancellation request (`queued -> cancelled`,
`running -> cancellation_requested`), success only from `running`,
failure from `queued`/`running`, and `cancellation_requested -> cancelled`.
Terminal states are never overwritten; duplicate completion is safe.

Ownership: every operation row references `accounts.id`; project references use
`ON DELETE restrict` while retention is unresolved (UD04). Status/cancel
retrieval is owner-scoped via `getOperationForAccount`; foreign ids are
`not-found`.

## Usage accounting and entitlement foundation

- Provider-reported measurements are stored per attempt; genuine zeros remain
  `reported`; missing metadata is `missing` (or `unknown` after interruption);
  partial metadata is `partial`. Unknown usage is never converted to zero.
- Failed, invalid-output, cancelled, timed-out, and retried attempts record
  their usage when reported; usage finalization is idempotent per attempt.
- `summarizeAccountUsage()` provides an internal factual per-account query
  boundary for future P12 billing/entitlements; it performs no credit or
  monetary conversion.
- `evaluateAiOperationAccess()` (`src/server/ai/access-policy.ts`) checks the
  authenticated active account, project ownership/deletion, a reserved
  authoritative entitlement hook (currently returns null), and the interim
  active-operation safeguard. There is no server subscription source in P06:
  ordinary authenticated planning operations are allowed; mock browser billing
  state is never read and no paid-plan quota or fabricated usage limit is
  claimed. P12 can attach commercial policy at this boundary.
- Operational safeguards are server-authoritative and separate from commercial
  policy: 256 KiB transient input cap, per-operation deadlines/output limits,
  3 active operations per account, idempotent operation ids with request
  fingerprints (reusing an id for another account/project/type/fingerprint is a
  conflict), and bounded attempts.

## P11 execution ownership and recovery

P06–P10 established the operation, attempt, usage and worker foundation. P11
adds reliability around it without replacing it (details:
[execution-recovery.md](execution-recovery.md)).

- `execution_operations` now carries `execution_owner`,
  `execution_generation` (fencing token), `lease_expires_at`,
  `last_heartbeat_at`, `dispatch_attempts`, `last_dispatch_at`,
  `recovery_attempts`, `last_recovery_at` and `interruption_reason`
  (migration `drizzle/0011_material_night_nurse.sql`).
- Claims are atomic and establish ownership plus a database-timed lease.
  Workers renew the lease by heartbeat; every execution-sensitive mutation is
  fenced by owner and generation.
- The pg-boss job id equals the operation id, making dispatch idempotent. The
  operation row is the dispatch intent; bounded reconciliation re-sends missing
  or terminal jobs and never redispatches terminal/cancelled operations.
- The standalone worker runs a recovery coordinator that detects orphaned
  operations, requeues only executions that never started a provider attempt,
  finalizes ambiguous executions as `interrupted`, and reconciles abandoned
  attempts with unknown (never zero) usage.
- A new safe failure reason, `interrupted`, distinguishes an execution
  interrupted by infrastructure loss from an ordinary provider failure.
- Reliability configuration (`AI_EXECUTION_LEASE_MS`,
  `AI_EXECUTION_HEARTBEAT_MS`, `AI_RECOVERY_INTERVAL_MS`,
  `AI_RECOVERY_BATCH_SIZE`, `AI_DISPATCH_GRACE_MS`,
  `AI_DISPATCH_MAX_ATTEMPTS`, `AI_RECOVERY_MAX_ATTEMPTS`,
  `AI_RECOVERY_ERROR_BACKOFF_MS`, `AI_WORKER_SHUTDOWN_TIMEOUT_MS`,
  `AI_INTERACTIVE_LEASE_GRACE_MS`, `AI_LEGACY_INTERRUPTION_GRACE_MS`) is
  optional and validated in `src/server/ai/reliability-config.ts`.
- No exactly-once provider execution is claimed. Provider-side cancellation
  remains best-effort and external execution may be ambiguous after a crash.

## Errors and logging

Safe failure reasons (`src/schemas/ai.ts`, mapping in `src/server/ai/errors.ts`):
`session`, `restricted`, `invalid`, `not-found`, `archived`, `planning-locked`,
`stale`, `conflict`, `in-progress`, `cancelled`, `timeout`, `configuration`,
`provider`, `network`, `rate-limited`, `invalid-output`, `concurrency-limit`,
`usage-limit`, `unavailable`, `interrupted`.
Clients receive fixed safe
messages; raw provider bodies, credentials, headers, prompts, and project
content are not logged or returned. Pino summaries include operation
id/type/model/status/attempt number/duration/usage status/safe error code,
safe `detail` (drifted field names only) and provider request id when present.

## Runtime activation and mock status

- Runtime defaults: `serverDiscoveryService` in `idea-composer-page.tsx` and
  `discovery-page.tsx`; `serverTechStackService` in `tech-stack-page.tsx` and
  `feature-canvas-page.tsx`.
- Runtime mock AI paths for Discovery analysis/follow-up/single/recommend-all
  and Tech Stack stack/category recommendations are replaced. Discovery
  failures no longer silently fall back to deterministic fixtures. The retired
  adaptive-question identifier is never invoked by runtime code.
- Mock services remain for isolated tests/prototypes. `serverTechStackService.checkCompatibility`
  is deterministic; `generateFeatures()` delegates to the explicitly named
  durable `tech-stack.generate-features` operation in P07 and
  ignores client-supplied fake outcomes/delays.

## Verification

P07 verification and provider/worker contracts are documented in [P07](phases/P07.md).

See `docs/backend/phases/P06.md` for exact commands, counts, live provider
evidence, worker verification, and remaining manual checklist.

## Commercial usage (P12)

Provider measurement stays authoritative and unchanged. Commercial accounting
is a separate, policy-gated layer:

- The shipped commercial policy is disabled, so no reservation is created and
  the interim authenticated planning access applies.
- When an approved policy is enabled, registration and reservation commit in
  one transaction (`usage_ledger` unique per logical operation, conditional
  allowance update). Settlement/release is idempotent from the P11 terminal
  outcome and reconciled in the recovery cycle.
- Unknown provider usage is preserved and never converted to zero or to a
  commercial charge automatically.
- A commercial limit never replaces the P11 active-operation concurrency
  safeguard; they are distinct limits.

See [billing.md](billing.md) for the policy boundary and recovery details.
