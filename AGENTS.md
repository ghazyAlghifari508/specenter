# AGENTS.md

Engineering contract for AI coding agents working on Specenter. Read this file before changing code.

`MUST` is non-negotiable. `SHOULD` is the default unless a concrete technical reason justifies otherwise. `MAY` is optional.

If an explicit user instruction conflicts with this file, follow the user and report the deviation. If the code conflicts with this file, inspect the implementation first; update this file only when the underlying invariant genuinely changed.

## 1. Product and Current Implementation Boundary

Specenter is a greenfield-only, AI-assisted software planning product. Its artifacts are one connected chain, not unrelated pages:

```text
Discovery -> Tech Stack -> Scope / Feature Canvas -> Spec / PRD
          -> Acceptance Criteria -> Design -> Build / Tasks -> Implementation / Export
```

These artifacts live on one project record and reference each other. Changing one may invalidate downstream approvals, revisions, or exports.

Current boundary (verify it before making claims):

- The running application is a frontend prototype with an SSR shell and client-side services. Domain operations go through typed service interfaces in `src/services/` and mock implementations in `src/services/mock/`.
- Persistence is browser `localStorage` under versioned keys such as `specenter.mock-session.v1`, `specenter.mock-projects.v2`, `specenter.mock-account-subscriptions.v1`, and `specenter.mock-admin.v1`.
- There is no application HTTP API, database read/write, live AI request, Better Auth session, or Midtrans payment in the running product. `src/server/*`, `src/db/*`, and `worker/` are deferred server-only boundaries. The `*-generation` services under `src/services/mock/` derive content from planning context; they do not call a model.
- Server-only modules MUST keep `@tanstack/react-start/server-only`. Client code MUST NOT import `src/server/*`, `src/db/*`, or `worker/*`; `vite.config.ts` `importProtection` enforces this and will fail the build.
- A mock is not a live service. A UI loading state is not an AI generation. A button click is not a save. Do not describe or implement any of them as if they were real.

## 2. Engineering Stance

- **Correctness over superficial completion.** A feature is not done because its screen renders. Its real contract, error paths, and persistence must work.
- **The smallest correct model wins.** Prefer boring, local, maintainable code over an impressive abstraction. Do not add layers for hypothetical requirements.
- **Preserve working behavior.** A change MUST NOT break flows outside its intended scope, including archived projects, legacy records, and non-UI projects.
- **Evidence over assumptions.** Inspect the implementation and run the relevant check before claiming behavior. Do not infer a root cause from a screenshot or a filename.
- **No fake product behavior.** Do not ship hardcoded answers, simulated success, placeholder data, or invented progress as real system behavior.
- **No speculative scope expansion.** Do not add features, dashboards, settings, badges, or onboarding steps because they seem useful. Implement the requested contract.

## 3. Repository Map

| Path                                          | Responsibility                                                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/routes/`                                 | TanStack Start file-based routes. Keep routes as declarations, guards, and composition. Route tree is generated in `src/routeTree.gen.ts`; never edit it manually. |
| `src/features/<domain>/`                      | Feature-owned UI, domain logic, hooks, content, editors, and canvases. Domain logic belongs in `domain/`, not inside visual components.                            |
| `src/schemas/`                                | Canonical Zod contracts shared across features: projects, PRD, AC, design, tasks, auth/onboarding, account.                                                        |
| `src/services/`                               | Typed service interfaces, request/response contracts, result unions, and typed errors.                                                                             |
| `src/services/mock/`                          | The current client-side implementations, fixtures, localStorage stores, and generation services.                                                                   |
| `src/stores/`                                 | Global Zustand state. Currently the mock session/onboarding store. Do not add a second global store for feature-local state.                                       |
| `src/lib/`                                    | Shared framework-agnostic helpers: theme, env parsing, clipboard, download, formatting, monitoring.                                                                |
| `src/components/ui/`                          | Shared design-system primitives. Reuse them before creating new controls.                                                                                          |
| `src/components/shared/`, `layout/`, `brand/` | App-wide shells, brand surfaces, and shared visual utilities.                                                                                                      |
| `src/server/`, `src/db/`, `worker/`           | Deferred server boundaries. Server-only; never import from client code.                                                                                            |
| `tests/unit/`                                 | Vitest domain and React UI tests. UI files opt in with `// @vitest-environment jsdom`.                                                                             |
| `tests/e2e/`                                  | Playwright browser flows and localStorage fixtures.                                                                                                                |
| `docs/`                                       | Architecture, design-system, and historical phase handoff documents. Current behavior is defined by code and tests; phase handoffs are not a live specification.   |

## 4. Architecture and Data Flow

The established flow is:

```text
Route / feature component -> feature hook -> typed service -> mock implementation -> localStorage
```

- TanStack Query owns server-style state, caching, invalidation, and mutation results. Reuse canonical query keys such as `projectQueryKeys`; do not create parallel cache keys for the same record.
- Zustand owns only cross-route client session/onboarding state. Workspace selection, dialogs, drafts, and canvas viewport state stay local unless they are part of a persisted canonical artifact.
- Every mutable state has one owner. Derive values from canonical state instead of duplicating them across stores, hooks, and components.
- Before creating a helper, component, service, or state container, search for an existing one and extend it. Do not add a second state library, duplicate service layer, adapter chain, or generic framework for one use case.
- Components MUST NOT invent new persistence. Use the owning service or store. Existing low-level browser-storage helpers for theme, export preference, pending idea, and mock CLI connection are exceptions, not a pattern to copy.
- Service methods MUST validate ownership and target identity (`ownerId`, `accountId`, `projectId`). Hiding a route or button is not authorization.
- A mutation that changes a project MUST return the canonical updated record and keep derived preview fields coherent. Do not update a React cache with a locally fabricated record that the service did not persist.
- Keep UI rendering, domain rules, validation, persistence, and async orchestration separated. Do not put a complex domain mutation inside a visual component.
- Split a file when it has multiple unrelated responsibilities or when doing so materially improves comprehension, testing, or change safety. Do not enforce an arbitrary line-count ceiling or split cohesive logic into tiny files.
- Server/client boundaries are not suggestions. Keep database, auth, AI, payment, and logging imports out of client bundles.

## 5. TypeScript: Strict, No Bypass

The repository runs `tsc --noEmit` with `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`, and `noUnusedParameters`. Oxlint additionally treats `typescript/no-explicit-any` as an error.

MUST NOT:

- Use `any`, `as any`, `as unknown as SomeType`, or `as never` to silence the compiler.
- Use `// @ts-ignore` or `// @ts-nocheck`.
- Cast unvalidated JSON, model output, `postMessage` data, localStorage data, or external payloads directly to a domain type.
- Replace a specific contract with `Record<string, unknown>` or a generic bag because the real type is inconvenient.
- Add non-null assertions (`!`) merely to silence a possibly undefined value.
- Loosen compiler settings, disable a lint rule, or add blanket ignore directives to make a change compile.
- Treat a green typecheck as proof that runtime data is valid.

Legitimate exceptions:

- `unknown` is allowed and expected at untrusted boundaries. Parse it with the existing Zod schema and narrow only after success.
- A single narrowly scoped assertion MAY be used when a runtime guarantee genuinely cannot be expressed in the type system. Explain the boundary and the guarantee next to it; do not turn it into a double cast.
- `@ts-expect-error` is allowed only in deliberate negative type tests where the TypeScript error is the behavior under test. Include the reason.

Required practices:

- Prefer inference from existing schemas and service types. Reuse `z.infer`, discriminated unions, exhaustive narrowing, and existing domain contracts.
- Validate at boundaries:

```ts
const parsed = Schema.safeParse(input)
if (!parsed.success) {
  return handleInvalidInput(parsed.error)
}
const value = parsed.data
```

- Type checking must establish confidence in the data contract, not only produce a green compiler result.

## 6. Testing Contract (Highest Priority)

Every retained test MUST protect a meaningful, externally observable contract. If you cannot name what a consumer loses when the test regresses, do not add it.

Valid contracts include observable user behavior, data transformation, runtime validation, state transitions, error mapping, ownership, persistence, async lifecycle, revision integrity, and export format compatibility.

### Forbidden test manipulation

Agents MUST NOT:

1. Delete a legitimate failing test to make the suite pass.
2. Mark a failing test `.skip`, `.todo`, or `.only` to conceal a failure.
3. Remove or weaken critical assertions without replacing the behavioral coverage.
4. Weaken an assertion solely to match broken production behavior.
5. Change fixtures to avoid triggering a legitimate bug.
6. Mock away the exact behavior the test is supposed to validate.
7. Increase timeouts to hide an unresolved race.
8. Change runner configuration to exclude a failing test.
9. Disable or bypass a CI check to obtain a green build.
10. Replace an integration contract with a trivial existence assertion.
11. Claim success from mocked function calls when the contract requires persistence or user-visible state.

These are not evidence of a complex behavior on their own:

```ts
expect(true).toBe(true)
expect(result).toBeDefined()
expect(output.length).toBeGreaterThan(0)
expect(() => operation()).not.toThrow()
```

They MAY support a test, but MUST NOT be its only meaningful assertion.

### Test the real contract

- Regression tests MUST reproduce the meaningful failure path and assert the corrected observable result. For a project save, verify `getProject` returns the persisted value. For a Design deletion, verify the canonical HTML no longer contains the deleted element and that the deletion survives reload. Do not merely verify that a function was called or an element became hidden.
- Negative cases MUST cover the boundaries that can corrupt data: invalid input, missing project, stale revision, duplicate request, failed save, cancellation, cross-project access, archived project, and unavailable storage.
- Test the business contract, not implementation text. Do NOT read a production source file and assert that a string, import, or function name appears in it:

```ts
expect(source).toContain('handleSave') // forbidden
```

Repository searches are for investigation and cleanup, not behavioral tests. Enforce structural invariants with types, lint, or a runtime probe instead.

- Do not test incidental styling, exact Tailwind class lists, or generated copy unless that exact output is a downstream contract. Prefer semantic DOM state, labels, roles, persisted records, and exported content.
- A type-level guarantee belongs in a type test or the compiler, not a runtime placeholder.

### Test isolation and scope

- Unit tests live in `tests/unit/`; E2E tests live in `tests/e2e/`. Do not create a second testing convention.
- UI tests opt into jsdom at the top of the file. Reset `localStorage`, mock project libraries, stores, globals, timers, and spies in `beforeEach`/`afterEach`. `useMockSessionStore.getState().resetForTests(...)`, `clearMockProjectLibrary()`, `vi.restoreAllMocks()`, and `vi.unstubAllGlobals()` are the established reset points.
- Tests MUST be safe in the full suite, not just alone. No test-order dependencies and no long-lived global mutation that leaks into later files.
- Do not inflate coverage with duplicate rows proving the same branch. A few strong contract tests beat many shallow assertions. Do not require a new test for a trivial low-risk change unless it protects a real failure mode.
- When behavior changes intentionally, update existing assertions to the new contract. Never re-pin a broken behavior just to keep a test green.

## 7. Test and Configuration Sabotage

Changing tooling to suppress a failure is a production incident disguised as progress.

Protected files include `tsconfig.json`, `.oxlintrc.json`, `.oxfmtrc.json`, `vitest.config.ts`, `playwright.config.ts`, `vite.config.ts`, `package.json`, and `.github/workflows/ci.yml`.

A change to any protected file MUST have a concrete technical reason, preserve correct behavior and coverage, and be reported. Never:

- Turn off `strict`, `noUncheckedIndexedAccess`, or `no-explicit-any`.
- Exclude failing source or test files from typecheck, lint, format, Vitest, or Playwright.
- Disable a lint rule instead of correcting the code.
- Lower a quality gate or disable a CI job.
- Increase a global timeout without investigating the underlying race.
- Replace application code with a config workaround.

A configuration change is never a substitute for fixing the actual defect.

## 8. Planning Artifact and Data Integrity

- A project's canonical sources live on `ProjectRecord` and its artifact workspaces (initial planning drafts and committed Spec, AC, Design, and Build artifacts), not in previews, skeleton frames, in-flight operations, or local component state.
- `mainPreview`, `acceptancePreview`, and `taskGraphPreview` are derived summaries. They MUST NOT become an independent source of truth. Update them through the service path that owns the canonical artifact.
- Initial planning follows `planningStage` (`idea`, `discovery`, `tech-stack`, `features`, `workspace`). A committed Spec is `workspace`; `hasCommittedPrd` then locks initial planning. Do not reopen or bypass that lock.
- Artifact availability is derived from committed artifacts only (`resolveArtifactAvailability`). A generated preview, empty initialized workspace, or active generation does not unlock downstream routes.
- Design requires a committed Spec and committed Acceptance Criteria. Tasks require AC plus committed Design, Design being not-applicable, or a legitimate legacy task plan. Do not fabricate a missing upstream artifact to unlock a screen.
- Preserve referential fields: feature/subfeature ids, source requirement ids, source criterion ids, design references, and prerequisite task ids. Do not delete them to simplify a component.
- Preserve revision identity and stale-write behavior:
  - PRD: `documentRevision`, `meaningfulRevision`, `sourceDiscoveryRevision`, `sourceStackRevision`, `sourceFeatureRevision`.
  - AC: workspace `revision` and source PRD revisions.
  - Design: `versionId` and `sourceReferences`.
  - Tasks: `planRevision`, `progressRevision`, and source artifact revisions.
  - Project-level stale guards: `updatedAt`, `expectedUpdatedAt`, or the contract's equivalent.
- A stale operation MUST be rejected or marked `outdated`; never silently overwrite newer content. A newer response MUST NOT replace newer persisted data.
- Keep lifecycle states distinct: draft, generated preview, pending proposal, committed artifact, outdated artifact, and completed implementation task. A generated skeleton is not a committed artifact; an assistant proposal is not an applied change; a planning reference is not proof of implementation.
- An AI/assistant edit is a proposal until explicitly applied. Proposal statuses are `ready`, `outdated`, `applying`, `applied`, `discarded`, and `apply-failed`. Only a `ready` proposal whose base revision still matches may apply. Applying a proposal archives a checkpoint and advances the revision; it must not mutate unrelated artifacts.
- Report a save only after the owning service write succeeds. A successful click, toast, or local state update is not persistence.
- Design layout and Design content are distinct. `updateDesignLayout` may change position, device, and canvas viewport/selection only. It MUST NOT rewrite screen HTML, identity, criteria links, or content version. `updateDesignContent` requires a matching `baseVersionId` and advances `versionId`.
- Export reads committed artifacts and must not mutate them. Exported content must match the stored revisions; unsaved drafts are not part of the package. Do not export an invalid task dependency graph.
- Do not fabricate history, versions, timestamps, or restored-from links. History entries must describe what actually happened.

## 9. Async, React, and Generation Correctness

- Each generation operation belongs to one `projectId` and one target (`prd`, `ac`, `design`, `tasks`). It carries an `operationId`, an `AbortSignal`, and a status. Changing a tab, route, or selected artifact MUST NOT retarget it.
- After every await, re-check operation identity and abort state before saving or updating UI. Late results from a cancelled or replaced operation MUST be ignored.
- Do not start a duplicate generation while one is active for the same target. Use the generation manager's existing guard and recovery behavior rather than a component-local boolean.
- A generation is complete only after its canonical save succeeds. A generated result in memory is not a committed artifact. If saving fails, surface the failure and preserve the previous persisted state.
- Progress MUST come from actual generation events. Do not fabricate percentages, stages, or completion. If only a promise exists, show an honest pending state.
- Cancellation must leave the app in a coherent state: no phantom progress, no partially saved artifact, no success toast.
- Do not claim a capability that the current mock or service contract does not support.
- Prefer the repository's cancellation mechanism (`AbortSignal`, `waitWithAbort`) over arbitrary `setTimeout` delays. Timeouts MUST NOT be used to hide races or order-dependent bugs.
- React effects synchronize with external systems or genuine lifecycle needs. Do not use effects to continuously copy one state value into another.
- Protect against stale closures, out-of-order responses, updates after unmount, cross-project cache contamination, infinite retry loops, and repeated requests caused by remounting.
- Do not add background polling, retry loops, or per-frame state synchronization without a real contract that needs them. Clean up every listener, observer, worker, timer, and iframe subscription.
- Performance: do not reload Design frames on selection, pan, or zoom; do not recompute expensive feature/task graph layout on every render; do not remount the canvas unnecessarily; keep ELK layout work in its worker. Avoid heavy continuous animations. Do not add memoization everywhere without a measurable or obvious reason.
- Preserve optimistic updates and their rollback/error handling where they exist. Do not let a background refresh overwrite a newer local mutation.

## 10. Security and Trust Boundaries

- Only `VITE_*` values are client-safe. Parse them with `src/lib/env.ts`. Never bundle `DATABASE_URL`, `BETTER_AUTH_SECRET`, AI keys, Midtrans server keys, or other server secrets into client code.
- Never commit secrets, log tokens, or weaken authentication to make a test easier. The mock session and mock admin allow-list are prototype fixtures, not production authorization.
- Enforce ownership in services, not only in route guards. A caller must not be able to read or mutate another owner's project, billing record, or admin data by changing an id in a request.
- Generated HTML is untrusted. Render Design documents in the sandboxed frame: display uses `sandbox=""`; editing uses `allow-scripts` only, never `allow-same-origin`. Do not inject generated markup into the application DOM.
- Validate every iframe `postMessage` with the existing Zod schemas and trust checks in `src/features/design/domain/editing-bridge.ts`: source window, session, project, artifact, version, and screen must match. Do not accept a message because its `type` looks familiar.
- Do not add scripts, external resources, navigation, or form submission to a canonical Design document. Editing HTML is a temporary, sanitized copy; the canonical artifact stays clean.
- Validate external or model-generated JSON with schema parsing before using it. A TypeScript annotation is not runtime validation.
- If a task touches billing, usage, or payments, inspect the actual mock billing contracts first. Preserve revision checks, idempotent operation ids, entitlement rules, and payment fulfillment states. Do not hardcode a successful payment or bypass usage limits.

## 11. UI, Design System, and Accessibility

- Reuse `src/components/ui/` primitives and existing feature components. Do not create a second button, dialog, select, field, toast, or menu with slightly different behavior.
- Use the semantic tokens in `src/styles/tokens.css` through Tailwind classes (`bg-surface`, `text-foreground-secondary`, `border-border`, `bg-accent`). Do not hardcode colors when a token exists.
- Preserve the approved design language. Do not redesign a surface, change typography, or add decoration without a requirement. The design-system rules include neutral-first feedback and the zero-dots rule: no decorative status dots, dot pagination, or ellipsis menus.
- Do not add generic UI noise: unnecessary cards, badges, borders, toolbars, modals, sparkle icons, glows, fake progress bars, or "AI assistant" copy. Add a primitive only when it serves a real interaction or information need.
- Every visible control MUST do something. A disabled control needs a real reason. Do not ship demo buttons or fake functionality in a production path.
- Preserve keyboard access, labels, semantic controls, visible focus, text contrast, and reduced-motion preferences. Do not remove focus indicators for appearance.
- Check responsive behavior at the relevant desktop, tablet, and mobile widths. Prevent overlap, clipping, and inaccessible controls.
- UI verification is visual. A unit test that asserts text or DOM presence does not prove layout, hierarchy, or interaction quality.

## 12. Root-Cause Debugging

For a nontrivial defect:

1. State the observable failure.
2. Reproduce it or collect evidence of the actual failure.
3. Trace the data and state flow through the involved boundary.
4. Identify the failing boundary, not just the first symptom.
5. Inspect upstream and downstream consumers.
6. Apply the smallest correct fix at the correct layer.
7. Re-run the original failure path and directly affected regression paths.

Do not skip this for obvious defects, but do not turn a one-line fix into a forensic project.

Prohibited shortcuts:

- Hardcoded values that conceal a data error.
- Empty fallback objects that suppress a failure.
- Arbitrary delays that hide a race.
- Duplicated handlers or new state that masks broken existing state.
- CSS that hides incorrect DOM structure.
- Swallowing exceptions without a meaningful handling path.
- Silent fallback to stale data, or reporting success after a failed operation.
- Inventing a root cause without inspecting code or evidence.

When evidence is incomplete, separate confirmed facts from hypotheses.

## 13. Verification Commands

Inspect `package.json` before relying on a command. The current scripts are:

| Command             | Purpose                                                                       |
| ------------------- | ----------------------------------------------------------------------------- |
| `pnpm dev`          | Start the Vite/TanStack Start dev server on port 3000.                        |
| `pnpm typecheck`    | `tsc --noEmit`.                                                               |
| `pnpm lint`         | Oxlint.                                                                       |
| `pnpm format:check` | Oxfmt check.                                                                  |
| `pnpm format`       | Oxfmt write.                                                                  |
| `pnpm test`         | Run Vitest unit tests once.                                                   |
| `pnpm test:watch`   | Vitest watch mode.                                                            |
| `pnpm test:e2e`     | Playwright; starts the dev server unless one is already running.              |
| `pnpm build`        | Build the client, SSR, and Nitro server output.                               |
| `pnpm check`        | `typecheck` + `lint` + `format:check` + `test`. It does not build or run E2E. |

Verification discipline:

- Start with the narrowest check that covers the changed behavior: a focused unit file (`pnpm exec vitest run tests/unit/<file>.test.ts`), then its callers' tests.
- Run `pnpm check` before completing a substantial change. Run `pnpm build` when the change touches routing, SSR, server/client boundaries, bundling, or generated output.
- Run `pnpm test:e2e` or the relevant browser flow for UI interaction changes when browser tooling is available. Do not run a full suite after every trivial edit; do not claim a full suite you did not run.
- For documentation-only changes, verify the Markdown, referenced paths, commands, whitespace, and diff. Do not claim application regression tests or browser QA for a documentation change.
- If browser tooling is unavailable, state that clearly. Never fabricate visual QA or a passing browser result.

## 14. Scope, Git, and Documentation

- Inspect the working tree before editing. Preserve unrelated user changes; never revert or overwrite work you did not create.
- Stay within the requested scope. Do not turn a narrow fix into a refactor or add a feature to compensate for a perceived gap.
- Do not edit generated files: `src/routeTree.gen.ts`, `.output/`, `.tanstack/`, `.nitro/`, `playwright-report/`, `test-results/`.
- Remove dead code made obsolete by your change. Do not delete unrelated code or preserve an unused implementation for hypothetical reuse.
- Do not commit, push, force-push, or open a pull request unless the user asks. When committing is requested, use clear, atomic commits.
- Documentation is for durable knowledge: architectural constraints, non-obvious invariants, integration boundaries, and decisions that code cannot explain. Do not document every function, variable, or implementation step.
- Do not turn this file or any document into a changelog or session diary. When a documented rule changes, update the affected section instead of appending a contradictory note.

## 15. Honest Completion and Definition of Done

A completion report MUST distinguish:

- Implemented.
- Verified by a specific command or inspection.
- Tested, with the exact scope.
- Not tested.
- Blocked, with the exact failing operation and evidence.
- Known limitations.

- Do not claim tests passed when they were not run. Do not claim browser QA passed without inspecting a browser. Do not claim persistence works without reading it back. Do not claim a mock is a live service or a UI shell is a finished feature.
- For a blocker, name the exact failing operation, the observed error, what you tried, and which parts are confirmed facts versus hypotheses. Finish unaffected work instead of inventing a new phase.

A change is done when:

- The requested behavior is implemented and reachable.
- The implementation follows the canonical architecture and data ownership.
- Type safety is preserved with no new bypass.
- Existing relevant behavior remains intact, including legacy and non-UI paths.
- Tests protect meaningful contracts; no test or configuration was weakened.
- The relevant verification was run, including named edge cases.
- UI work was inspected in a browser when applicable and available.
- The diff contains no unrelated or generated changes.
- Remaining limitations and unverified areas are reported accurately.

Scale the checklist to the risk. A documentation-only change does not need a full regression suite; a revision-sensitive artifact change does.
