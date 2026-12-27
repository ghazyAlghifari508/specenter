# Agent CLI and Agent API

Specenter exposes a versioned HTTP surface and a standalone CLI so an external
coding agent can read canonical planning artifacts and move implementation
tasks through the existing Build domain.

## 1. Package

| Property             | Value                                   |
| -------------------- | --------------------------------------- |
| Package              | `@specenter/cli`                        |
| Executable           | `specenter`                             |
| Version              | `0.1.0` (Agent API `v1`)                |
| Runtime              | Node.js >= 22 (verified on Node 24 LTS) |
| Platforms            | Windows, macOS, Linux                   |
| Runtime dependencies | none                                    |
| Location             | `packages/cli/`                         |

Build: `cd packages/cli && node scripts/build.mjs` (workspace TypeScript
compiler, ES modules in `dist/`). Pack: `npm pack`. Install: install the
tarball with `npm install -g ./specenter-cli-0.1.0.tgz`.

**Distribution status.** The public registry name `@specenter/cli` is not
published (registry lookup returned 404). Scope ownership and release
authorization have not been confirmed, so the package is distributed as a local
tarball only. `npm install -g @specenter/cli` must not be documented as
working until a release is published and verified.

## 2. CLI authentication

`specenter login` uses Better Auth's **device authorization** flow (RFC 8628)
with an additional bearer plugin:

1. `POST /api/auth/device/code` (client id `specenter-cli`) returns a device
   code, a user code, and a verification URL.
2. The user signs in to Specenter and approves the code at `/device`. Viewing a
   pending code claims it for the signed-in account; only that account can
   approve or deny it.
3. The CLI polls `POST /api/auth/device/token`. On approval the server creates
   a Better Auth session and returns `access_token` (a revocable session token).
4. The CLI resolves the account through `GET /api/agent/v1/whoami` and stores
   credentials.

Security policy:

- Tokens are Better Auth sessions: they expire with the session TTL, are tied
  to the authenticating account, and are revoked immediately by
  `POST /api/auth/sign-out` (`specenter logout`).
- `Authorization: Bearer <token>` is resolved by the Better Auth `bearer`
  plugin to the same validated session used by browser cookies; the Agent API
  never trusts a client-supplied account id.
- Agent tokens never inherit administrator privileges. Administrator status is
  a separate `accounts.is_admin` grant; agent operations resolve only the
  ordinary account identity and check account restrictions/deletion.
- Credentials are stored outside the repository
  (`%APPDATA%\specenter\credentials.json` on Windows,
  `~/Library/Application Support/specenter` on macOS,
  `$XDG_CONFIG_HOME/specenter` on Linux), owner-only where supported. The
  repository binding `specenter.json` holds only project id, API URL and API
  version.
- Never requires database credentials or direct PostgreSQL access.

## 3. Project binding

`specenter init --project <project-id>` validates the project for the
authenticated account before writing `specenter.json`. Every project command
sends the bound `projectId`; the server verifies ownership from the session
account. A conflicting `--project` argument is rejected with
`invalid_project_binding` before any request is sent.

## 4. Agent API (`/api/agent/v1`)

Route: `src/routes/api/agent/$.ts`. Operations: `src/server/agent/operations.ts`.
Auth: `src/server/agent/auth.ts`. All responses are `application/json` with
`cache-control: no-store`.

| Method | Path                    | Purpose                                               |
| ------ | ----------------------- | ----------------------------------------------------- |
| GET    | `/whoami`               | Authenticated account identity                        |
| GET    | `/project`              | Project stage and artifact availability               |
| GET    | `/spec`                 | Accepted Spec (`revision`, structured content)        |
| GET    | `/ac`                   | Accepted Acceptance Criteria                          |
| GET    | `/design`               | Accepted Design direction + screen list               |
| GET    | `/design/screens/:id`   | One accepted screen HTML                              |
| GET    | `/tasks`                | Task list, phases, `planRevision`, `progressRevision` |
| GET    | `/tasks/next`           | Next dependency-eligible task                         |
| GET    | `/tasks/:id`            | Task detail, dependencies, dependents, eligibility    |
| POST   | `/tasks/:id/transition` | `start` (`In progress`), `review`, `complete`         |
| POST   | `/tasks/:id/block`      | Return to Not started with a reason                   |

Project-scoped routes take `projectId` from the query string (GET) or body
(POST). Mutations accept optional `evidence`, `expectedProgressRevision` and
`expectedPlanRevision`.

### Error codes

`authentication_required`, `access_denied`, `project_not_found`,
`invalid_project_binding`, `task_not_found`, `dependency_not_satisfied`,
`invalid_transition`, `stale_artifact_revision`, `concurrent_update_conflict`,
`api_version_incompatible`, `invalid_request`, `rate_limited`, `unavailable`.
Each error is `{ "error": { "code", "message", "hint?" } }`.

### Enforcement

- **Ownership**: the account comes only from the validated bearer session;
  another account's project id returns `project_not_found`.
- **Artifacts**: reads return accepted canonical artifacts only; missing
  artifacts fail with an actionable `invalid_request`.
- **Dependencies**: unfinished prerequisites block starting a task, submitting
  it for review, and completing it (`dependency_not_satisfied`). Moving back
  (return to Not started, block, rework) remains allowed.
- **Transitions**: only the canonical Kanban statuses (`To do`, `In progress`,
  `In review`, `Done`) and their allowed transitions are accepted.
- **Revisions**: `expectedPlanRevision` rejects a replaced task plan; a stale
  `expectedProgressRevision` rejects the mutation. Both return
  `stale_artifact_revision` with recovery guidance. A concurrent write race is
  reported as `concurrent_update_conflict`.
- **Idempotency**: repeating a command for the status a task already has returns
  `unchanged: true` without writing or bumping the progress revision.
- **Provenance**: CLI transitions are written through the canonical Build store
  with `source: "cli"`; evidence is stored on the task's last status update as
  agent-reported evidence (`lastStatusUpdate.evidence`), never as an
  independently verified result. Blocking records `lastStatusUpdate.blockedReason`
  while the task stays in the established `To do` Kanban column.
- **Archived projects** cannot be mutated (`invalid_transition`).
- **Rate limiting**: the Agent API reuses the bounded fixed-window limiter
  (240 requests/minute per account, or per client IP for failed auth) and
  returns `rate_limited` with `Retry-After`.

## 5. CLI command surface

See `packages/cli/README.md` for the complete command reference, flags, exit
codes and examples. Exit codes: `0` success, `1` usage/request error, `2`
authentication required, `3` conflict/stale/invalid transition/dependency.

## 6. Synchronization

CLI mutations go through `mutateBuildProgressRow`, the same canonical Build
store consumed by the browser. They update the `task_artifacts` row and bump
`progressRevision`, so the Kanban Board and Build Canvas observe the same task
ids and status without a manual reload. No separate task database or status
authority exists.

How the browser observes CLI progress:

- The Build workspace (`TaskWorkspacePage`) opens `useProjectQuery` with
  `liveProgress: true`. That adds `refetchInterval = BUILD_PROGRESS_SYNC_INTERVAL_MS`
  (2000 ms) and `refetchIntervalInBackground: false`, so polling pauses in a
  hidden tab.
- A refreshed project record with a new `taskWorkspaceState.updatedAt` is
  applied to the task store, which updates the Kanban Board, Build Map and
  progress counts from the same canonical `task_artifacts` row.
- While the browser holds unsaved local Build edits (`dirty` or `saving`), an
  external refresh is deferred by `shouldDeferExternalWorkspaceSync` so a CLI
  update can never overwrite pending local work. Once the save settles, the
  next refresh applies normally.
- Progress mutations only touch progress/layout-compatible fields; they never
  bump `planRevision` or invalidate Spec/AC/Design revisions.
- When a tab reconnects or becomes active again, the next poll restores the
  canonical current progress.

## 7. Implement with AI handoff

`src/features/project-handoff/domain/cli-capabilities.ts` is the single
maintained CLI capability contract used by both the handoff prompt and the
"Implement with AI" dialog: package name, CLI/API versions, Node requirement,
command list, task mutation flags, exit codes, distribution state and
documentation link. `tests/unit/s05-agent-handoff.test.tsx` checks it against
`packages/cli/package.json` and the CLI's own help output.

`buildImplementationPrompt` generates the project-specific prompt from actual
project data:

- project name, stable project id and the real API endpoint;
- accepted artifact revisions captured at handoff time (Spec, AC, Design, Build
  plan, progress);
- the mandatory preflight sequence (inspect repository, Node version, package
  manager, CLI presence, install, `doctor`, `whoami`, `login` wait, `init`,
  `project info`, begin);
- canonical artifact retrieval commands, the dependency-aware task workflow
  (`tasks next` → `start` → implement → verify → `review` → `complete` or
  `block`), the review policy, revision preconditions, recovery guidance and
  exit codes.

The prompt never contains tokens or credentials. It reflects distribution
truth: while `CLI_DISTRIBUTION.published` is false it instructs the local
tarball install and never advertises `npm install -g @specenter/cli`.

The dialog presents the Project name, the copyable CLI setup command (with a
muted unpublished note while applicable), the agent instructions, a link to the
"Connect your coding agent" help article
(`/help/connect-your-coding-agent`) and a Copy prompt action.

## 8. Revision integrity for agents

- `tasks next`, `tasks list`, `tasks start`/`review`/`complete` expose
  `planRevision` and `progressRevision`; mutations accept them as
  `--expected-plan-revision` / `--expected-progress-revision`.
- A replaced plan fails with `stale_artifact_revision` even when the requested
  status was already reached, so an agent cannot silently continue against an
  incompatible plan.
- A concurrent browser write while a CLI mutation runs is surfaced as
  `concurrent_update_conflict` or `stale_artifact_revision` with recovery
  guidance; the prompt tells the agent to refresh via `tasks next` and re-check
  the task.
- If the accepted Spec, AC, Design or Build plan revisions changed since the
  handoff prompt was generated, the prompt instructs the agent to re-read the
  affected artifacts and re-check the current task before continuing.
