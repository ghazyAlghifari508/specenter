# Build Canvas Progressive Generation Research

Scope: Phase 06, progressive Build canvas architecture. How the canvas library and
the AI library that Specenter already depends on keep graph identity stable and
deliver partially generated lists. Findings were read from source at the recorded
revisions on 2026-12-29. No external code was copied and no dependency was added.

## 1. Repositories

| Repository                                        | License    | Inspected revision                         | Inspected package                              | Version used by Specenter |
| ------------------------------------------------- | ---------- | ------------------------------------------ | ---------------------------------------------- | ------------------------- |
| [xyflow/xyflow](https://github.com/xyflow/xyflow) | MIT        | `762270c4788104322c3f77c6ef6e0203f9cc8eb6` | `@xyflow/react` 13.1.0, `@xyflow/system` 1.0.2 | 13.0.3 and 1.0.1          |
| [vercel/ai](https://github.com/vercel/ai)         | Apache-2.0 | `ff3fb591ae8faa25b131e1530f9f8ed2caa02221` | `packages/ai`                                  | `ai` 7.0.184              |

## 2. Mechanisms read in source

### XYFlow

- `packages/system/src/utils/store.ts` `adoptUserNodes` looks nodes up by id. With
  `checkEquality`, a user node that is the same object keeps its internal node; any
  other object gets a new internal node, with its measurements taken from the node
  that was passed in.
- `packages/react/src/store/index.ts` `setNodes` always enables that check. A fit
  that was requested on mount is resolved once, when the first nodes are measured.
- `packages/react/src/store/initialState.ts` takes `fitViewQueued` from the
  `fitView` prop, so a canvas fits once for each mount and not when nodes change.
- `packages/react/src/components/NodeWrapper` and
  `packages/system/src/utils/general.ts` `nodeHasDimensions` hide a node until it has
  dimensions and measure it with a `ResizeObserver`.

Consequence: stable ids alone are not enough. Rebuilding every node object for each
update makes the library adopt every node again, and mounting a second canvas fits
the view again and drops the user's viewport.

### AI SDK

- `packages/ai/src/generate-text/output.ts` `array()` `parsePartialOutput` leaves out
  the last element of an incomplete array and keeps only elements that pass
  validation. `createElementStreamTransform` publishes each element once and starts
  over for a new attempt.
- `packages/ai/src/generate-text/stream-retry-attempt-boundary.ts` separates the
  output of one attempt from the next.
- `packages/ai/src/util/retry-with-exponential-backoff.ts` repeats retryable failures
  at most twice, starting at two seconds, and respects a server's `retry-after`.

### Specenter

- Scope canvas (Phase 03): `src/features/feature-canvas/layout/elk-layout.ts` is a
  deterministic layout for the hierarchy that Build shares.
- Workspace streaming (Phase 04): operation progress polled from the database row.
- Design (Phase 05): independent frames, retained drafts and targeted retry, recorded
  in [design-canvas-research.md](design-canvas-research.md).

## 3. Comparison with Specenter before Phase 06

| Concern           | Reference                               | Specenter before Phase 06                                                     |
| ----------------- | --------------------------------------- | ----------------------------------------------------------------------------- |
| Hierarchy         | Scope canvas: known before generation   | Skeleton of at most 4 areas and 6 features, without subfeatures               |
| Task parent       | None: a product rule                    | Optional in the prompt; ownerless tasks were grouped by words in their titles |
| Partial failure   | Design: independent frames              | One call for the whole plan; one failure lost every task                      |
| Published element | AI SDK: complete, validated elements    | Validated, but the map never showed them                                      |
| Node identity     | XYFlow: same object, same internal node | Every node rebuilt on each selection and viewport change                      |
| Viewport          | XYFlow: one fit for each mount          | Canvas mounted again when the plan was accepted                               |
| Interrupted work  | Design: retained draft, targeted retry  | Draft discarded, whole plan generated again                                   |

## 4. Decisions

Adopted as concepts:

- One canvas from the first queued feature to the accepted plan, so it fits once.
- Reuse the object of every node and edge whose content did not change.
- Publish only complete tasks that passed validation, and tie each result to the
  attempt that produced it.
- Few, spaced repeats of transport failures, with a limit for the whole plan.
- The Design lifecycle: independent units, retained drafts, targeted retry.

Rejected:

- Token streaming inside one feature. A feature is a short call, its tasks can depend
  on each other, and coverage of its subfeatures is known only at the end. A complete
  feature is the smallest result that can be validated and retried.
- `Output.array` element streaming: it would add a second execution path next to the
  bounded attempts, accounting and repair of `executeStructured`.
- One call for each subfeature: more calls through the shared gateway, with duplicated
  tasks between subfeatures that share an implementation.
- A new event transport. Operation polling is canonical and survives reloads.
- Fitting the view when tasks arrive, and placeholder nodes for confirmed features.

## 5. Implementation mapping

| Decision                           | Location                                                             |
| ---------------------------------- | -------------------------------------------------------------------- |
| Hierarchy and feature states       | `src/features/tasks/domain/generation/provisional-plan.ts`           |
| Parent validation, task identity   | `src/features/tasks/domain/generation/feature-tasks.ts`              |
| Independent features, retry policy | `src/server/ai/build-generation.ts`                                  |
| Retained drafts, targeted retry    | `src/server/ai/build-operations.ts`, `src/server/ai/build-drafts.ts` |
| User changes on an unsaved plan    | `src/features/tasks/domain/generation/draft-workspace.ts`            |
| Node and edge reconciliation       | `src/features/tasks/canvas/flow-reconciliation.ts`                   |
| Reserved branch height             | `src/features/feature-canvas/layout/elk-layout.ts`                   |

## 6. Limitations

The repositories were read, not run, at revisions slightly newer than the installed
versions. Rendering cost and frame rate were not measured, so no performance figure
is claimed.
