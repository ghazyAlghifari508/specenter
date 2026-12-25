# Final End-to-End QA & Stabilization — Completion Report

Date: 2026-12-25
Branch: `fullstack`
Final tested code revision: `969703a` (`fix(design): scope stub rejection to generation and preserve all-invalid refs`)

## A. Overall Status

**PASS** — both final clean projects were created through the real Composer UI and progressed through successfully accepted Build (task) artifacts on revision `969703a`. No application defect remains open. The external AI provider still returns occasional invalid structured output; the app normalizes provider tolerances, retries internally, and exposes honest user-facing Retry paths where the provider exhausts its budget. No code changes were made after the final runs.

## B. End-to-End Results

| Stage | Functional | Visual | Persistence | Performance | Status |
| --- | --- | --- | --- | --- | --- |
| Composer | Custom prompt and `Personal finance app` shortcut both created projects; project-limit state actionable | Matches design system in light/dark | Project persisted and routed to Discovery | Immediate create + navigation | PASS |
| Discovery | Manual answer, Recommend for me, Recommend all basic + follow-up; refresh mid-follow-up resumed from saved draft | Questions, options, review and progress states read correctly | Draft, confirmed answers and follow-up answers persisted; refresh recovered | Recommend all basic 3.1–7.4 s; follow-up Recommend all 2.9–6.0 s | PASS |
| Tech Stack | Recommend stack and Generate scope worked; refresh during active Scope generation recovered | Stack table and scope skeleton/accepted graph readable | Draft + accepted Scope persisted; reload restored accepted artifact | Stack 3.4–3.5 s; Scope 8.5–21.4 s, 1 request | PASS |
| Features Map | Project → module → capability graph with connected edges; tab switching to Wireframe; Save & exit/reopen restored artifacts | Skeleton fitted during generation; accepted graph fitted and readable (light/dark) | Canvas persisted; reload and reopen restored accepted graph | 1 attempt, 8.5–21.4 s | PASS |
| Wireframe | Tab generation, frame selection, refresh on `scope=wireframe` restored the tab and frames | Artifact-shaped frames and TOC readable | Frames and selected tab persisted through refresh | 6.8–9.5 s, 1 attempt each | PASS |
| Spec | Real durable operation + progressive sections; editable accepted workspace; shared Assistant completed | Provisional preview and accepted document layout readable (light/dark) | Accepted Spec survived refresh/reopen; Assistant messages persisted | 14.2–23.2 s, 1 request each final run | PASS |
| AC | Generation, progressive preview, accepted criteria workspace, shared Assistant | Criteria grouped and readable; provisional state honest | Accepted criteria persisted; Assistant completion persisted | 16.0–18.8 s, 1 attempt each | PASS |
| Design | Manifest + per-screen pipeline succeeded; real product-specific screens; sandboxed iframes; no placeholder/stub screens | Run 1: 1 rich Projects dashboard screen; Run 2: 7 real screens; Fit control available; light/dark shell correct | Screens and Assistant summary persisted; refresh restored accepted Design | Run 1 2 attempts/30.1 s; Run 2 9 attempts/185.8 s | PASS (with provider retries) |
| Build | Generate from Design, 6–7 phases / 16–19 tasks, Phases/Map/Board views, progress, Save settled | Phases, map and board readable in light/dark; skeleton map artifact-shaped | Build plan persisted; refresh restored Board view and Assistant summary | Run 1 17.0 s, 1 attempt; Run 2 93.1 s, 3 attempts | PASS |

## C. Recommendation Performance

Provider duration is measured from durable operation `started_at` to `completed_at` (provider request time). UI click-to-answer adds the client poll interval (< 1 s observed). Click-to-follow-up-ready is reported separately as the full wait from clicking Recommend all answers until follow-up questions are ready.

| Project | Recommendation phase | Provider requests | Provider duration | Total click-to-answer / click-to-ready | Result |
| --- | --- | --- | --- | --- | --- |
| StudioFlow (`proj_75e7bb2e-a494-48ed-9a98-7071d9498ffd`) | Recommend for me | 1 | 1845 ms | ~1.8 s | PASS |
| StudioFlow | Recommend all answers (basic) | 1 | 3103 ms | ~3.1 s | PASS |
| StudioFlow | Follow-up question generation | 2 | 17 614 ms | n/a | PASS (provider retry) |
| StudioFlow | Recommend all answers (follow-up) | 1 | 2862 ms | ~2.9 s | PASS |
| StudioFlow | Complete click-to-follow-up-ready | 3 | 3103 + 17 614 ms | 20 717 ms | PASS (separate recovery phase) |
| StudentPocket (`proj_f998ab30-2953-4418-bc15-c6bbea6ce5dd`) | Recommend all answers (basic) | 1 | 7396 ms | ~7.4 s | PASS |
| StudentPocket | Follow-up question generation | 2 | 18 439 ms | n/a | PASS (provider retry) |
| StudentPocket | Recommend all answers (follow-up) | 1 | 6040 ms | ~6.0 s | PASS |
| StudentPocket | Complete click-to-follow-up-ready | 3 | 7396 + 18 439 ms | 25 835 ms | PASS |

Summary (final revision samples):
- Recommend all answers (basic): median **5 249.5 ms**, max **7 396 ms** (n=2) — under the 10 s gate.
- Recommend all answers (follow-up): median **4 451 ms**, max **6 040 ms** (n=2) — under the 10 s gate.
- Recommend for me: **1 845 ms** (n=1; earlier exploratory samples 1 308–1 903 ms).
- Complete click-to-follow-up-ready: median **23 276 ms**, max **25 835 ms** (n=2); reported separately because it includes follow-up question generation and provider retries.

## D. Streaming Verification

- **Time to first Assistant content:** user request and “Writing specification” thinking state appeared immediately on click; observed within the first 2.5 s snapshot. Final streaming capture: `docs/backend/phases/qa/spec-streaming.png`.
- **Time to first valid Spec section:** progressive provisional sections arrived roughly 6–10 s after start; final Run 1 capture showed 2 provisional sections and the TOC before acceptance. (Earlier instrumented observation: first section at ~6.0 s.)
- **Total Spec generation duration:** Run 1 **23.2 s**, 1 provider request; Run 2 **14.2 s**, 1 provider request.
- **Actual streaming transport evidence:** the durable operation progress (`execution_operations.progress -> prd -> sections`) advanced from 0 to 2+ while `status = running`; the client rendered a provisional preview labelled “Provisional preview · saved only after validation” and committed only after validation/success. This is structured section streaming, not fabricated token-by-token progress.
- **Progressive rendering evidence:** `docs/backend/phases/qa/spec-streaming.png` (provisional sections + TOC + Assistant thinking state).
- **Refresh recovery behavior:** final-revision refresh during active Scope generation (`proj_75e7bb2e-a494-48ed-9a98-7071d9498ffd`) reloaded the page and recovered the accepted Scope artifact; `tech-stack.generate-features` completed in **1 attempt / 8.5 s** with no duplicate provider request. Earlier refresh during active follow-up generation showed “Resumed from your saved draft” and continued the same operation. Refresh after acceptance restored accepted Build Board in both final runs.
- **Provider request counts (final runs):** Spec 1/1; Scope 1/1; Wireframe 1/1; AC 1/1; Design 2 attempts (Run 1) and 9 attempts (Run 2); Build 1 attempt (Run 1) and 3 attempts (Run 2).
- **Shared Assistant:** generation request/completion messages, execution steps and artifact cards persisted; no stuck “Thinking” state after acceptance; no maximum-update-depth loop; console showed 0 `Maximum update depth` errors after the fix.

## E. Defects and Fixes

| ID | Stage | Confirmed defect / root cause | Fix | Commit |
| --- | --- | --- | --- | --- |
| D01 | Scope | Skeleton edges pointed at subfeatures missing target handles (React Flow error); save stuck when canvas changed during in-flight save; incomplete-hierarchy banner shown during generation; topbar overlapped fitted graph | Remove subfeature silhouettes; keep dirty flag on concurrent edits; gate banner on settled canvas; reserve topbar fit padding | `d79b031` |
| D02 | Composer | Project-limit error was rendered as a Discovery generation failure | Add `ProjectLimitError` and honest `project-limit` state with Back to projects / View plans | `9d4e11f` |
| D03 | Discovery | Recommend all basic produced invalid draft because internal option ids leaked into context and changed contextual options; merged answers were not revalidated | Remove selected ids from recommendation context; server revalidates merged answers against final questions and drops invalid answers | `8cb1a69` |
| D04 | Scope | Fit view ran before React Flow adopted/measured nodes and was cleared by progress re-renders, leaving skeleton/graph clipped at 100% | Poll store readiness, wait for measurement, repeat fit; keep pending fit until application; stable refs and dependency keys | `7c7a9bf`, `5e62e9e`, `43f3168`, `2aed0b5` |
| D05 | Scope | Save-gate test helper used unavailable `Promise.withResolvers` for TS lib target | Replace helper with compatible deferred implementation | `af1c421` |
| D06 | Spec | Accepted Spec workspace crashed at `prd-workspace.tsx:551` when legacy `prdWorkspaceState.conversations` was empty and shared Assistant owned conversations | Make active conversation optional and guard apply/discard/review paths | `f45c082` |
| D07 | Assistant | Generation event saves sent `expectedAssistantWriteRevision: 0`, returning stale; Assistant stuck “Thinking”; stale thinking survived refresh | Use latest `assistantWriteRevision`; reconcile stale thinking only when artifact committed and no active operation | `a81011b` |
| D08 | Assistant | Spec acceptance caused `Maximum update depth exceeded` in `ProjectAssistantPanel`: unstable mutation identity re-ran the adoption effect while reconciliation returned a new state from the still-old saved state | Stabilize persistence callbacks with mutation ref; track adopted source state to prevent repeated adoption | `bdf66ad` |
| D09 | Design | Provider manifest/HTML tolerance: missing screenType/arrays/device/purpose, array roots, >8 screens, string list fields, nested HTML envelopes, invalid device values, hallucinated ids, missing name/device | Normalize candidate shapes, cap screens at 8, derive keys/names, default device/purpose/lists, drop hallucinated references when valid refs remain, widen manifest validation | `1add379`, `07db23c`, `9a8b44d`, `601ca49`, `1ca3920`, `0297ecd`, `758a7ef` |
| D10 | Design | Placeholder/stub screens (`...`, single body word) passed validation and produced blank frames | Reject stub/placeholder screens in the generation pipeline while keeping the canonical safety validator compatible with minimal edited documents | `a714716`, `4cbdfd9`, `969703a` |
| D11 | Design | Provider HTML was fragmentary, malformed, contained unclosed tags/quotes, submit buttons, external CSS/fonts/url(), or unknown wrappers | Repair/wrap fragments, balance tags, sanitize attributes and booleans, repair quotes, strip form action and submit types, strip external CSS; broaden extraction; increase screen retries/timeout budget | `c43e34b`, `e462cb9`, `5bed03e`, `6574f7a` |
| D12 | Build | Generate build plan failed missing `expectedWriteRevision` then used stale source; “Saving...” stayed stuck; generation view was not artifact-shaped | Persist snapshot with AC write revision and use saved project; track raw persisted workspace; default Map view; rebuild Build skeleton with real module/feature nodes and SVG Bézier connectors | `f40dc3c`, `b619c1e` |
| D13 | Build | Provider tasks referenced unknown feature ids or subfeatures without their parent feature, failing validation | Sanitize unknown feature/subfeature/criterion/design references and add implied parent feature ids before validation | `bc43f5f` |
| D14 | Design / canonical | Tightened stub check in the canonical HTML validator rejected legitimate minimal edited documents (Design workspace UI, Design integration, Design assistant proposal) and manifest sanitization dropped all-invalid references instead of allowing repair retry | Move stub/substance rejection to the generation layer; keep canonical validator structural/safety-only; preserve non-empty reference lists when every reference is invalid so manifest repair retry runs | `969703a` |

### Provider-reliability observations (no code change)

- Wireframe, follow-up question generation, and Build occasionally use internal provider retries (`invalid-output`) and succeed within the operation budget; the UI surfaces exhausted operations with Retry.
- Design provider output remains noisy; successful final runs required 2 and 9 provider calls (30 s and 186 s) inside the 420 s deadline. The pipeline now succeeds within budget, but a worst-case provider streak could still hit the deadline; the UI exposes Retry.

## QA Attempt Log

| Attempt | Project id | Idea | Revision | Stages / result |
| --- | --- | --- | --- | --- |
| 1 | `proj_690212d3-c3d2-43ea-8ba3-677f2cd67ae9` | Artisan Home Studio | pre-QA fixes | Exploratory full journey; found Scope/Composer/Discovery/Design/Build defects |
| 2 | `proj_cc7b40e5-8d5c-4b0a-93f0-5763b2aca401` | StudioFlow | pre-final | Fit/debug run; accepted Scope graph reload verification |
| 3 | `proj_f398707f-cae2-41ff-9bf3-3679b10ef8bd` | CollabCraft | `43f3168` | Fit instrumentation; skeleton fit verified |
| 4 | `proj_e07aaacb-bfbf-4018-91ac-4c3d452cbed6` | StudioFlow | pre-final | Full journey; Design/Build/Assistant defects found |
| 5 | `proj_f6b85650-38a6-4872-a052-6f0295e77069` | StudioFlow | `2aed0b5` | Scope skeleton fit verification |
| 6 | `proj_e5581044-f6d8-4b30-896b-e123085eb5c4` | StudioFlow | `a714716` | Full journey; Design placeholder/stub found |
| 7 | `proj_c0af8ec7-cb86-4b7d-8f44-6552f4d20942` | StudioFlow | `bdf66ad` | Spec acceptance Assistant render-loop found |
| 8 | `proj_2703b833-cacb-4fcd-a051-83697761fe51` | StudioFlow | `4cbdfd9` | Design stub screen found |
| 9 | `proj_e9301490-90a8-471f-b96d-44c5ef6e0815` | StudioFlow | `4cbdfd9` | Full journey; 7 real Design screens; light/dark verified |
| 10 | `proj_5bb4f2ef-c96d-451e-9f18-adf3054d0c79` | SpendWise (Personal finance shortcut) | `6574f7a`–`bc43f5f` | Design/Build provider failures; fixed and retested to accepted Build |
| 11 | `proj_62462277-e854-4076-9879-ccf8b791e0ec` | StudioFlow | `758a7ef` | Manifest defaults verified; Design succeeded 6 attempts |
| 12 | `proj_5c16642b-cf98-4ebf-b5c0-36e1b1226aa2` | StudioFlow (custom prompt) | `758a7ef` | Full clean run; superseded by D14 fix |
| 13 | `proj_8985dfcf-467f-4bd3-95f7-9344b00aa5dd` | Student SpendTrack (Personal finance shortcut) | `758a7ef` | Full clean run; superseded by D14 fix |
| 14 | `proj_96c7c621-a618-45cd-be70-47749315d3c8` | StudentSpend (shortcut, refresh recovery) | `758a7ef` | Refresh during active Scope generation; recovered accepted Scope in 1 provider attempt |
| 15 | `proj_75e7bb2e-a494-48ed-9a98-7071d9498ffd` | StudioFlow (custom prompt) | `969703a` | **Final clean run 1 — PASS through accepted Build (7 phases/16 tasks); light theme; refresh during active Scope and after acceptance; Save & exit/reopen; streaming; 1 Design screen** |
| 16 | `proj_f998ab30-2953-4418-bc15-c6bbea6ce5dd` | StudentPocket (Personal finance shortcut) | `969703a` | **Final clean run 2 — PASS through accepted Build (6 phases/19 tasks); light + dark themes; refresh; Save & exit/reopen; 7 Design screens** |

## F. Final QA Evidence

- **Total QA attempts:** 16 project attempts (exploratory/defect-confirmation + final). Final clean runs: 2.
- **Fresh final project identifiers:** `proj_75e7bb2e-a494-48ed-9a98-7071d9498ffd` (StudioFlow), `proj_f998ab30-2953-4418-bc15-c6bbea6ce5dd` (StudentPocket). The final StudentPocket project remains in the library for inspection.
- **Final tested code revision:** `969703a` (all final runs executed against this revision; no code changes afterward).
- **Screenshots:**
  - `docs/backend/phases/qa/spec-streaming.png` — final Spec streaming provisional preview.
  - `docs/backend/phases/qa/build-board-light.png`, `build-board-dark.png` — accepted Build Board in light (StudioFlow) and dark (StudentPocket) themes.
  - `docs/backend/phases/qa/build-board.png`, `build-map.png`, `build-phases.png` — StudentPocket accepted Build Board, Map and Phases views (final revision).
  - `docs/backend/phases/qa/design-dark.png` — StudentPocket accepted Design with 7 real product-specific frames (dark theme, final revision).
  - `docs/backend/phases/qa/scope-accepted.png`, `scope-skeleton-fit.png` — Scope accepted and fitted skeleton regression evidence from the refresh-recovery/fit verification run; fit and refresh logic unchanged in `969703a`.
- **Console/network evidence:** final runs showed 0 `Maximum update depth` errors and 0 React Flow edge errors; all generation operations were durable `execution_operations` rows with recorded attempts/status/timing; network calls used the real authenticated project/AI operation endpoints. No database seeding, localStorage hacks, API bypass, or mocked AI were used.
- **Technical verification (after final revision `969703a`):**
  - `pnpm typecheck` — passed.
  - `pnpm lint` — exit 0 (only pre-existing warnings in unrelated files).
  - `oxfmt --check` on changed files — passed.
  - `pnpm build` — passed (client + SSR + Nitro).
  - `pnpm db:check` — passed.
  - Targeted regression tests: 35 passed (Design domain, Design workspace UI, Assistant contextual) and 6 passed (P09 Design real-PostgreSQL integration).
  - Full `pnpm test` — passed: **171 files passed / 6 skipped; 1 501 tests passed / 8 skipped** (includes real-PostgreSQL integration suites).
- **Remaining limitations / blockers:**
  - No blockers. External provider output is still probabilistic; follow-up generation and Build used internal retries, and Design needed 2–9 provider calls. Retry UI covers exhausted operations.
  - Build Map initially fits the focus branch for large graphs and can clip outer task nodes until the user presses **Fit** (intentional R02 large-graph behavior; Fit works).
  - Save & exit reopens Scope on the Features Map tab; the selected Scope tab is restored on refresh/back-forward (`scope=wireframe`), matching R02.
  - Account Appearance submenu remains open after selecting Light/Dark until dismissed (minor visual observation; no functional impact).
