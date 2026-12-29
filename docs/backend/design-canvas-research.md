# Design Canvas Progressive Generation Research

Scope: Phase 05 (`docs/prompts/p5.md`) — how other open-source canvases plan,
stream, isolate and recover multi-screen HTML generation. Findings were read from
source at the recorded revisions on 2026-12-29. No external code was copied.
The earlier shared-contract research is in
[design-generation-research.md](design-generation-research.md).

## 1. Repositories

| Repository                                                                  | License  | Inspected revision                         | What it actually implements                                                     |
| --------------------------------------------------------------------------- | -------- | ------------------------------------------ | ------------------------------------------------------------------------------- |
| [heldernoid/openstitch](https://github.com/heldernoid/openstitch)           | MIT      | `61a9c9d4a5f424265ba1f6e4f8823edd570b97bf` | Planned multi-screen generation with a durable event log and per-screen failure |
| [basta/frameground](https://github.com/basta/frameground)                   | MIT      | `85a58874b51c2b707b8023d16992b8f2648b3705` | HTML-file canvas kept in sync with external agents; no generation pipeline      |
| [NieltonMachado/doop_design](https://github.com/NieltonMachado/doop_design) | AGPL-3.0 | `4b04ac14dbd5865652baa9b345e502bac5d8dc90` | Agent-driven canvas; no batch multi-screen pipeline. Concepts only, no code     |
| [sanyambassi/prompt-to-ui](https://github.com/sanyambassi/prompt-to-ui)     | MIT      | `280b33e6b469a70e1ed9e386f75bf11ffdf4714d` | One streamed model call, screens persisted as each one closes                   |
| [scalewithalap/openui](https://github.com/scalewithalap/openui)             | MIT      | `8b87248a2605a164df55e47a6d9db3210102b822` | Client-side parallel generation; no server persistence, resume or cancellation  |

`scalewithalap/openui` is unrelated to the `thesysdev/openui` inspected in S03.

## 2. Mechanisms read in source

### openstitch

- `backend/src/agent/director.py` `_draw` emits a `plan` event with the screen
  names, then gathers all screens with `return_exceptions=True`. `_report` emits
  `not_drawn` per failed screen and raises only when none succeeded.
- `backend/src/agent/paint.py` `Hands.paint` bounds parallel work with a
  semaphore; `_context` gives every screen the same design and sibling outline;
  `_stream` continues output that was cut off by the token limit.
- `backend/src/agent/llm.py` `LLM.ask` retries at most twice, with exponential
  waits, and only for errors flagged as worth repeating.
- `backend/src/agent/runs.py` separates durable events (`Run.tell`, sequenced)
  from ephemeral drawing state (`Run.ink`). `Runs.recover` marks orphaned runs
  `interrupted` rather than leaving them running.
- `frontend/.../canvas/Canvas.tsx` renders saved, drawing and planned screens in
  one canvas, but a planned screen is `new:<name>` and changes id when ready, so
  the frame remounts. It also refits the view whenever the frame count changes.

### frameground

- `server/watcher.ts` emits `file-changed {frameId}` separately from layout and
  manifest changes; `server/manifest.ts` stores layout apart from content.
- `src/hooks/useFrameSync.ts` reconciles by id, keeps the identity of unchanged
  nodes, ignores out-of-order fetches and reloads only the changed frame.
- `src/shapes/HtmlFrameNode.tsx` is memoized, but its iframe grants
  `allow-scripts allow-same-origin`.

### doop_design

- `server/modelTurnRetry.ts` `retryModelTurn` retries only transient transport
  failures, at most twice, and checks cancellation before and after each wait.
- `src/components/GhostFrames.tsx` shows a frame-shaped placeholder where the
  real frame will land; `src/lib/framePlacement.ts` keeps one size source so the
  placeholder and the frame agree.
- `server/localAgentRuns.ts` rejects late results of a closing run;
  `server/events.ts` emits an event only after its mutation is stored.
- `src/components/FramePreview.tsx` distinguishes a failed frame from an empty one.

### prompt-to-ui

- `src/lib/schema/html-screens-envelope.ts` `extractCompletedScreensFromPartial`
  yields only closed screen objects from a partial response.
- `src/lib/studio/run-generation-job-streaming.ts` `materializeScreen` persists
  each completed screen before emitting `screen_ready`, so screens survive a later
  failure. There is no per-screen retry and no resume: the job lives in the request.
- `src/hooks/useGenerationStream.ts` uses a stream sequence so an older stream
  cannot finish a newer one.
- `src/lib/studio/artboard-presets.ts` is the single source of artboard sizes.

### scalewithalap/openui

- `hooks/use-canvas.ts` creates a placeholder shape per variant before the
  request. A failed variant only clears `isGenerating`, and the renderer keeps
  showing "Generating mockup..." because the content is still null.
- Workflow pages run as unbounded parallel client requests and report a fixed
  success count.
- `app/api/generate/workflow/route.ts` passes the first 3,000 characters of raw
  generated HTML back into the prompt as consistency context.
- `components/canvas/shapes/generatedui/index.tsx` writes markup into a
  same-origin iframe from the parent.

## 3. Comparison with Specenter before Phase 05

| Concern           | Strongest reference                              | Specenter before Phase 05                                       |
| ----------------- | ------------------------------------------------ | --------------------------------------------------------------- |
| Plan publication  | openstitch `plan` event                          | Plan never published; placeholders derived from feature titles  |
| Partial failure   | openstitch `_report`; prompt-to-ui persistence   | First failed screen aborted its siblings and dropped ready ones |
| Retry policy      | doop_design, openstitch: few, spaced, classified | Six attempts, up to about 1.25 s apart, one deadline for all    |
| Interrupted work  | openstitch `interrupted`                         | Draft discarded for Design; kept for Scope, Spec and AC         |
| Frame identity    | frameground reconciliation by id                 | Ids already deterministic, but three different canvases mounted |
| Preview isolation | none is stricter                                 | `sandbox=""` for display; stricter than all five                |
| Durable execution | none is stronger                                 | PostgreSQL operation, worker lease and fencing already in place |

## 4. Decisions

Adopted as concepts, implemented on the existing operation, worker and polling:

- Publish the plan as soon as it is validated, with the final frame ids and sizes.
- Settle every frame independently; one failure never discards a ready frame.
- Few, spaced retries, only for failures that can succeed when repeated.
- Persist each ready frame before reporting it, and keep drafts after a stop.
- Reconcile by frame id and keep unchanged frame objects, so previews do not reload.
- Give a failed frame its own state instead of an endless placeholder.

Rejected:

- `allow-same-origin`, script-enabled display frames and parent writes into a
  preview document: they weaken the existing isolation.
- Raw generated HTML as consistency context: it is untrusted and uncontrolled. The
  server-resolved design contract already carries the shared system.
- A new event transport. Operation polling is canonical, ordered by the database
  row, and already survives reloads.
- One model call for all screens: a single truncation would endanger every screen,
  and a frame could not be retried alone.
- Refitting the view as frames arrive, and decorative generating effects.
- Unbounded client-side parallel requests.

## 5. Implementation mapping

| Decision                             | Location                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------ |
| Plan and per-frame states            | `src/features/design/domain/generation/provisional-design.ts`            |
| Independent frames, retry policy     | `src/server/ai/design-generation.ts`, `src/server/ai/execution.ts`       |
| Retained drafts, terminal settlement | `src/server/ai/operation-progress.ts`, `src/server/ai/worker-handler.ts` |
| Targeted frame retry                 | `src/server/ai/design-operations.ts`, `src/server/ai/design-drafts.ts`   |
| Identity-preserving reconciliation   | `provisional-design.ts`, `src/features/generation/generation-manager.ts` |
| One canvas and toolbar throughout    | `src/features/design/components/design-surface.tsx`, `design-canvas.tsx` |

## 6. Limitations

The repositories were read, not run. Their behaviour under load, visual quality and
model output were not measured, so no performance comparison is claimed.
