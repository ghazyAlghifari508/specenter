# R10 — Asymmetric Bento Showcase & Agent Animation Refinement

## 1. Objective

Lakukan visual redesign dan targeted animation refinement pada landing page section:

**From idea to implementation**

Implementasi saat ini masih terlalu monoton karena menggunakan empat cards berukuran seragam dengan layout grid 2×2, serta menempatkan title dan description di luar cards.

Ubah section tersebut menjadi asymmetric bento feature showcase yang mempunyai visual composition lebih kreatif, refined, dan variatif seperti Clerk.

Selain layout, perbaiki beberapa masalah pada PRD, Acceptance Criteria, dan Coding Agent Handoff illustrations.

Task ini menggantikan instruksi R08 dan R09 yang mengharuskan uniform grid 2×2.

---

## 2. Mandatory Design References

### Primary reference — Clerk

[https://clerk.com/](https://clerk.com/)

Pelajari secara khusus section:

**Auth that keeps evolving**

Perhatikan:

- Variasi ukuran feature cards.
- Perbedaan tinggi dan lebar cards.
- Asymmetric composition.
- Penempatan title dan description di dalam card.
- Product illustrations yang menyatu dengan card surface.
- Visual hierarchy.
- Intentional spacing.
- Cards yang mempunyai visual focal point berbeda.
- Penggunaan ruang yang sesuai kebutuhan masing-masing feature.

Jangan menyalin seluruh desain Clerk, warna brand, atau authentication illustrations.

Gunakan prinsip visual composition dan kualitas feature showcase-nya.

### Secondary reference — CodeGuide

[https://www.codeguide.dev/](https://www.codeguide.dev/)

Pelajari bagaimana feature illustrations, headings, dan descriptions ditempatkan sebagai satu kesatuan di dalam feature card.

Jangan menyalin blue outer borders, gradient outlines, decorative dots, atau elemen branding CodeGuide.

### Coding Agent reference — TuffUI

[https://tuffui.com/components/coding-agent](https://tuffui.com/components/coding-agent)

Pertahankan actual TuffUI component integration yang sudah dilakukan pada R09.

Perbaiki bagian yang bermasalah tanpa menggantinya dengan generic terminal simulation atau membangun seluruh component dari awal.

---

## 3. Inspect Existing Implementation

Periksa current repository state sebelum melakukan perubahan.

Relevant areas:

- Landing artifacts section.
- PRD illustration.
- Acceptance Criteria illustration.
- Shared document streaming infrastructure.
- Task Canvas illustration.
- Shared canvas primitives.
- Coding Agent Handoff illustration.
- Agent simulation state dan event timeline.
- Adapted TuffUI components.
- Kanban simulation.
- Shared illustrative project hierarchy.
- Existing animation playback infrastructure.
- Relevant landing tests.

Previously inspected files include:

```
src/features/landing/
├── artifacts/
│   ├── prd-illustration.tsx
│   ├── acceptance-illustration.tsx
│   ├── task-canvas-illustration.tsx
│   ├── hierarchy.ts
│   ├── primitives.tsx
│   └── sequence.tsx
└── sections/
    └── artifacts-section.tsx
```

R09 may have introduced additional files. Discover their actual locations instead of assuming their names.

Gunakan existing Motion, React Flow, TuffUI integration, Lucide, dan installed agent skills.

Wajib membaca relevant installed skills:

- `tactile-design`
- `choreograph`
- `animate`
- `review-animations`

Jangan menginstal ulang library atau skills.

Tidak diperlukan additional bento grid library. Gunakan CSS Grid dan existing Tailwind CSS architecture.

---

# 4. Asymmetric Bento Showcase Redesign

## 4.1 Preserve section heading

Pertahankan existing section heading:

**From idea to implementation**

Supporting copy:

**Define requirements, plan implementation tasks, and hand everything off to your coding agent.**

Pertahankan centered alignment.

Jangan menambahkan eyebrow label, decorative badge, tambahan CTA, gradient text, atau decorative heading elements.

## 4.2 Remove uniform grid

Hapus existing uniform two-column, two-row layout.

Jangan menggunakan empat cards dengan ukuran identik.

Gunakan intentional asymmetric bento composition.

Final desktop composition:

```
                 From idea to implementation

          Define requirements, plan implementation
          tasks, and hand everything off to your
                        coding agent.


┌───────────────────────┬──────────────────────────────┐
│                       │ Task Canvas                  │
│ Product requirements  │ Description                  │
│ Description           │                              │
│                       │                              │
│ Streaming PRD         │      Expense Tracker         │
│ illustration          │            │                 │
│                       │      ╭─────┼─────╮           │
├───────────────────────┤   Expenses Budgets Reports   │
│                       │      │      │      │         │
│ Streaming AC          │   Subfeatures containers     │
│ illustration          │      │      │      │         │
│                       │   Implementation tasks       │
│ Acceptance criteria   │                              │
│ Description           │                              │
└───────────────────────┴──────────────────────────────┘

┌──────────────────────────────────────────────────────┐
│ Agent Handoff                                        │
│ Hand the plan to a coding agent and follow progress. │
│                                                      │
│ ┌────────────────────┐ ┌───────────────────────────┐ │
│ │                    │ │ Implementation board      │ │
│ │ Coding Agent       │ │                           │ │
│ │                    │ │ Pending  Working Done Fail│ │
│ │ Conversation       │ │ ┌─────┐ ┌─────┐           │ │
│ │ Tool calls         │ │ │Task │ │Task │           │ │
│ │ Changed files      │ │ └─────┘ └─────┘           │ │
│ │ Verification       │ │                           │ │
│ │                    │ │                           │ │
│ └────────────────────┘ └───────────────────────────┘ │
└──────────────────────────────────────────────────────┘
```

This diagram defines the approved spatial composition, not literal implementation styling.

## 4.3 Desktop sizing

Use an asymmetric CSS Grid with approximately:

- Left column: 42%.
- Right column: 58%.
- PRD and AC stacked within the left column.
- Task Canvas spanning the combined height of PRD and AC.
- Agent Handoff spanning the entire available width.

Treat these proportions as starting points.

Recommended starting dimensions for a sufficiently wide desktop container:

- PRD card: approximately 300–340px tall.
- AC card: approximately 300–340px tall.
- Task Canvas card: combined height of both left cards plus their gap.
- Agent Handoff card: approximately 480–560px tall.
- Card gaps: approximately 12–16px.

Adjust based on actual content, section container width, and readability.

Do not force fixed dimensions that create overflow or awkward whitespace.

Agent Handoff must be the largest individual card by available area because it contains two substantial visual regions.

## 4.4 Responsive behavior

Desktop:

- Asymmetric composition as specified above.
- Task Canvas remains a tall card.
- Agent Handoff uses side-by-side coding agent and Kanban panels.

Tablet:

- Preserve asymmetric composition where sufficient width is available.
- Adapt proportions when required for readable content.

Mobile:

- Stack cards in logical order:
  1. Product requirements.
  2. Acceptance criteria.
  3. Task Canvas.
  4. Agent Handoff.
- Stack coding agent and Kanban panels vertically inside Agent Handoff if necessary.
- Preserve all four Kanban statuses through appropriate internal layout or contained horizontal scrolling.
- Avoid page-level horizontal overflow.
- Avoid scaling entire illustrations until text becomes unreadable.

Do not introduce a carousel.

---

# 5. Card Visual Design

## 5.1 Integrate headings and descriptions into cards

Every card must contain its own:

- Title.
- Description.
- Product illustration.

Remove existing external artifact headings and descriptions.

Remove numbering labels:

- `01`
- `02`
- `03`
- `04`

This is a product feature showcase, not a numbered workflow.

## 5.2 Approved card composition

Product Requirements:

- Title and description at the top inside the card.
- Streaming document illustration below.

Acceptance Criteria:

- Document illustration at the top.
- Title and description at the bottom inside the card.

Task Canvas:

- Title and description at the top.
- Large vertical canvas illustration below.

Agent Handoff:

- Title and description at the top.
- Coding agent and Kanban panels below, arranged side by side on desktop.

The variations in composition must be intentional.

Do not make every card use an identical internal template.

## 5.3 Visual treatment

Use existing Specenter semantic tokens.

Cards should have:

- Refined rounded outer surfaces.
- Subtle neutral borders.
- Appropriate internal padding.
- Clear distinction between card surface and embedded illustration.
- Restrained depth.
- Readable typography.
- Intentional visual framing.

Suggested outer corner radius: approximately 14–20px, consistent with existing design language.

Avoid excessive nested borders.

Where appropriate, let illustrations integrate into the card rather than appearing as a generic screenshot placed inside another bordered container.

Light mode:

- White-first surfaces.
- Subtle neutral separation.
- Appropriate contrast.
- No blue-tinted outer card backgrounds.

Dark mode:

- Existing neutral dark surfaces.
- Clear visual distinction from section background.
- Readable illustration content.
- Restrained surface layering inspired by Clerk.

Do not hardcode Clerk's exact colors.

## 5.4 Prohibited styling

Do not add:

- Colored outer card borders.
- Gradient borders.
- Colored left accent strokes.
- Decorative dots.
- Generic badge labels.
- Excessive shadows.
- Floating icons.
- Large glow effects.
- Spotlight hover.
- Whole-card hover scaling.
- Random background patterns.
- Additional nested cards without meaningful purpose.

Do not introduce a section-wide redesign beyond the approved bento composition.

---

# 6. Product Requirements — Shorten Document Streaming

## 6.1 Problem

The previous R09 instruction required approximately 350–500 words of PRD content.

That amount is excessive for a compact marketing illustration.

The document takes too long to stream and contains more detail than necessary to communicate the product's capability.

Do not retain the previous minimum word-count requirement.

## 6.2 Revised content target

Use a representative PRD excerpt of approximately 100–150 words.

Do not generate an entire PRD.

The content must remain meaningful, structured, and coherent with Expense Tracker.

Use the following approved example content:

### Expense Tracker

#### 1. Product overview

Expense Tracker helps users record daily expenses, manage monthly budgets, and understand spending patterns. The initial release focuses on manual transaction tracking without external banking integrations.

#### 2. Product scope

Users can create and edit expense records, organize transactions into categories, configure recurring expenses, and review spending history. Each transaction belongs to the authenticated account and includes an amount, category, and date.

##### 2.1 Recurring expenses

Support weekly and monthly recurrence. Each scheduled occurrence creates a separate transaction. Changes to recurrence rules must not modify previously recorded expenses.

#### 3. Budget management

Users can define category-based monthly spending limits. Remaining budgets must update whenever relevant expenses are created, edited, or deleted.

#### 4. Reports

Provide spending summaries, category breakdowns, and filtered transaction exports.

Use this content or an equivalent excerpt of comparable length and structure.

Do not expand it back into hundreds of words.

## 6.3 Preserve natural streaming

Keep the improved streaming mechanism from R09.

Required:

- Text accumulates progressively.
- Existing text remains visible.
- Headings and paragraphs develop naturally.
- Table of Contents updates accordingly.
- Internal auto-scroll remains subtle.
- Document shell stays stable.
- Final state remains readable.

Do not reintroduce:

- Per-word opacity animation.
- Blinking caret.
- Simulated cursor.
- Zoom-in or zoom-out.
- Whole-document fade.
- Blank reset frames.
- Blue left border on selected Table of Contents items.

Tune streaming duration based on the shortened content.

Suggested complete generation duration: approximately 8–12 seconds, followed by a short readable completed state.

Do not unnaturally accelerate the text merely to achieve an exact duration.

---

# 7. Acceptance Criteria — Shorten Document Streaming

## 7.1 Preserve the corrected concept

Acceptance Criteria must remain document-based and follow the EVVIBE concept established in R09.

Do not return to:

- Expense input form.
- Save expense button.
- Simulated application usage.
- Given/When/Then form interaction.
- Fake validation toast.
- Simulated testing interface.

## 7.2 Revised content target

Use approximately 100–150 meaningful words.

Focus on representative feature-specific criteria rather than the complete Acceptance Criteria document.

Approved example:

### Acceptance Criteria — Expense Tracker

#### 1. Expenses

##### AC-1.1 — Create expense

An expense requires a positive amount, valid category, and transaction date. Invalid values must prevent record creation. Successful records must contribute exactly once to the corresponding monthly spending total.

##### AC-1.2 — Recurring expenses

Each scheduled occurrence must create exactly one transaction. Updating a recurrence rule must affect future occurrences only. Disabling a rule must preserve previously recorded expenses.

#### 2. Budgets

##### AC-2.1 — Budget limits

Remaining budget must equal the configured limit minus matching monthly expenses. Creating, editing, or deleting an expense must update the calculated balance.

#### 3. Reports

##### AC-3.1 — Spending summary

Report totals must match the selected transaction date range. Category subtotals must reconcile with the overall spending total.

## 7.3 Streaming behavior

Reuse existing shared document streaming infrastructure.

Preserve:

- Natural text accumulation.
- Stable generated content.
- Feature-specific heading structure.
- Table of Contents synchronization.
- Internal auto-scroll.
- Readable completed state.

Use shortened and appropriately paced content.

PRD and AC may share document visual primitives, but their card composition and document content must remain distinct.

Do not make the two cards appear to be duplicate illustrations with different titles.

---

# 8. Task Canvas — Preserve Existing Animation

The latest Task Canvas illustration is already satisfactory in terms of:

- Vertical hierarchy.
- Existing node design.
- Feature and subfeature relationships.
- Implementation task containers.
- Curved cable connections.
- Animated blue beams.

Do not rebuild the graph.

This task only changes its framing within the new tall bento card.

Use the increased vertical space to improve:

- Node readability.
- Graph proportions.
- Separation between hierarchy levels.
- Visibility of task containers.
- Cable visibility.

Preserve all nine meaningful graph connections.

Preserve the distinction between permanent base cables and animated beams.

Do not reintroduce camera movements, cursor interactions, click pulses, or automatic task detail popups.

Use static responsive fit scaling only if required.

The graph should occupy the available illustration space intentionally rather than appearing as a tiny diagram surrounded by excessive whitespace.

---

# 9. Coding Agent Handoff — Visual Composition

## 9.1 Use the existing TuffUI integration

Retain actual TuffUI-derived component code and appropriate MIT attribution.

Do not replace the existing integration with a generic log viewer.

The wide Agent Handoff card should contain:

1. Card heading and description.
2. Coding Agent panel.
3. Implementation Kanban panel.

Desktop composition:

```
┌──────────────────────────────────────────────────────┐
│ Agent Handoff                                        │
│ Hand the plan to a coding agent and follow progress. │
│                                                      │
│ ┌──────────────────────┐ ┌─────────────────────────┐ │
│ │ Coding agent         │ │ Implementation board    │ │
│ │                      │ │                         │ │
│ │ User instruction     │ │ Pending Working Done Fail│ │
│ │                      │ │                         │ │
│ │ Read prd.md          │ │ Tasks automatically     │ │
│ │ Read ac.md           │ │ move between columns    │ │
│ │                      │ │                         │ │
│ │ Agent response       │ │ Active tasks display    │ │
│ │                      │ │ working spinners        │ │
│ │ File changes         │ │                         │ │
│ │ Verification         │ │                         │ │
│ └──────────────────────┘ └─────────────────────────┘ │
└──────────────────────────────────────────────────────┘
```

Use approximately 40–45% of the available inner width for the Coding Agent panel and 55–60% for Kanban.

Adjust based on actual readability.

Both panels should have comparable visual height.

Do not force Kanban underneath the Coding Agent on desktop when sufficient horizontal space is available.

Preserve the simulation-only nature of this showcase.

---

# 10. Fix Coding Agent Chronological Event Rendering

## 10.1 Problem

Existing simulation reportedly renders agent response text above tool calls that occurred before the response.

For example, the agent first reads the PRD and AC, then generates a response, but the UI displays:

```
Agent response:
I've reviewed the product requirements...

Read prd.md
Read ac.md
```

This chronology is incorrect.

Do not solve this merely by reversing the order of all tool calls and assistant messages.

The conversation may contain multiple alternating text and tool events.

## 10.2 Required event ordering

Render all conversation events in their actual chronological order.

Correct example:

```
User:
Implement Expense Tracker using the Specenter plan.

Tool call:
Read prd.md

Tool call:
Read ac.md

Agent:
I've reviewed the requirements and acceptance criteria.
I'll begin with the expense data model.

Tool call:
Create expense.schema.ts

Agent:
The expense model is ready. I'm implementing the API.

Tool call:
Run validation checks

Agent:
The relevant validation checks passed.
```

Every new event must appear after the events that already occurred.

Previously rendered events must not be reordered when new text starts streaming.

## 10.3 Investigate actual root cause

Inspect:

- Existing agent simulation event definitions.
- TuffUI `ThreadMessage` structure.
- TuffUI content block rendering.
- Existing adapters that transform simulation events into thread messages.
- Any separate `text`, `toolCalls`, `files`, or `activity` arrays.
- Existing grouping logic.
- Existing streaming state updates.

Determine whether the issue is caused by:

- Assistant text being rendered before all tool blocks.
- Multiple activities being merged into one message incorrectly.
- Separate rendering of text and tools.
- Incorrect content block ordering.
- Message replacement during streaming.
- Another verified implementation issue.

Do not claim a root cause before inspecting the actual code.

## 10.4 Use an ordered conversation model

Use one ordered event or content-block timeline.

Conceptual example:

```
type AgentConversationBlock =
  | {
      id: string
      kind: 'text'
      content: string
      streaming?: boolean
    }
  | {
      id: string
      kind: 'tool'
      operation: string
      target?: string
      status: 'running' | 'completed' | 'failed'
    }
  | {
      id: string
      kind: 'verification'
      content: string
      status: 'running' | 'passed' | 'failed'
    }
```

Adapt this model to existing TuffUI types and current simulation architecture.

Do not introduce a duplicate event architecture if an existing ordered event model can be fixed.

Requirements:

- Preserve stable block IDs.
- Append new blocks chronologically.
- Update existing running tool blocks in place.
- Stream assistant text into its corresponding text block.
- Do not move an earlier text block below newer events.
- Do not merge later responses into earlier blocks.
- Keep file changes synchronized with their corresponding events.
- Maintain internal thread auto-scroll.
- Do not replay earlier activities unexpectedly.

---

# 11. Reduce Excessive Tool Calls

The Coding Agent currently demonstrates too many granular tool calls.

This is a marketing illustration, not a complete verbose agent execution trace.

Reduce the visible tool activity to meaningful milestones.

## 11.1 Approved visible activities

Initial handoff:

- Read planning documents.
- Retrieve implementation tasks.
- Produce a short implementation summary.

During task execution:

- Create or edit a relevant file when useful.
- Run a meaningful verification check.
- Report completion or failure.

During failure recovery:

- Explain the failed requirement.
- Show the relevant correction.
- Show verification result.
- Update task status.

Do not display every intermediate internal operation.

## 11.2 Example condensed sequence

```
Read prd.md
Read ac.md

I've reviewed the plan. I'll begin with the expense
model before implementing the API and form.

Create expense.schema.ts

Expense model completed.

Implement expense form

Run amount validation checks

Validation failed: zero amounts are accepted.

AC-1.1 requires a positive amount.
I'll correct the validation and retry.

Edit expense-form.tsx

Validation passed.
```

This is an example of appropriate information density.

Do not repeat this entire pattern for every task unnecessarily.

All shared implementation tasks must remain represented in simulation state, but not every task requires a lengthy visible tool-call sequence.

Combine related activities when appropriate.

Reduce redundant:

- Read operations.
- Repeated file inspection.
- Repeated status messages.
- Repeated verification text.
- Large Changed Files histories.
- Excessive checkpoints.
- Identical tool call blocks.

Prefer fewer meaningful events over many trivial events.

Do not remove the failed-task and retry scenario.

---

# 12. Changed Files — Replace Initials With File/Folder Icons

## 12.1 Problem

Current Changed Files rows use letter-based leading indicators such as:

- A
- M

These represent Added and Modified Git states but are currently used as the primary file icons.

Replace this visual treatment.

## 12.2 Required file presentation

Every changed file row must have an appropriate file icon.

Use existing Lucide components or existing compatible file icon primitives.

Examples:

- `FileCode` for source files.
- `FileText` for documentation.
- `FileJson` for JSON files.
- `Folder` for actual directory groups.
- Other existing file-type icons when appropriate.

Target example:

```
Changed files

[Folder] src/server
   [FileCode] recurrence.ts        +42
   [FileCode] expenses.ts          +28

[Folder] src/features/expenses
   [FileCode] expense-form.tsx     +12 -4
```

A full directory tree is not mandatory.

A compact flat file list with appropriate file-type icons is acceptable if it fits the existing TuffUI presentation better.

Do not add unnecessary collapsible folder controls.

## 12.3 Status metadata

If Added or Modified information remains useful, display it as secondary metadata.

Do not use A/M letter blocks as leading icons.

Preserve appropriate diff addition/deletion colors when relevant.

Avoid colored rounded-square icon backgrounds, arbitrary initials, and avatar-like file indicators.

## 12.4 Visible list density

Keep Changed Files compact.

Show only recent or relevant changes in the visible viewport.

If additional changed files exist, use the actual count or contained scrolling.

Do not let an ever-growing file list occupy the entire agent conversation area.

---

# 13. Kanban Board — Improve Height and Readability

## 13.1 Problem

The existing Kanban illustration is too short and cramped.

The new wide bento layout must provide sufficient vertical and horizontal space.

## 13.2 Required layout

Preserve four simulated columns:

- Pending.
- In progress.
- Completed.
- Failed.

Provide consistent column heights.

Recommended starting height for the board body: approximately 280–360px on desktop, adjusted based on available Agent Handoff card height.

Do not treat this value as a rigid maximum.

The board must have enough space to display multiple readable task cards.

Preserve:

- Column headings.
- Derived task counts.
- Stable task identities.
- Automatic task movement.
- Failure and retry behavior.
- Existing shared simulation state.

Use meaningful spacing between cards.

Avoid excessive empty padding or unnecessarily tall task cards.

Do not shrink the board to fit an outdated compact illustration frame.

Use contained internal scrolling when additional task cards exceed the available height.

## 13.3 Active task loading spinner

Every task with status `in_progress` must display a small animated loading spinner.

Use an existing spinner primitive or Lucide `LoaderCircle` with an appropriate rotation animation.

Expected appearance:

```
┌─────────────────────────┐
│ Build expense form      │
│                         │
│ [Spinner] Working       │
└─────────────────────────┘
```

Requirements:

- Spinner appears when the task becomes In progress.
- Spinner remains visible while the task is being worked on.
- Spinner disappears when the task becomes Completed or Failed.
- Spinner returns if the failed task is retried.
- Spinner does not appear on Pending, Completed, or Failed tasks.
- Spinner respects reduced-motion behavior.
- Spinner has a stable size and does not cause layout shifts.

Use restrained blue or neutral foreground color.

Do not introduce decorative pulsing dots.

The loading spinner is functional status feedback, not a decorative animation.

## 13.4 Preserve status synchronization

The Coding Agent, active tool activity, verification results, and Kanban statuses must remain synchronized.

Example:

```
Agent starts expense form
→ Task moves to In progress
→ Spinner becomes visible

Verification fails
→ Same task moves to Failed
→ Spinner disappears

Agent retries task
→ Same task moves back to In progress
→ Spinner returns

Verification passes
→ Same task moves to Completed
→ Spinner disappears
```

Do not create separate independent timers for the loading indicator and task status.

Derive the indicator directly from the current simulated task status.

Preserve Motion layout animations for cross-column task movement.

Do not introduce duplicate task cards.

Do not change actual authenticated workspace Kanban schemas or statuses.

---

# 14. Remove Visible Pause Animations Control

Remove the existing visible “Pause animations” button from the section heading.

Do not replace it with:

- Play animations button.
- Replay button.
- Animation toolbar.
- Floating playback badge.
- Additional CTA.
- Decorative control attached to every card.

This section must look like a polished marketing showcase, not an animation playground.

However, preserve accessibility and motion lifecycle handling.

Requirements:

- Respect `prefers-reduced-motion`.
- Pause unnecessary motion when offscreen.
- Stop animation work when the document is hidden.
- Preserve meaningful static illustrations.

For automatic continuous motion, provide an accessible way to stop or hide it without placing a prominent playback button in the heading. A restrained accessible control integrated into the showcase may be used if continuous looping remains necessary.

Alternatively, use finite automatic animation sequences that settle into meaningful static states, with appropriate accessibility for motion lasting more than five seconds.

Do not remove accessibility protections simply to remove the visible heading button.

Do not silently leave continuous, non-stoppable motion.

---

# 15. Animation & Visual Quality Constraints

Preserve the improvements from R09.

Do not reintroduce rejected R08 animation behaviors.

Specifically prohibited:

- Simulated mouse cursors.
- Simulated clicking.
- Click pulse rings.
- Animated camera zoom.
- Animated camera pan.
- Blinking text caret.
- Whole-stage fade-out.
- Flickering document contents.
- Full-card motion.
- Empty reset frames.
- Random animated decorations.

Approved motion:

- Natural document streaming.
- Table of Contents updates.
- Existing graph construction.
- Existing animated cable beams.
- Chronological agent activity.
- Natural agent response streaming.
- Smooth Kanban card transitions.
- Functional loading spinners.

Use the installed animation review skill to evaluate actual motion quality.

Do not add more animation simply because animation libraries are available.

---

# 16. Implementation Order

Execute the following steps in order.

## Step 01 — Bento composition

- Inspect existing section and current R09 components.
- Study Clerk and CodeGuide references.
- Replace uniform grid 2×2 with the approved asymmetric composition.
- Move headings and descriptions inside cards.
- Remove artifact numbering.
- Establish responsive card proportions.
- Remove visible Pause animations heading control while preserving appropriate motion accessibility.

## Step 02 — PRD and AC refinement

- Shorten both document datasets.
- Preserve meaningful document structure.
- Tune streaming cadence and duration.
- Preserve Table of Contents synchronization.
- Adjust illustrations to their new compact card composition.

## Step 03 — Task Canvas framing

- Preserve existing graph implementation.
- Improve sizing and readability inside the tall bento card.
- Preserve all cables and animated beams.
- Avoid unnecessary graph refactoring.

## Step 04 — Agent chronology and activity density

- Inspect actual TuffUI integration.
- Identify the cause of incorrectly ordered response and tool blocks.
- Correct chronological rendering.
- Reduce excessive tool calls.
- Preserve meaningful implementation, failure, and retry events.

## Step 05 — Changed Files presentation

- Replace A/M leading blocks with actual file icons.
- Add folder icons only where meaningful.
- Preserve necessary file-change metadata.
- Control visible file list density.

## Step 06 — Agent Handoff and Kanban composition

- Implement the wide desktop card arrangement.
- Increase Kanban height.
- Improve column and task readability.
- Add status-driven loading spinners.
- Preserve synchronized automatic task transitions.
- Preserve responsive stacking on mobile.

## Step 07 — Final refinement

- Review visual consistency using installed skills.
- Inspect the resulting card composition.
- Review motion lifecycle.
- Verify Light/Dark appearance.
- Run relevant automated tests.
- Remove genuinely unused code.

Do not expand the scope to other landing sections.

---

# 17. Mandatory Atomic Commits

Every completed logical change must have an atomic Git commit.

Suggested sequence:

```
feat(landing): redesign planning showcase as asymmetric bento grid

fix(landing): shorten PRD and acceptance criteria streaming content

fix(landing): refine Task Canvas framing within bento layout

fix(landing): preserve chronological coding agent event rendering

refactor(landing): reduce redundant agent tool activity

fix(landing): replace changed-file initials with file icons

feat(landing): improve Kanban dimensions and active task indicators

fix(landing): refine showcase motion accessibility and responsive layout
```

Adapt commit boundaries to actual changes.

Keep intermediate commits functional.

Do not wait until the entire R10 task is completed before committing.

Before each commit:

- Inspect Git status.
- Review relevant changes.
- Run appropriate verification.
- Stage only relevant files.
- Commit.
- Confirm commit succeeded.

Do not create empty commits.

Do not stage unrelated user changes.

Do not reinstall dependencies or skills unnecessarily.

Do not rewrite Git history, run destructive Git commands, or push automatically.

---

# 18. Verification

Run relevant automated verification and existing quality commands.

Inspect actual project scripts before execution.

```
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

## Layout acceptance criteria

- Section heading remains centered.
- Existing uniform 2×2 layout is replaced.
- PRD and AC use compact stacked cards.
- Task Canvas uses a tall card.
- Agent Handoff uses a full-width card.
- Card titles and descriptions are inside their cards.
- Artifact numbering is removed.
- Desktop Agent Handoff uses side-by-side panels.
- Mobile layout remains readable.
- No page-level horizontal overflow.
- Visible Pause animations heading control is removed.

## Document acceptance criteria

- PRD and AC use representative excerpts of approximately 100–150 words.
- Streaming remains natural.
- Previously generated content remains visible.
- Table of Contents remains synchronized.
- No flickering, blinking, or camera movement.
- No decorative left accent borders.

## Task Canvas acceptance criteria

- Existing vertical hierarchy is preserved.
- All existing permanent connections remain visible.
- Animated beams remain functional.
- Tall card framing improves graph readability.
- No unnecessary graph redesign.

## Coding Agent acceptance criteria

- Actual TuffUI-derived implementation remains in use.
- Conversation events render chronologically.
- Tool call followed by response renders in that order.
- Response followed by tool call renders in that order.
- Multiple interleaved text and tool blocks remain correctly ordered.
- Streaming does not reorder existing events.
- Excessive tool calls are removed.
- Changed Files use meaningful file/folder icons.
- A/M initials are no longer primary icons.
- Failure and retry simulation remains intact.

## Kanban acceptance criteria

- Board height is sufficient and consistent.
- All four simulated statuses remain available.
- In-progress tasks display loading spinners.
- Spinners disappear when tasks leave In progress.
- Retry restores the loading indicator.
- Task transitions remain synchronized with agent events.
- Task identities remain stable.
- No duplicate cards.
- Column counts derive from simulation state.

## Lifecycle acceptance criteria

- Reduced-motion behavior remains meaningful.
- Offscreen animation work is appropriately stopped or paused.
- No duplicate simulation loops.
- No timer leaks.
- No SSR or hydration regression.
- Theme switching does not cause unexpected resets.
- Motion accessibility remains supported.

Targeted visual inspection of this modified section is permitted and recommended if the environment supports it.

Do not perform comprehensive browser QA against unrelated application pages.

Do not claim visual verification unless the actual rendered section was inspected.

---

# 19. Scope Restrictions

Do not modify:

- Hero section.
- Dither background.
- StarBorder.
- Rotating headline.
- Animated placeholder.
- Prompt suggestions.
- Navbar.
- Branding.
- Pricing.
- Existing standalone Agent Handoff section.
- Other landing sections.
- Actual authenticated workspace features.
- Actual task Kanban schema.
- Actual PRD or AC data models.
- Backend.
- Database.
- Authentication.
- CLI implementation.
- Real coding agent orchestration.

Do not introduce additional marketing features or cards.

Retain the existing four approved capabilities.

All coding-agent activities remain presentation-only simulations.

Do not create unnecessary research files, implementation notes, or documentation artifacts.

---

# 20. Final Report

Report:

- Actual modified files.
- Final bento layout composition.
- Card dimensions and responsive behavior.
- Final PRD and AC content lengths.
- Confirmed cause of incorrect agent event chronology.
- Implemented chronological rendering correction.
- Tool-call density changes.
- Changed Files icon implementation.
- Kanban height and layout changes.
- Status-driven loading spinner behavior.
- Motion accessibility behavior.
- Actual verification results.
- Atomic commit hashes.
- Remaining limitations, if any.

Do not fabricate test results or claim visual quality equivalent to Clerk without inspecting the rendered implementation.

---

# Final Instruction

Execute R10 only.

The objective is to make this section feel like a thoughtfully composed product showcase rather than four uniform documentation previews.

Follow the approved Clerk-inspired asymmetric bento composition.

Place card headings and descriptions inside the cards.

Keep PRD and AC streaming concise but meaningful.

Preserve the existing Task Canvas graph and cable animations.

Fix the actual Coding Agent event chronology, reduce unnecessary tool calls, replace file initials with meaningful icons, and improve Kanban proportions and working indicators.

Do not introduce additional creative animation concepts beyond those explicitly approved.

Preserve existing functionality and design language.

Keep the scope frontend-only.

Commit every completed logical change atomically.