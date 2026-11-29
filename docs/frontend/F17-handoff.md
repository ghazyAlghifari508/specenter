# F17 — Implement with AI & Export Project handoff

Status: implemented; automated type, lint, format, unit, ZIP, clipboard, and build checks pass. Browser/device QA remains F26.

## Routes and shared layout

- `/projects/$projectId/implement` → `ImplementPage` (`src/features/project-handoff/components/implement-page.tsx`).
- `/projects/$projectId/export` → `ExportPage` (`src/features/project-export/components/export-page.tsx`).
- `/projects/$projectId/tasks?view=kanban` is the validated Open Kanban destination.
- Shared `ProjectHandoffTopbar` (`src/components/layout/project-handoff/project-handoff-topbar.tsx`): 52px, Specenter / actual project name, Back to workspace. No public navigation, footer, rail, artifact tabs, or dashboards.
- Back to workspace preserves the F16 persisted task view; direct navigation still returns to the same project's Tasks route.

## FigCraft coverage

Source page: `08 · Implement & Export`, page ID `44903`; 14 Light + 14 Dark top-level frames.

| Frame                               | Light |  Dark |
| ----------------------------------- | ----: | ----: |
| Initial Setup                       | 44904 | 63616 |
| Returning User                      | 44954 | 63666 |
| Project Access Confirmed            | 45002 | 63714 |
| Expanded Project Prompt             | 45049 | 63761 |
| CLI Setup States & Handoff Feedback | 45085 | 63797 |
| Tablet Implement                    | 45348 | 64058 |
| Mobile Implement                    | 45393 | 64103 |
| All Artifacts Selected              | 45120 | 63831 |
| Selected Artifacts                  | 45168 | 63879 |
| Single Markdown                     | 45216 | 63927 |
| File Content Preview                | 45264 | 63975 |
| Export Ready                        | 45294 | 64004 |
| Export Validation & Recovery        | 45312 | 64022 |
| Mobile Export                       | 45418 | 64128 |

Reusable references: 44859 component sheet; 44863 Project Context Summary; 44873 CLI Setup Snippet; 44879 Simplified Package Tree; 44887 Project Prompt Card; 44897 Open Kanban Bar. Connection feedback nodes: 45087 setup copied, 45091 awaiting authorization, 45097 authorization failed, 45103 expired, 45109 project mismatch, 45115 prompt copied. Export validation nodes: 45314 unavailable, 45320 no selection, 45324 unsaved changes, 45330 pending proposal, 45336 preparing, 45342 preparation failed. Source inconsistencies resolved: one canonical prompt for collapsed/expanded; one selected artifact forces direct Markdown despite the Selected Artifacts format artboard; no invented CLI commands.

## Readiness and context

- `getImplementationReadiness` from F16 is reused unchanged for real project handoff; Implement page additionally blocks archived projects.
- Readiness requires project identity, confirmed discovery, selected stack, committed PRD, committed AC, non-empty valid task graph, and resolved review metadata. It never requires Done progress.
- Task count and progress use `taskWorkspaceState.tasks` and `computeImplementationProgress`; pending proposals are excluded.
- Implement page shows actual PRD/AC availability and committed task count. Missing prerequisites produce explicit reasons plus Return to workspace; Export remains reachable when any artifact exists.
- Export availability is independent of implementation readiness. Partial projects export available PRD/AC even when Tasks are missing.
- Returning-user policy: localStorage key `specenter.implementation-handoff-opened.v1` records first/last opening per project. Returning users see setup collapsed and progress resume text; opening does not imply CLI authorization.

## Implementation prompt and setup

- `buildImplementationPrompt(projectName)` is deterministic, project-level, and uses actual project name. It tells the coding agent to use the configured CLI if available, otherwise exported planning files; follow dependency order, inspect statuses, avoid completed work, verify acceptance criteria, never mark failed verification done, and sync through CLI only when available.
- The prompt contains no invented shell commands, credentials, repository URLs, model choices, per-task prompts, or fabricated artifact retrieval claims.
- `buildCliSetupInstructions(projectName)` implements the four conceptual steps plus a concise prototype clarification. It contains no npm/npx/login/connect/pull/task-update examples, tokens, or terminal output.
- Collapsed preview and expanded prompt use the same canonical string. Copy prompt always copies the complete string. Copy setup copies the full setup text.
- Clipboard uses `copyText` (`src/lib/clipboard.ts`): Clipboard API first, DOM textarea/execCommand fallback second, and real failure otherwise. Success toast appears only after a successful copy.
- Implementation page has initial setup, returning setup collapsed by default, explicit Show/Hide setup, verified-access confirmation, and one-step Open Kanban. Opening Kanban does not alter status or connection state.

## Simulated CLI connection

- `MockCliConnectionState = not-connected | awaiting-authorization | authorized | authorization-failed | expired | project-mismatch`.
- `createMockCliConnectionService` is a deterministic local provider with outcomes `pending | authorized | failed | expired | mismatch | unavailable`; it never opens a network connection.
- Default product UI uses the honest `unavailable` outcome, which resolves to authorization failed with an explanation. Tests can inject authorized/pending/failure/expiry/mismatch outcomes.
- States are persisted per project in localStorage `specenter.mock-cli-connection.v1`; no credentials or tokens are stored. This state is separate from the Specenter web session.
- Check status uses an operation identity and project identity, prevents overlapping checks, ignores stale results, and writes confirmation only for the requested project. Route keying and unmount cleanup invalidate project switches.
- Retry setup reopens setup and clears the simulated failure state without touching project data or web login. Reconnect re-runs the project-scoped mock check; prior accepted progress remains. Project mismatch resets only the simulated connection and never switches or modifies the other project.
- F16 task `cli.status === 'failed'` seeds an expired simulated state on direct navigation. No real expiry/token claim is made.
- Setup/prompt copy does not authorize a workspace; confirmation only follows an explicit successful mock result.

## Export inventory and selection

- Exactly three artifacts: PRD (`prd.md`), Acceptance Criteria (`acceptance-criteria.md`), Tasks (`tasks.md`).
- Availability uses committed `prdWorkspaceState.document`, `acWorkspaceState.criteria`, and valid `taskWorkspaceState.tasks`. Invalid task dependency graphs make Tasks unavailable rather than producing a fake order.
- Available artifacts are selected by default; unavailable artifacts cannot be selected and provide a reason. Partial projects remain exportable.
- Selection supports zero/one/multiple artifacts. Exactly one selected artifact forces effective Single Markdown; multiple artifacts can use ZIP or combined Markdown. Returning to multiple restores the last requested multi-artifact format or ZIP default.
- Selection and requested format are persisted per project in sessionStorage `specenter.export-preference.v1`, so recovery navigation back to Export preserves configuration.
- Empty selection disables download and shows the source-supported no-artifact message. No zero-entry ZIP or empty combined Markdown is created.

## Serialization and snapshot

- `buildExportManifest` is the lightweight derived manifest: effective format, sanitized filename, package paths/names, file count, and artifact revisions. Package preview and file count use this manifest.
- `buildExportSnapshot` creates one immutable snapshot from the selected committed project artifacts. It never writes project data or fetches artifacts at different times.
- PRD reuses the F14 `serializePrdJsonToMarkdown` serializer on `prdWorkspaceState.document.content`; raw Tiptap JSON or editor DOM is never exported.
- AC reuses the F15 `serializeAcToMarkdown` serializer over all committed criteria and feature hierarchy; stable display IDs, Given/When/Then, And conditions, source references, and unresolved links are retained.
- Tasks Markdown is deterministic: project title, recommended dependency order, stable internal/display IDs, phase, title, objective, scope, prerequisites, PRD/AC/feature references, verification, status, last update provenance, and review warnings. Invalid graphs explicitly say dependency repair is required and omit a fake recommended order.
- Single Markdown combines only selected artifacts under Project Plan / PRD / Acceptance Criteria / Implementation Tasks sections in stable order.
- Filenames use a sanitized lowercase slug with fallback, reserved Windows device-name handling, no path separators/traversal, and 64-character cap. ZIP root is `slug/`; package is `slug-plan.zip`; combined file is `slug-plan.md`; direct files are `slug-prd.md`, `slug-acceptance-criteria.md`, `slug-tasks.md`.
- ZIP generation uses `fflate` 0.8.3 (MIT), verified from the registry, with UTF-8 `strToU8` entries and `zipSync`. Compression code is scoped to the export module/route and is not imported by Implement with AI.

## Preview, download, recovery

- Package Preview derives tree rows from the manifest only; no hardcoded three-file tree. Clicking a file opens the read-only preview without downloading.
- File Content Preview shows actual snapshot files and count, keyboard-selectable sidebar/mobile selector, exact generated Markdown in a safe `<pre>`, Copy Markdown, and Edit in workspace. Combined files use an explicit source-workspace selector. It is not editable and does not execute HTML/Markdown.
- Markdown downloads use a UTF-8 `Blob`, temporary object URL, anchor click, and object URL revocation. ZIP downloads use actual fflate bytes as `application/zip`. Download again reuses the prepared snapshot/bytes and does not re-serialize newer project data.
- Preparation has Preparing files / Cancel; operation IDs invalidate cancelled or stale results. Failures show Couldn't prepare your export with preserved selection and Try again. Export Ready appears only after bytes/content were successfully produced and the browser download was triggered; wording does not promise filesystem persistence.
- Unsaved task changes are detected from the F16 store. Save & continue awaits the real task save and builds a fresh snapshot; normal download uses the last saved project state and the warning explicitly says unsaved work is excluded. Failed saves preserve drafts, selection, and last committed data.
- Pending AI proposals are detected in PRD/AC/Task state, shown as excluded from export, and never automatically applied. Review changes opens the applicable source workspace; committed content remains exportable.
- Artifact availability changes, no selection, preparation failure, and stale asynchronous results are explicit states. Project switching uses route keying; source revisions are captured in the manifest.

## Responsive, theme, accessibility

- Implement max content width 840px; Export max 920px with 340px preview; File Preview uses a 260px desktop sidebar and mobile selector.
- Topbar is 52px; layouts stack naturally on tablet/mobile, long names wrap/truncate, and mobile maintains format selection/download controls.
- Existing light/dark semantic tokens only; no second theme store. Theme changes preserve selection/prepared state and do not regenerate files.
- Semantic headings, native checkboxes/selects, labelled file navigation, visible disabled states, focus styles, and reduced-motion-compatible shared primitives are used. No decorative dots or three-dot menus.

## Verification

- `pnpm typecheck` — clean.
- `pnpm lint` — clean.
- `pnpm format:check` — clean.
- `pnpm test` — 35 test files, 196 tests passed, including F17 handoff/export/ZIP/clipboard tests.
- `pnpm build` — client, SSR, and Nitro build pass; dedicated implement/export chunks are emitted.
- Actual ZIP tests unpack produced bytes with fflate and compare entry paths/content. Markdown Blob tests verify exact text content. Clipboard tests verify API success, fallback success, and failure.

## Limits / F26 browser cases

- Real clipboard permission prompts, browser download completion, object URL behavior, Download again, mobile downloads, prompt expansion, preview navigation, Save & continue recovery, Back to workspace, Open Kanban, theme switching, long text wrapping, and keyboard QA remain browser cases for F26.
- Real CLI installation, authentication, workspace binding, tokens, synchronization, external agents, code generation, deployment, billing, cloud export storage, and durable jobs remain deferred.
- PRD/AC editor drafts outside the shared task store are not globally inspectable from Export; the UI warns only where the existing shared persistence state is accessible and otherwise relies on committed project records.
- Mock CLI confirmation is always labeled simulated and is not evidence of a real CLI workspace.
- No pixel-perfect parity, file-size/latency, or maximum ZIP-size claim is made.
