# @specenter/cli

Command-line client for Specenter. It retrieves canonical planning artifacts
(Spec, Acceptance Criteria, Design, Build) and runs the dependency-aware task
lifecycle from a coding agent against the Specenter Agent API.

## Requirements

- Node.js **22 or newer** (verified on Node 24 LTS).
- Windows, macOS, or Linux.
- A Specenter instance (default `http://localhost:3000`; override with
  `SPECENTER_API_URL` or `--api`).
- No database credentials are needed or accepted.

## Installation

### Local tarball (verified distribution path)

The package is not published to the npm registry yet. Build and install the
package tarball:

```sh
cd packages/cli
node scripts/build.mjs
npm pack                         # produces specenter-cli-0.1.0.tgz

npm install -g ./specenter-cli-0.1.0.tgz
specenter --version
```

### Registry (pending release authorization)

Once the `@specenter` npm scope ownership, registry credentials and explicit
release authorization are confirmed:

```sh
npm install -g @specenter/cli
```

The package name `@specenter/cli` was checked against the public registry and
is not currently published. Do not assume the registry command works until a
release has been published and verified.

## Quick start

```sh
specenter login                        # browser approval via a device code
specenter init --project <project-id>  # bind this repository (non-secret config)
specenter doctor                       # runtime, credentials, binding, API reachability
specenter status                       # project summary + next eligible task
```

### Authentication

`specenter login` uses a browser-based device authorization flow (Better Auth):

1. The CLI requests a short-lived device code and prints a verification URL and
   a user code.
2. You sign in to Specenter, open `/device`, and approve the code.
3. The server issues a revocable session token to the CLI.

The token is bound to the authenticated account, expires with the session,
and never inherits administrator privileges. `specenter logout` revokes the
session server-side and removes local credentials.

Credentials are stored outside the repository:

| Platform | Location                                                                 |
| -------- | ------------------------------------------------------------------------ |
| Windows  | `%APPDATA%\specenter\credentials.json`                                   |
| macOS    | `~/Library/Application Support/specenter/credentials.json`               |
| Linux    | `$XDG_CONFIG_HOME/specenter/credentials.json` (or `~/.config/specenter`) |

Set `SPECENTER_CONFIG_DIR` to override the directory. Files are written with
owner-only permissions where supported. Secrets never appear in project files
or logs.

### Project binding

`specenter init --project <project-id>` writes a repository-local
`specenter.json` containing only the project id, API URL and API version. It
verifies the project exists and belongs to the signed-in account before
writing.

```json
{
  "projectId": "proj_…",
  "apiUrl": "https://your-specenter.example",
  "apiVersion": "v1"
}
```

Every project command verifies this binding. Passing `--project <other>` in a
bound repository is rejected with `invalid_project_binding`.

## Commands

```
specenter login                              Sign in with browser approval
specenter logout                             Revoke token and clear credentials
specenter whoami [--json]                    Show the authenticated account
specenter doctor [--json]                    Diagnostics
specenter init --project <id> [--api url]    Bind the repository
specenter project info [--json]              Project stage and artifacts
specenter status [--json]                    Summary + next eligible task
specenter spec get [--json]                  Accepted Spec
specenter ac get [--json]                    Accepted Acceptance Criteria
specenter design list [--json]               Accepted screens
specenter design get <screen-id> [--json]    One screen HTML
specenter tasks list [--json]                Tasks + plan/progress revisions
specenter tasks get <task-id> [--json]       Task detail, dependencies, verify
specenter tasks next [--json]                Next dependency-eligible task
specenter tasks start <task-id>              Mark In progress
specenter tasks review <task-id>             Submit In review
specenter tasks complete <task-id>           Mark Done
specenter tasks block <task-id> --reason "…" Return to Not started
```

All commands are non-interactive except `login`. Every command supports
`--json` for machine-readable output.

### Task mutation options

| Option                             | Meaning                                                                                                                                             |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--evidence "<text>"`              | Agent-reported implementation/verification evidence, stored on the task with `source: "cli"`. It is self-reported, not an independent verification. |
| `--expected-progress-revision <r>` | Reject with `stale_artifact_revision` if Build progress moved.                                                                                      |
| `--expected-plan-revision <r>`     | Reject with `stale_artifact_revision` if the task plan was replaced.                                                                                |

Use the plan and progress revisions returned by `tasks next` / `tasks list`
when calling `start`, `review`, `complete`, and `block`. Repeated identical
mutations are idempotent (`"unchanged": true`).

## Exit codes

| Code | Meaning                                                          |
| ---- | ---------------------------------------------------------------- |
| `0`  | Success                                                          |
| `1`  | Usage or request error (including `invalid_project_binding`)     |
| `2`  | Authentication required (`specenter login`)                      |
| `3`  | Conflict/stale revision, invalid transition, or unmet dependency |

Errors include a stable code and (when available) an actionable `hint`.

## Agent API

The CLI talks to a versioned Agent API at `/api/agent/v1/*` with
`Authorization: Bearer <session-token>`. Stable error codes:
`authentication_required`, `access_denied`, `project_not_found`,
`invalid_project_binding`, `task_not_found`, `dependency_not_satisfied`,
`invalid_transition`, `stale_artifact_revision`, `concurrent_update_conflict`,
`api_version_incompatible`, `invalid_request`, `rate_limited`, `unavailable`.

The server enforces project ownership, dependency eligibility, allowed
transitions, plan/progress revision preconditions, idempotency and a
per-account rate limit.

## Release workflow

1. `cd packages/cli && node scripts/build.mjs` — compiles `src/*.ts` to
   `dist/*.js` with the workspace TypeScript compiler (zero runtime
   dependencies).
2. `node dist/cli.js --version` and `node scripts/build.mjs` checks.
3. `npm pack` — verify the tarball contains `package.json`, `README.md`, and
   `dist/`.
4. Install the tarball into an isolated temporary prefix and run
   `specenter --version`, `specenter --help`, and `specenter doctor`.
5. Publish with `npm publish --access public` only after npm scope ownership,
   credentials and release authorization are confirmed. Update this README's
   distribution status when that happens.
