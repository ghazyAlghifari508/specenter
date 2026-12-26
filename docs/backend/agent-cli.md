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
ids and status after their next query refresh (< 2s polling interval in the
Build workspace). No separate task database or status authority exists.
