# F26 — Comprehensive Browser QA, End-to-End Functional Verification, FigCraft Visual Parity, Responsive & Appearance Verification, Performance Investigation, and Final Frontend Bug Fixes

## 1. Objective

Perform the final comprehensive frontend quality assurance and remediation of Specenter.

Continue directly from F25 and the implementation completed during F01–F24.

This is the final task of the frontend implementation roadmap.

The objective is to deliver a coherent, functional, visually source-faithful frontend prototype across:

- Public Website.
- Authentication and Onboarding.
- User Application.
- Account and Billing.
- Admin Application.

This task requires actual browser interaction, visual inspection, reproducible functional testing, root-cause investigation, targeted implementation fixes, regression verification, and accurate completion documentation.

Do not perform a report-only audit.

When a frontend defect is discovered, reproduce it, investigate its cause, implement an appropriate fix, and retest the affected behavior.

Do not declare the application complete merely because TypeScript compilation or the production build succeeds.

All external operations must remain simulated.

Do not begin backend implementation.

---

# Part A — Baseline and Testing Environment

## 2. Inspect the actual repository

Before changing anything, inspect:

```text
design/figcraft/public.figcraft
design/figcraft/user.figcraft
design/figcraft/admin.figcraft

docs/frontend/
docs/frontend/source-coverage.md
docs/frontend/F25-handoff.md

docs/architecture/
docs/spec/

src/routes/
src/components/
src/features/
src/services/
src/stores/
src/schemas/
src/lib/
src/styles/

package.json
pnpm-lock.yaml
Existing Vite configuration
Existing TanStack Start configuration
Existing Vitest configuration
Existing Playwright configuration
Existing test fixtures
```

Read all relevant F01–F24 implementation handoffs.

Resolve actual paths where they differ from these examples.

Identify:

- Actual route inventory.
- Existing completed features.
- Existing deterministic mock scenarios.
- Existing browser-test infrastructure.
- Source coverage from F25.
- Known visual deviations.
- Remaining browser-dependent verification cases.
- Genuine unresolved integration defects.
- Intentionally deferred production functionality.

Inspect the working-directory status.

Preserve unrelated user changes.

Do not reset or discard existing repository modifications.

## 3. Establish a baseline

Run the existing applicable commands before substantive remediation:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Record actual initial results.

Use the actual repository scripts.

If the repository provides a combined `pnpm check` command, inspect what it runs rather than assuming it includes every required check.

Record pre-existing failures separately from failures introduced during F26.

Do not fix failures by weakening compiler settings, lint rules, validation, or test assertions.

## 4. Start the actual application

Use the established native Node.js and pnpm frontend development workflow.

Inspect package scripts to determine the correct command.

Start the application using the existing development configuration.

Do not assume a port without checking the actual running application.

The frontend must be usable without:

- Docker.
- PostgreSQL.
- Production Google OAuth credentials.
- Production GitHub OAuth credentials.
- 9Router API credentials.
- Midtrans credentials.
- External background workers.
- Actual CLI agents.

Keep external integrations dormant.

If application startup fails, investigate and fix genuine frontend startup defects before proceeding.

Do not introduce a new project initialization process.

## 5. Actual browser requirement

Use the available browser automation environment.

Prefer the repository's existing Playwright setup.

Use an available browser-control or browser-development tool where appropriate.

The agent must actually:

- Navigate to pages.
- Interact with controls.
- Fill fields.
- Open menus.
- Open and close dialogs.
- Change viewport dimensions.
- Switch appearance.
- Inspect rendered content.
- Capture screenshots.
- Inspect browser console output.
- Inspect failed requests.
- Observe loading and recovery states.
- Verify persistence after reload.
- Verify clipboard and download behavior where supported.

Do not simulate browser testing by reading component source files.

Do not fabricate screenshots, console results, test outcomes, or browser interactions.

If browser tooling is unavailable, resolve the genuine environment limitation where practical using the existing supported Playwright tooling.

Do not disable browser security protections to make tests pass.

If the environment cannot run a particular browser test, mark it Blocked or Not verified and explain why.

Do not report that test as passing.

## 6. Browser and viewport matrix

Primary browser:

```text
Chromium
```

Additional compatibility browsers, where available:

```text
Firefox
WebKit
```

Use the source-aligned viewport matrix.

| Device | Width | Height |
|---|---:|---:|
| Desktop reference | 1440 | 900 |
| Compact Desktop | 1280 | 800 |
| Wide Desktop | 1920 | 1080 |
| Tablet reference | 768 | 1024 |
| Tablet landscape | 1024 | 768 |
| Mobile reference | 390 | 844 |
| Small Mobile | 320 | 568 |
| Wide Mobile | 430 | 932 |

The 1440, 768, and 390 widths correspond to the main approved source references.

The other sizes are additional robustness checks.

Do not require every combination to have a separately designed FigCraft frame.

Test relevant source-specific viewport dimensions where they differ.

For long public pages, use a normal viewport and full-page screenshots or sectional comparisons.

Do not force the browser viewport height to equal an entire long design artboard.

Verify both Light and Dark.

Also verify System appearance using controlled browser color-scheme preferences.

---

# Part B — FigCraft Visual Verification

## 7. Authoritative source archives

Use the actual original FigCraft files.

Reference Git blob identities:

```text
public.figcraft
19b27d1babb94316fd3360040502277370e8e310

user.figcraft
081bffb2adfddf16ea4c1ff0c1108d83f6d7c2fe

admin.figcraft
50141c34d02db1e7ad94abbe4d436c5b706dc4a3
```

If newer owner-approved archives are present, use the newer approved source.

Do not overwrite newer archives with these reference versions.

Inspect actual `document.json` data.

Use the existing F02 source manifest and F25 source-coverage matrix.

Do not rely exclusively on earlier prompt descriptions.

## 8. Complete source inventory

### Public Website

| Page | Page ID | Frame count |
|---|---:|---:|
| Global Navigation | 23223 | 20 |
| Landing | 764 | 8 |
| Pricing | 763 | 10 |
| Help Center | 14529 | 8 |
| Help Article | 15384 | 12 |
| Changelog | 17467 | 14 |
| Contact | 18356 | 18 |
| Authentication | 23932 | 28 |
| Onboarding | 24711 | 30 |
| Legal | 20426 | 28 |
| 404 Page | 22047 | 10 |

Total: 186 frames.

### User Application

| Page | Page ID | Frame count |
|---|---:|---:|
| Dashboard | 26863 | 28 |
| Idea & Discovery | 28681 | 64 |
| Tech Stack | 30858 | 56 |
| Feature Canvas | 32930 | 40 |
| PRD Editor | 37616 | 40 |
| Acceptance Criteria | 39056 | 28 |
| Task Workspace | 43089 | 28 |
| Implement & Export | 44903 | 28 |
| Account Settings | 45531 | 30 |
| Plan & Billing | 46460 | 48 |

Total: 390 frames.

### Admin Application

| Page | Page ID | Frame count |
|---|---:|---:|
| Admin Overview | 47473 | 14 |
| Users Management | 49188 | 14 |
| Subscriptions | 49189 | 8 |
| Transactions & Plans | 49190 | 14 |
| AI Operations | 49191 | 6 |
| System Health & Audit Logs | 49192 | 8 |
| Data Management & Feedback | 49193 | 6 |

Total: 70 frames.

Combined inventory:

```text
646 product top-level frames

323 Light frames
323 Dark frames

28 product source pages

48 additional top-level Design System sections
```

Every frame must be accounted for in the final coverage inventory.

However, do not interpret all frames as independent application routes.

A frame may represent a page, dialog, responsive variant, component, loading state, recovery state, motion annotation, illustration, or design note.

Map each frame to its actual runtime responsibility.

## 9. Reference rendering strategy

Obtain actual FigCraft frame renders through the available approved design tooling where supported.

Use original frame exports, an existing repository rendering utility, or an available compatible FigCraft renderer.

Preserve the original archives.

Do not modify FigCraft references to make the implementation appear correct.

Do not generate replacement reference images and present them as the original designs.

An archive thumbnail is not sufficient evidence for all contained artboards.

If a frame cannot be rendered directly:

- Inspect its original node hierarchy.
- Inspect dimensions, transforms, layout properties, typography, colors, borders, vector data, and visible text.
- Compare those properties against the actual browser-rendered implementation.
- Record the comparison as structural rather than full image-based verification.
- Mark exact visual parity as unverified for that frame.

Do not claim pixel-perfect comparison when no actual reference image was available.

## 10. Visual comparison procedure

For each applicable representative page or interaction:

1. Resolve the source frame ID.
2. Resolve the actual application route.
3. Prepare the corresponding synthetic scenario.
4. Set the correct viewport.
5. Set the correct appearance.
6. Wait for relevant fonts, data, and layout to settle.
7. Capture the current browser rendering.
8. Compare it with the actual source reference.
9. Inspect meaningful discrepancies.
10. Implement a targeted fix.
11. Capture the corrected result.
12. Verify related responsive and Dark counterparts.

Use consistent data, viewport, browser scale, and font conditions.

Do not compare an empty application state with a populated source frame and classify every resulting difference as a layout defect.

Distinguish legitimate dynamic-content variation from incorrect implementation.

Do not use an arbitrary global pixel-difference threshold as a substitute for visual inspection.

For applicable stable rendered references, screenshot regression testing may support the comparison.

Do not automatically approve newly generated snapshots merely because they represent the current implementation.

## 11. Visual inspection criteria

Inspect:

- Typography family, size, weight, line height, and hierarchy.
- Correct font loading.
- Page background.
- Surface colors.
- Text contrast.
- Accent treatment.
- Sidebar dimensions.
- Header and topbar height.
- Content widths.
- Horizontal padding.
- Vertical spacing.
- Grid alignment.
- Table density.
- Input and button dimensions.
- Border colors and radius.
- Dialog sizing.
- Shadows where source-supported.
- Icon consistency.
- Original artwork.
- Sticky positioning.
- Overflow.
- Content wrapping.
- Responsive behavior.
- Light and Dark equivalents.
- Interaction states.

Use actual design values.

Do not force all components to share identical styling when the approved source establishes intentional differences.

Do not redesign the application.

---

# Part C — Public Website Browser QA

## 12. Global Navigation

Source references include:

```text
23224 — Desktop Navbar / Default
23248 — Product Dropdown
23343 — Resources Dropdown
23398 — Active States
23445 — Tablet Navigation
23500 — Mobile Navbar / Closed
23514 — Mobile Navbar / Open
23544 — Mobile Product Expanded
23635 — Mobile Resources Expanded
23692 — Reusable Navigation Components
```

Verify:

- Correct logo and navigation placement.
- Product menu interaction.
- Resources menu interaction.
- Actual destination links.
- Pricing navigation.
- FAQ navigation.
- Log in.
- Get started.
- Active states.
- Outside-click dismissal.
- Escape dismissal.
- Keyboard operation.
- Mobile menu opening and closing.
- Mobile expanded submenu behavior.
- Scroll behavior.
- Correct navigation after authentication.
- Consistent appearance.

Check that opening one overlay does not cause incompatible duplicate overlays.

Do not add new navigation destinations.

## 13. Landing Page

Source references:

```text
11893 — Landing Desktop
12984 — Landing Tablet
13550 — Landing Mobile
7634  — Motion Annotations
```

Verify every implemented Landing section.

Inspect actual:

- Hero.
- Idea composer.
- Suggested ideas.
- Product demonstration.
- Planning workflow.
- Feature showcase.
- Revision demonstration.
- Agent integration showcase.
- Technology categories.
- Pricing preview.
- FAQ.
- Final CTA.
- Shared footer.

Check section ordering, typography, alignment, artwork, and responsive layout against the original source.

Test composer:

- Empty input.
- Focus.
- Suggested idea selection.
- Manual text entry.
- Submit.
- Authentication handoff.
- Loading and cancellation where applicable.
- Returning to the previous state.

Verify the entered idea survives the required authentication and onboarding process.

No project should be created until the intended explicit project-start action.

Check product demo playback and pause.

Check technology-category switching.

Check FAQ expansion, particularly the one-open-item Mobile behavior established by the source.

Do not replace original approved product artwork with generic stock imagery.

## 14. Pricing

Source references:

```text
7702 — Pricing Placeholder Notes
7778 — Pricing Desktop
8523 — Pricing Yearly State
8580 — Pricing Tablet
9186 — Pricing Mobile
```

Verify:

- Free, Pro, and Max cards.
- Monthly and yearly selection.
- Actual supported comparison information.
- Shared FAQ.
- Plan CTA destinations.
- Authentication handoff.
- Plan-selection intent.
- Existing authenticated account behavior.
- Mobile card layout.
- Comparison-table readability.
- Dark appearance.

Preserve unresolved commercial values.

Do not invent actual prices, annual discounts, allowance quantities, or per-operation consumption costs.

Do not interpret an illustrative administrator catalog as approved production pricing.

Do not activate subscription entitlement through a Pricing CTA.

## 15. Help Center and Help Articles

Verify the source-backed:

- Search.
- Category navigation.
- Search results.
- Empty results.
- Article navigation.
- Documentation sidebar.
- Table of Contents.
- Related articles.
- Article feedback.
- Feedback submission state.
- Mobile navigation.

Check that Table of Contents links target actual section identifiers.

Inspect sticky sidebar behavior.

Test direct navigation to a valid article and an invalid article.

An invalid article must not silently show unrelated content.

Verify search does not return fictional article results.

Do not claim article feedback was sent to a real backend.

## 16. Changelog and Contact

Changelog:

- Release filters.
- Filtered state.
- Empty state.
- Actual release content.
- Product artwork.
- Responsive wrapping.
- Navigation.

Contact source states include:

```text
18787 — Topic Selected
18820 — Validation Error
18882 — Submitting
18923 — Submission Error
18961 — Success
```

Test:

- Valid topic selection.
- Invalid required fields.
- Invalid email.
- Valid synthetic form input.
- Submit.
- Duplicate submit protection.
- Submitting state.
- Mock submission success.
- Mock submission failure.
- Retry.
- Preservation of recoverable form input.

Do not send actual email or external contact requests.

Feedback must accurately represent simulated submission.

## 17. Legal and 404

Inspect:

```text
21798 — Legal Design Notes
22048 — 404 Desktop
22353 — 404 Tablet
22646 — 404 Mobile
22874 — Custom Illustration
```

Verify the three shared legal pages.

The source establishes:

```text
Desktop legal layout:

200px legal navigation
704px reading column
200px table of contents
```

Use the actual responsive implementation.

Test:

- Legal navigation.
- Active section.
- Table of Contents scrolling.
- Sticky behavior.
- Shared footer boundary.
- Mobile navigation.
- Contact support navigation.

Preserve provisional legal content.

Do not invent legal company details, actual governing law, processor disclosures, retention periods, or refund windows.

Verify invalid routes resolve the approved 404 experience.

Ensure Back or return actions navigate to a meaningful valid destination.

---

# Part D — Authentication, Onboarding, and Entry Flows

## 18. Authentication states

Source references include:

```text
23933 — Login Desktop
24065 — Register Desktop

24197 — Google Loading
24250 — GitHub Loading
24306 — Authentication Error
24361 — Network Error
24416 — Account Conflict
```

Verify both Login and Register on Desktop, Tablet, and Mobile.

Test the existing simulated Google and GitHub authentication paths.

Verify:

- Correct provider button.
- Loading state.
- Successful mock authentication.
- Authentication error.
- Network failure.
- Account-conflict recovery.
- Duplicate submission protection.
- Existing account behavior.
- Session restoration.
- Logout.

Do not enter real credentials.

Do not connect actual OAuth services.

Do not invent a new password-based login flow.

## 19. Onboarding

Verify all three approved onboarding stages:

```text
Step 01 — About You
Step 02 — Your Coding Workflow
Step 03 — Project Preferences
```

Inspect actual six question groups and their supported selection controls.

Test:

- Single selection.
- Multiple selection.
- Applicable custom answers.
- Back.
- Next.
- Skip.
- Progress indicators.
- Saving preferences.
- Save failure.
- Retry.
- Returning user.
- Refresh behavior.
- Existing preference preservation.

Use:

```text
26039 — Selection States
26056 — Progress States
26088 — Saving Preferences
26255 — Save Error
```

Verify onboarding completion does not automatically create duplicate accounts or projects.

## 20. Complete Landing-to-project journey

Execute an actual browser flow:

```text
Public Landing
    ↓
Enter a new project idea
    ↓
Get started / Start planning
    ↓
Mock authentication
    ↓
Onboarding if required
    ↓
Idea Composer with carried-over idea
    ↓
Explicit Start planning
    ↓
Project draft
```

Use a new synthetic idea that is not the default Fintrack fixture.

For example, a campus equipment reservation application.

Verify the generated project context reflects that new idea.

Do not allow every new project to become Fintrack.

Confirm:

- One stable project ID.
- One account owner.
- Correct initial data.
- Correct route.
- Recoverable failure behavior.
- No duplicate project creation.

Repeat the relevant flow after a page refresh.

## 21. Authentication boundaries

Test independently:

- Unauthenticated visitor.
- Ordinary authenticated mock user.
- Restricted synthetic account.
- Configured administrative mock identity.

Verify direct protected-route navigation.

Verify logout removes the active mock session.

Verify ordinary authenticated users receive Access Denied when attempting to open administrative routes.

Do not present client-side guard testing as production authentication or security verification.

---

# Part E — Project Library and Project Lifecycle

## 22. Dashboard

Source references:

```text
26864 — All Projects Desktop
27136 — All Projects Tablet
27369 — All Projects Mobile
27522 — Archived Projects
27661 — Empty Project Library
27755 — Empty Archive
27971 — Mobile Navigation
28089 — Search Results
28204 — No Search Results
28276 — Loading
28394 — Project Library Error
28463 — Project Management States
```

Verify:

- Project cards.
- Artifact previews.
- Actual project metadata.
- Create project.
- Resume project.
- Search.
- Search clear.
- Empty library.
- Empty archive.
- No search results.
- Loading.
- Retrieval failure.
- Retry.
- Mobile navigation.

Check that the approved project library does not become an unrelated analytics dashboard.

## 23. Project management interactions

Execute:

1. Create a synthetic project.
2. Rename it.
3. Open its saved planning stage.
4. Return to the library.
5. Archive it.
6. Verify it appears in Archived Projects.
7. Restore it.
8. Verify the same ID returns to the active library.
9. Exercise the approved deletion confirmation.
10. Exercise Undo where supported.

Verify stable identities.

Archive and Restore must not duplicate the project.

Rename must not break its artifact relationships.

Deletion must not affect another project or account.

Use isolated test data for destructive scenarios.

Do not delete the user's actual existing local projects during QA.

---

# Part F — Initial Planning Browser QA

## 24. Idea Composer and Analysis

Inspect:

```text
28682 — Idea Composer Empty
28748 — Idea Composer Filled
28814 — Landing Idea
28990 — Analysis Loading
29039 — Analysis Failed
29075 — Analysis Cancelling
```

Test:

- Empty composer.
- Filled composer.
- Suggested idea.
- Landing carry-over.
- Valid submission.
- Disabled invalid submission.
- Mock analysis.
- Cancel.
- Retry.
- Navigation away during analysis.
- Reload recovery where supported.

Verify a stale analysis result cannot overwrite a newer project idea.

Verify failed and cancelled operations preserve appropriate project data.

## 25. Discovery questions

Inspect all six representative question designs:

```text
29125 — Product Scope
29227 — Target Users
29301 — Core Functionality
29370 — Account & Access Model
29440 — Product Priorities
29502 — Additional Requirements
```

Verify actual controls and answer behavior.

Test:

- Single choice.
- Multiple selection.
- Custom answer.
- Explicit uncertainty where supported.
- Optional free text.
- Back and Next.
- Answer persistence.
- Required-answer validation.
- Follow-up loading.
- Save failure.
- Offline recovery.

Do not require optional inputs unnecessarily.

Verify the question set corresponds to the actual synthetic project category.

## 26. Discovery review and resume

Inspect:

```text
29551 — Review Answers
29631 — Edit Answer
29713 — Update Idea Confirmation
30331 — Custom Answer Expanded
30407 — Follow-up Loading
30446 — Answer Saving Error
30521 — Network Interruption
30568 — Resume Draft
30630 — Insufficient AI Usage
30672 — Exit Confirmation
```

Execute:

- Review completed answers.
- Edit an earlier answer.
- Verify the updated answer appears in review.
- Save and exit.
- Resume the same project.
- Update the original idea.
- Confirm or cancel the change.
- Continue to Technology Stack.

Verify committed answers and editable drafts remain distinct.

Do not create another project when revisiting Discovery.

## 27. Technology Stack

Inspect:

```text
30859 — Recommended Stack
31024 — Expanded Reasoning
31202 — Modified Stack
31376 — Manual Selection
31458 — Partial Recommendation
31609 — Mobile Application Stack
31733 — Backend API Stack
```

Test:

- Recommended stack.
- Expanded recommendation reasoning.
- Manual selection.
- Modified recommendation.
- Partial recommendation.
- Different project types.
- Technology categories.
- Current selection.
- Save and return.

Check that recommendations and selected technologies remain associated with the actual committed requirements.

## 28. Technology selection and comparison

Inspect:

```text
31866 — Frontend Selection Dialog
31903 — Framework Selection Dialog
31947 — Database Selection Dialog
32002 — ORM Selection Dialog
32036 — Technology Details
32065 — Search Results
32092 — Search Empty
32112 — Add Technology Category
32129 — Custom Technology Form
32148 — Database Comparison
32210 — Framework Comparison
32266 — Compatibility States & Resolution
```

Test:

- Technology search.
- Selection.
- Technology detail.
- Compare actual selected technologies.
- Empty search.
- Add category.
- Add custom technology.
- Compatibility warning.
- Compatibility resolution.
- Cancel and restore previous selection.

Do not present unknown or custom technology compatibility as a verified guarantee.

Do not modify Specenter's installed dependencies when selecting technologies for a planned project.

## 29. Technology Stack recovery

Inspect:

```text
32309 — Preparing Tech Stack
32361 — Recommendation Failure
32401 — Generating Features
32455 — Feature Generation Failure
32809 — Recovery States
```

Test:

- Recommendation loading.
- Cancel where supported.
- Recommendation failure.
- Retry.
- Save failure.
- Network interruption.
- Changed requirements.
- Refresh recommendations.
- Conditional insufficient usage.
- Feature generation success.
- Feature generation failure.

Verify manual selections remain recoverable after refreshing recommendations.

Verify accepted feature generation uses the correct project and committed stack.

---

# Part G — Feature Canvas Browser QA

## 30. Feature Canvas interaction coverage

Use the complete source page:

```text
32930 — 04 · Feature Canvas
```

Inspect representative Desktop, Tablet, Mobile, Inspector, Outline, multi-selection, large-project, auto-layout, collapsed-branch, and recovery states.

Use additional source references:

```text
35456 — Hierarchy Interactions, Context Menus, Search & Dialogs
35609 — Before Auto Layout
36038 — After Auto Layout
36464 — Collapsed Branch
36865 — Tablet
37171 — Mobile
37221 — Mobile Inspector
37241 — Mobile Hierarchy Outline
37274 — Recovery States
37318 — Generating PRD
37362 — PRD Generation Failed
37390 — Cancelling Generation
37431 — Insufficient AI Usage
```

## 31. Canvas navigation and input devices

Perform actual browser interactions.

Verify:

- Canvas pan.
- Zoom in.
- Zoom out.
- Zoom controls.
- Fit to view.
- Zoom to selection.
- Node selection.
- Multi-selection.
- Deselect.
- Keyboard navigation where supported.
- Inspector opening and closing.
- Hierarchy outline.
- Search and focus.

Test mouse, wheel, and trackpad-equivalent input events.

Check:

- Unintended simultaneous pan and zoom.
- Browser page scrolling while interacting with the canvas.
- Excessive zoom sensitivity.
- Incorrect wheel handling.
- Pointer drag conflicts.
- Selection loss during navigation.
- Canvas movement after opening or closing side panels.

Follow the established F13 gesture contract.

Do not invent a new gesture model.

If physical trackpad testing is unavailable, use supported browser wheel-event simulation and document that physical-device verification remains unperformed.

## 32. Hierarchy mutation

Verify actual:

- Add module.
- Add feature.
- Add subfeature.
- Rename.
- Edit details.
- Duplicate.
- Move to valid parent.
- Delete.
- Undo.
- Expand all.
- Collapse all.
- Collapse branch.
- Search.
- Context menu.

Validate hierarchy constraints.

Do not allow invalid parent relationships or accidental hierarchy corruption.

Deleting a module must affect only the intended descendants according to the documented confirmation behavior.

Undo must restore the appropriate previous hierarchy.

## 33. Auto layout and performance

Test ELK-based auto layout with:

- Small hierarchy.
- Representative normal hierarchy.
- Larger synthetic hierarchy.
- Collapsed branches.
- Selected nodes.
- Manually repositioned nodes.

Verify:

- Stable node identities.
- Correct parent-child edges.
- No inappropriate node overlap.
- Readable placement.
- Valid bounds.
- Appropriate fitting.
- Responsiveness during layout computation.

Check that layout-only changes do not mark semantic requirements as changed.

Do not reset every graph position after unrelated UI changes.

Measure actual browser responsiveness where practical.

Do not fabricate frame-rate results.

## 34. Feature Canvas recovery and PRD handoff

Test:

- Empty hierarchy.
- Partial generation.
- Retry missing groups.
- Invalid parent.
- Changed requirements.
- Save failure.
- Connection interruption.
- Load failure.
- Conditional insufficient usage.
- Generate PRD.
- Cancel generation.
- Failed generation.
- Successful generation.

Manual hierarchy editing must remain available under the documented usage-limit policy.

Verify PRD receives the correct committed feature hierarchy.

---

# Part H — PRD Editor Browser QA

## 35. Workspace composition

Inspect:

```text
37617 — PRD Default
37741 — AI Assistant Closed
37845 — TOC Closed
37942 — Focused Editing
38019 — Active Conversation
38149 — Document Editing
38211 — AI Assistant States
```

Verify:

- Project identity.
- Workspace navigation.
- Table of Contents.
- Document reading and editing column.
- AI Assistant.
- Applicable panel toggles.
- Focused editing.
- Toolbar.
- Save state.
- Project Context.

Check for unnecessary duplicated sidebars, navigation, and headings.

## 36. Tiptap editing

Perform actual browser editing operations.

Verify:

- Text insertion.
- Text selection.
- Heading editing.
- Lists.
- Paragraphs.
- Supported formatting.
- Undo.
- Redo.
- Keyboard shortcuts.
- Paste.
- Long content.
- Selection preservation.
- Save behavior.
- Reload recovery.

Inspect:

- Cursor jumping.
- Unexpected focus loss.
- Editor remounts.
- Content duplication.
- Broken formatting.
- Text escaping.
- Horizontal overflow.
- Toolbar interaction.
- Document scrolling.

Use the supported Tiptap extension inventory.

Do not add unrelated rich-text capabilities.

Do not replace the editor with a textarea.

## 37. AI Assistant and diff

Inspect:

```text
38257 — Unified Diff Review
38358 — Side-by-side Comparison
```

Test:

1. Enter a revision instruction.
2. Submit a deterministic mock AI request.
3. Inspect its loading state.
4. Inspect the generated proposal.
5. Open Unified Diff.
6. Open Side-by-side Comparison.
7. Apply the proposal.
8. Verify committed document changes.
9. Generate another proposal.
10. Discard it.
11. Verify original content remains intact.

Test stale proposal behavior by changing committed content after proposal generation.

The stale proposal must not silently overwrite newer edits.

Verify cancellation and failure preserve previous conversation and committed document state.

Do not contact an actual AI provider.

## 38. Version History

Inspect:

```text
38455 — Historical Preview
38536 — Version Comparison
38607 — Restore Confirmation & Error
38616 — Project Context & Artifact Navigation
```

Test:

- Open Version History.
- Select a historical version.
- Preview.
- Compare.
- Restore confirmation.
- Cancel restoration.
- Successful restoration.
- Restoration failure.

Verify historical preview does not accidentally alter committed content.

Verify historical versions remain available after restoration.

Verify meaningful PRD changes produce applicable downstream review indications.

## 39. Responsive PRD and recovery

Inspect:

```text
38682 — PRD Tablet
38758 — PRD Mobile
38783 — Mobile AI Assistant
38801 — Mobile Diff
38815 — Recovery States
38857 — Generating Acceptance Criteria
38902 — AC Generation Failed
```

Verify:

- Responsive editor.
- Mobile navigation.
- Mobile assistant.
- Mobile diff.
- Keyboard viewport behavior.
- Loading.
- Save error.
- Document retrieval error.
- AI request failure.
- Offline editing.
- Conditional insufficient usage.
- AC generation.

Verify the next artifact receives the correct current PRD revision.

---

# Part I — Acceptance Criteria Browser QA

## 40. Acceptance Criteria workspace

Use:

```text
39056 — 06 · Acceptance Criteria
```

Representative references:

```text
39057 — Default
39195 — AI Assistant Open
39353 — Outline Closed
39454 — Focused Editing
39558 — Large Project
39711 — Criterion Management, Filter & Search
39768 — Traceability & Coverage
39793 — Structured Diff
39892 — Version History
39971 — Tablet
40071 — Mobile
40104 — Recovery States
40140 — Generating Implementation Tasks
40183 — Task Generation Failed
```

Test:

- Criteria outline.
- Search.
- Filters.
- Add criterion.
- Edit criterion.
- Duplicate and delete where supported.
- Structured Given–When–Then fields.
- Validation.
- Requirement reference.
- Source Requirement preview.
- Open in PRD.
- Coverage calculation.
- Missing criteria generation.

Verify coverage derives from actual feature and criterion relationships.

Do not hardcode the illustrative source coverage values.

## 41. Criteria proposals and history

Test:

- AI revision.
- Structured diff.
- Apply.
- Discard.
- Version History.
- Historical preview.
- Restoration.
- Save failure.
- Partial generation.
- Retry missing groups.
- Empty criteria collection.

Ensure a failed generation does not erase existing valid criteria.

Ensure pending proposals do not appear as committed criteria.

Verify task generation consumes the actual current reviewed criteria and requirements.

---

# Part J — Task Workspace Browser QA

## 42. Task views

Use the actual F16 implementation and source references:

```text
43090 — Canvas Default
43285 — Selected Task
43513 — AI Assistant Open
43725 — List Default
43833 — List Selected Task
43975 — Kanban Initial
44069 — Active Implementation
44188 — Kanban Selected Task
44341 — All Tasks Done
44436 — Implementation Dropdown
44645 — Context Menu, CLI Sync & Recovery
44700 — Graph Diff
44764 — Tablet
44832 — Mobile Kanban
```

Verify Canvas, List, and Kanban.

Every view must use the same canonical task IDs, descriptions, dependencies, statuses, and applicable review state.

## 43. Task mutations

Perform actual:

- Add task.
- Edit task.
- View task details.
- Show in Canvas.
- Duplicate.
- Split.
- Delete.
- Add dependency.
- Remove dependency.
- Change status.
- Undo.
- AI revision.
- Graph diff.
- Apply.
- Discard.

A task created in one view must appear in the other relevant views.

A status change must propagate without requiring a full application reload.

Deleting a task must not leave invalid references.

## 44. Task graph validation

Test:

- Valid dependency.
- Self-dependency.
- Duplicate dependency.
- Cyclic dependency.
- Parallel independent tasks.
- Dagre layout.
- Graph fit.
- Selection.
- Node positioning.
- Large task plan.

Verify invalid dependencies are rejected appropriately.

Do not let layout operations mutate task semantics.

Inspect pointer interaction, graph rendering, and edge readability.

## 45. Kanban interaction

Perform actual drag-and-drop where supported by the existing implementation.

Verify:

- Moving a task between status columns.
- Task status updates.
- Column counts.
- Task detail.
- Scrolling.
- Empty columns.
- All tasks done.
- Mobile interaction.
- Keyboard-accessible status changes.

Inspect the approved dependency warning.

When a user marks a task Done with incomplete prerequisites, preserve the established warning and confirmation policy.

Do not introduce an unauthorized stricter workflow.

## 46. Upstream review and CLI progress

Generate a task plan and mark an applicable task Done.

Then modify an upstream requirement through the real workspace.

Verify:

- Applicable Needs Review state.
- Existing task content remains available.
- Existing execution status remains preserved.
- Review navigation resolves the actual affected task.

Test accepted simulated CLI progress events.

Verify:

- Correct project.
- Correct task.
- Correct status.
- Duplicate event protection.
- Expired authorization.
- Project mismatch.
- Preservation of current progress on failure.

Do not execute actual CLI software.

---

# Part K — Implement with AI and Export QA

## 47. Implementation handoff

Inspect:

```text
44904 — Initial Setup
44954 — Returning User
45002 — Project Access Confirmed
45049 — Expanded Project Prompt
45085 — CLI Setup States & Handoff Feedback
45348 — Tablet
45393 — Mobile
```

Verify:

- Implementation availability.
- Initial setup.
- Returning-user state.
- Copy setup instructions.
- Mock authorization.
- Check status.
- Authorization failure.
- Expired connection.
- Project mismatch.
- Reconnect.
- Expanded project prompt.
- Copy project prompt.

The actual project prompt must use committed project artifacts and the current task plan.

Do not hardcode Fintrack.

Do not include unaccepted AI proposals.

Verify the actual clipboard contents where browser tooling supports clipboard verification.

Do not execute copied setup commands.

Do not install or invoke external coding agents.

## 48. Actual file export

Inspect:

```text
45120 — All Artifacts Selected
45168 — Selected Artifacts
45216 — Single Markdown
45264 — File Content Preview
45294 — Export Ready
45312 — Export Validation & Recovery
45418 — Export Mobile
```

Perform actual browser downloads using the existing export feature.

Verify:

- Individual artifact selection.
- All available artifacts.
- Selected artifact subset.
- Combined Markdown.
- Markdown package or ZIP.
- File preview.
- Filename.
- File extension.
- MIME type where observable.
- Actual file contents.
- Preparing state.
- Cancel.
- Export failure.
- Retry.

Do not consider export verified solely because a download callback was invoked.

Inspect actual downloaded bytes or extracted files.

Verify the downloaded artifact contents match the selected committed project content.

For ZIP exports, inspect the archive entries and their actual content.

Test:

- No selected artifacts.
- Ungenerated Tasks.
- Unsaved changes.
- Export last saved version.
- Save and continue.
- Pending AI proposal.

Manual exports must not consume AI usage.

---

# Part L — Account Settings and Billing QA

## 49. Account Settings

Use:

```text
45531 — 09 · Account Settings
```

Verify:

- Settings Shell.
- Account Dropdown.
- Actual current profile.
- Google and GitHub identity variants.
- Name editing.
- Form validation.
- Save success.
- Save failure.
- Sign-in information.
- Loading.
- Unavailable state.
- Tablet.
- Mobile.

Ensure current-account updates propagate to applicable profile presentations.

Do not rewrite historical invoice or audit snapshots.

## 50. Account deletion

Inspect:

```text
46044 — Deletion Confirmation
46133 — Deletion States
46354 — Delete Account Mobile
```

Use a disposable synthetic account.

Test:

- Open deletion confirmation.
- Cancel.
- Incorrect confirmation.
- Exact DELETE confirmation.
- Active subscription notice.
- Manage in Plan & billing.
- Pending deletion.
- Deletion failure.
- Successful simulated deletion.
- Session termination.
- Applicable scoped local-data behavior.

Do not delete the user's actual account or unrelated projects.

Do not claim actual provider account removal, financial cancellation, or legal data erasure.

## 51. Plan & Billing

Inspect:

```text
46461 — Free Plan
46505 — Active Paid Subscription
46584 — Subscription Ending
46640 — Expired Subscription
46701 — Monthly Usage States
46752 — Contextual Usage Limit
66036 — Add Extra Usage
46804 — Manage Plan
46850 — Plan Selection
46911 — Confirmations
```

Test:

- Free account.
- Active paid account.
- Ending subscription.
- Expired subscription.
- Monthly allowance.
- Extra usage.
- Plan selection.
- Applicable cancellation.
- Resume.
- Renewal intent.
- Upgrade intent.
- Extra usage purchase intent.

Preserve existing documented prototype policies.

Do not finalize unresolved commercial values.

## 52. Usage-limit journeys

Test conditional insufficient usage from each applicable AI-assisted feature.

Verify:

- Correct account eligibility.
- Correct recovery action.
- Free upgrade path.
- Eligible paid extra usage path.
- Expired subscription recovery.
- Continue editing manually.
- Return to the original workspace.
- Preservation of pending user input where applicable.

Verify manual editing, manual task management, and export remain usable.

Do not automatically replay an obsolete AI request when returning from billing.

Do not introduce an intrusive usage confirmation before every operation.

## 53. Checkout and payment lifecycle

Inspect:

```text
46961 — Subscription Checkout
66097 — Extra Usage Checkout
46999 — Payment Pending
47016 — Payment Successful
47041 — Activation, Failed & Expired States
47072 — Invoice Detail
47099 — Billing History States
```

Run separate isolated mock scenarios for:

- Initial subscription.
- Upgrade.
- Renewal.
- Extra usage purchase.
- Payment pending.
- Payment confirmation.
- Activation pending.
- Successful activation.
- Activation failure.
- Payment failure.
- Payment expiry.
- Status-check failure.
- Retry.

Verify exact purchase identity and immutable demo quote.

Verify no entitlement appears before the applicable successful fulfillment.

Do not collect financial credentials.

Do not contact Midtrans.

## 54. Payment idempotency

Perform repeated interactions:

- Double-click Checkout.
- Reload pending payment.
- Reopen the same payment route.
- Check status repeatedly.
- Retry activation repeatedly.
- Reopen the successful payment.
- Switch appearance during a pending operation.
- Navigate away and return.

Verify:

- No unintended duplicate payment attempt.
- No duplicate allowance.
- No duplicate extra usage.
- No duplicate invoice.
- Correct historical transaction.
- Preservation of unrelated account data.

Use actual persisted fixture records to verify the resulting state.

Do not rely solely on the button becoming disabled.

## 55. Billing History and invoice download

Verify:

- Canonical history.
- Actual payment status.
- Fulfillment distinction.
- Pagination.
- Empty history.
- Invoice unavailable.
- Invoice navigation.
- Actual invoice download.
- Historical amount consistency.
- Historical billed-to consistency.
- Historical purchase quantity consistency.

Inspect downloaded invoice content.

Verify file extension and content format match.

Verify explicit prototype invoice identification.

Do not claim a real payment or legal invoice was generated.

Inspect billing recovery and responsive references:

```text
47132 — Billing Loading
47158 — Billing Errors
47206 — Tablet
47267 — Mobile Billing
47303 — Mobile Plan Selection
47332 — Mobile Checkout
47353 — Mobile History
```

---

# Part M — Admin Application Browser QA

## 56. Administrative access and shell

Inspect:

```text
47474 — Expanded Shell & Account Dropdown
47545 — Collapsed Navigation
47597 — Access Denied
47603 — Overview
47728 — Empty & Unavailable
48975 — Tablet Overview
49043 — Mobile Overview
```

Verify:

- Actual administrative mock identity.
- Ordinary account denial.
- Unauthenticated recovery.
- Direct nested-route navigation.
- Expanded sidebar.
- Collapsed sidebar.
- Active navigation.
- Topbar.
- Account Dropdown.
- Account settings.
- Open Specenter.
- Logout.
- Mobile navigation.
- Light and Dark.

Do not expose a public role-switching control.

Do not claim production authorization.

## 57. Admin Overview

Verify:

- Total users.
- Active paying subscribers.
- Revenue.
- New users.
- Reporting period.
- Revenue chart.
- Needs Attention.
- Recent Transactions.

Validate actual synthetic fixture calculations.

Verify all four Needs Attention destinations:

```text
Pending payments → Transactions
Failed generations → AI Operations
CLI sync failures → System Health
Subscriptions ending → Subscriptions
```

Check count and destination consistency.

Verify period changes do not incorrectly alter all-time metrics.

Verify unavailable metrics are not displayed as zero.

## 58. Users Management

Inspect:

```text
47740 — User List
47851 — Filtered & Bulk Selection
47946 — User Detail
48022 — Restriction Dialogs & Tabs
49010 — Users Tablet
49058 — Users Mobile
49079 — User Detail Mobile
```

Test:

- Search.
- Plan filter.
- Account-status filter.
- Sorting.
- Numbered pagination.
- Page-size selection.
- Current-page bulk selection.
- Clear selection.
- Bulk confirmation.
- Partial success.
- User Detail.
- Overview tab.
- Subscription tab.
- Transactions tab.
- Account History.
- Back to list.

Perform account restriction tests using disposable synthetic records.

Verify:

- Suspend.
- Suspension duration.
- Required reason.
- Ban.
- Exact BAN confirmation.
- Restore access.
- Permission denied.
- Failure recovery.

Verify account restriction does not automatically change subscription or historical payment state.

## 59. Subscriptions Management

Inspect:

```text
48073 — Subscription List
48171 — Subscription Detail
48244 — Actions & Usage Correction
49089 — Mobile Subscriptions
```

Test:

- Search.
- Filters.
- Expiration scope.
- Sorting.
- Pagination.
- Subscription Detail.
- Linked transaction.
- Grant subscription.
- Change plan.
- Extend.
- Revoke.
- Correct monthly usage.

Verify:

- Paid versus Granted distinction.
- Grant does not create payment or revenue.
- Extend does not arbitrarily reset monthly usage.
- Revoke does not ban the account.
- Historical financial records remain preserved.
- Usage correction requires the approved review and confirmation.
- Correction targets the correct allowance period.
- Extra usage remains unchanged.
- Relevant administrative event is recorded.

## 60. Transactions and reconciliation

Inspect:

```text
48280 — Transaction List
48375 — Detail & Reconciliation
49106 — Mobile Transactions
```

Test:

- Transaction ID search.
- Email search.
- Payment-status filter.
- Purchase-type filter.
- Date-range filter.
- Sorting.
- Pagination.
- Detail.
- Verify payment status.
- Activation mismatch.
- Retry activation.

Verify original purchased item and amount remain consistent.

Do not reproduce the source's contradictory TX-1042 values as conflicting runtime data.

For confirmed payment with failed activation:

- Retry the original fulfillment.
- Verify no new payment.
- Verify no duplicate entitlement.
- Verify no duplicate revenue.
- Verify no duplicate invoice.
- Verify relevant Audit Logs event.

## 61. Plans & Pricing and Extra Usage Packages

Inspect:

```text
48447 — Plans List
48530 — Create, Edit & Review Changes
49118 — Plans Mobile
50901 — Extra Usage Packages
```

Test:

- Local catalog navigation.
- Search.
- Availability filter.
- Display ordering.
- Create plan.
- Edit plan.
- Review changes.
- Back to edit.
- Confirm changes.
- Archive.
- Create package.
- Edit package.
- Package review.
- Package archive.

Use synthetic catalog changes only.

Verify current-period subscription snapshots remain unchanged after editing the demonstration catalog.

Verify historical transaction amounts and purchased quantities remain immutable.

Verify unsupported additional plans remain within the documented draft boundary.

Verify Free does not become eligible for extra usage purchases.

## 62. AI Operations

Inspect:

```text
48554 — Operations List
48662 — Operation Detail
49133 — AI Operations Mobile
```

Test:

- Reporting period.
- Operation metrics.
- Search.
- Type filter.
- Status filter.
- Provider filter.
- Sorting.
- Cursor pagination.
- Operation Detail.
- Associated-user navigation.
- Sanitized failure information.
- Review usage.
- Retry operation.

Verify a retry creates a new attempt without erasing original failure history.

Verify usage review does not automatically change execution status.

Verify F22 correction integration.

Do not execute actual AI requests.

## 63. System Health

Inspect:

```text
48731 — Services & Incident History
49145 — Mobile System Health
```

Verify exactly the six approved service categories.

Test:

- Initial snapshot.
- Manual refresh.
- Refresh success.
- Refresh failure.
- Last checked.
- Degraded.
- Unknown where supported.
- Background job summary.
- Incident History.
- Incident Detail.
- Cursor pagination.
- CLI issue drill-down.

Verify failed refresh preserves the previous known snapshot.

Do not treat successful refresh as proof that all services are operational.

Do not contact real infrastructure.

## 64. Audit Logs

Inspect:

```text
48825 — Audit Logs List
49160 — Audit Logs Mobile
```

Test:

- Search.
- Action filter.
- Administrator filter.
- Date filter.
- Sorting.
- Cursor pagination.
- View event.
- Before/after details.
- Related entity navigation.
- Missing historical target.

Perform actual simulated administrative mutations from F22–F24 and verify the corresponding events appear.

Account History and Audit Logs must reference the same event identities.

Do not generate fake success events during page initialization.

Do not expose raw secrets or private project content.

## 65. Shared administrative feedback

Inspect:

```text
48925 — Data Management Components
48959 — Administrative Feedback States
49172 — Mobile Sensitive Confirmation
```

Verify:

- Numbered pagination.
- Cursor pagination.
- Current-page bulk selection.
- Loading.
- Empty database.
- Filtered empty.
- Retrieval failure.
- Action completed.
- Action failed.
- Partial success.
- Permission denied.
- Sensitive confirmation.

Ensure fresh confirmation inputs are empty.

Ensure invalid typed confirmation cannot submit.

Verify Mobile dialogs preserve all required controls.

---

# Part N — End-to-End Regression Journeys

## 66. Golden journey A — New project to implementation

Execute one complete browser journey using a newly created non-Fintrack synthetic project.

```text
Landing
→ Authentication
→ Onboarding
→ Idea Composer
→ Discovery
→ Review
→ Technology Stack
→ Feature Canvas
→ PRD
→ Acceptance Criteria
→ Tasks
→ Implement with AI
→ Kanban
→ Export
```

Verify:

- One account identity.
- One project identity.
- Actual project context.
- Correct stage transitions.
- Correct upstream revision references.
- Existing generated content.
- Current task plan.
- Clipboard content.
- Actual exported files.
- Persistence after refresh.

Do not substitute separate unrelated page screenshots for this complete journey.

## 67. Golden journey B — Existing project revision

Open a completed synthetic project.

Perform a meaningful upstream edit.

Verify:

- Updated committed revision.
- Relevant downstream Needs Review state.
- Preservation of previous artifact content.
- Preservation of task execution progress.
- AI proposal generation.
- Diff.
- Apply.
- Discard.
- Version restoration.
- Updated handoff.
- Updated export.

Ensure the flow does not regenerate or erase everything unnecessarily.

## 68. Golden journey C — Usage exhaustion and recovery

Using a supported synthetic account:

1. Reach a configured AI usage limit.
2. Verify the contextual recovery state.
3. Continue editing manually.
4. Open the correct billing destination.
5. Complete an applicable mock subscription or extra usage purchase.
6. Confirm payment.
7. Complete entitlement activation.
8. Return to the original workspace.
9. Verify the updated usage state.
10. Explicitly initiate a new eligible mock AI operation.

Verify no obsolete operation automatically resumes after payment.

## 69. Golden journey D — Admin management and audit

Using the configured administrative mock identity:

1. Open Users.
2. Select a synthetic user.
3. Perform an applicable restriction.
4. Restore access.
5. Open the associated subscription.
6. Perform a valid correction or extension.
7. Open the associated transaction.
8. Exercise applicable activation reconciliation.
9. Update a demonstration catalog configuration.
10. Open an AI operation.
11. Perform an applicable mock retry.
12. Open Audit Logs.

Verify every applicable committed mutation has its correct event.

Verify Account History and Audit Logs remain coherent.

Verify no real external user or financial record is modified.

## 70. Golden journey E — Recovery under interruption

Using deterministic fixture scenarios:

- Interrupt discovery saving.
- Cancel generation.
- Fail a PRD revision.
- Fail export preparation.
- Fail a payment-status request.
- Fail entitlement activation.
- Fail an administrative mutation.
- Fail System Health refresh.

Verify preservation of appropriate previously committed data.

Verify retry and recovery.

Do not manufacture recovery success through direct state injection instead of exercising the actual intended service boundary.

---

# Part O — Responsive, Appearance, Motion, and Accessibility

## 71. Responsive verification

Test all main application surfaces at source-aligned widths.

Also inspect narrower and wider robustness viewports.

Look for:

- Document-level horizontal overflow.
- Unreachable buttons.
- Clipped text.
- Clipped forms.
- Fixed-width dialogs.
- Overlay positioning errors.
- Excessive nested scrolling.
- Content hidden beneath sticky headers.
- Incorrect mobile navigation.
- Unreadable tables.
- Canvas container collapse.
- Broken editor sizing.
- Hidden checkout actions.
- Invoice overflow.
- Incorrect mobile keyboard behavior.

A responsive implementation must preserve the approved functionality, not simply hide difficult controls.

Canvas and explicitly scrollable table regions may have intentional internal overflow.

Do not classify intentional scrolling as a defect without inspecting its purpose.

## 72. Light, Dark, and System appearance

Verify all applicable design counterparts.

Check:

- Initial appearance.
- Manual Light selection.
- Manual Dark selection.
- System light preference.
- System dark preference.
- Reload.
- Navigation between surfaces.
- Menus and portals.
- Canvas.
- Tiptap.
- Diffs.
- Tables.
- Dialogs.
- Checkout.
- Invoices.
- Administrative feedback.

Inspect flash of incorrect theme during initial loading.

Inspect missing theme tokens and hardcoded light-only colors.

Appearance changes must preserve all applicable committed data, editable state, selections, and pending operations.

Do not implement another appearance provider.

## 73. Motion annotations

Inspect the original source motion annotations.

Important references:

```text
public.figcraft
7634 — Landing Motion Annotations

user.figcraft
28680 — Idea & Discovery Motion Notes
```

Verify applicable source-defined motion, including:

- Composer focus: 150ms.
- Composer submit transition: 200ms.
- Landing demo node appearance: 120ms intervals.
- Landing section stagger: 400ms.
- Workflow stage sequence: 300ms.
- Revision apply transition: 250ms.
- Technology category stagger: 60ms.
- Discovery question transition: 180ms opacity and 12px directional slide.

Verify actual motion rather than introducing generic animation throughout the application.

Respect source-specific exceptions.

Check:

- Layout stability.
- Interrupted transitions.
- Rapid repeated interactions.
- Off-screen animation behavior.
- Reduced-motion fallback.
- Correct final UI state after animation.

Do not add bounce effects, gratuitous animation, or additional decorative motion.

## 74. Accessibility verification

Perform actual keyboard navigation for representative workflows.

Verify:

- Logical tab order.
- Visible focus.
- Accessible control names.
- Escape dismissal.
- Dialog focus trapping.
- Dialog focus restoration.
- Menu keyboard operation.
- Form labels.
- Required-field feedback.
- Tab semantics.
- Pagination labels.
- Status announcements.
- Accessible alternatives to applicable pointer-only interactions.
- Reduced-motion behavior.

Inspect meaningful contrast in both appearances.

Use existing accessibility testing support where available.

Do not introduce a large new testing dependency without a genuine requirement.

Do not claim full accessibility conformance solely from passing automated checks.

Record unverified assistive-technology scenarios accurately.

---

# Part P — Persistence, Race Conditions, and Data Isolation

## 75. Reload and navigation recovery

Perform actual browser reloads at relevant states:

- Logged-in dashboard.
- Saved Discovery.
- Modified Tech Stack.
- Feature Canvas.
- Edited PRD.
- Pending AI proposal.
- Acceptance Criteria.
- Active Kanban.
- Pending payment.
- Successful activation.
- Admin list filters.
- Committed administrative mutation.

Verify the actual documented persistence policy.

Do not expect transient UI state to persist if the approved implementation intentionally excludes it.

Do not accept loss of committed data.

## 76. Cross-account and cross-project checks

Use isolated synthetic accounts and projects.

Verify:

- Project A data does not appear in Project B.
- Account A data does not appear in Account B.
- Old assistant conversation does not leak.
- Old checkout result does not modify another account.
- Administrative data remains within its synthetic boundary.
- Direct invalid record navigation does not display unrelated records.

These checks verify prototype behavior only.

Do not treat them as production penetration testing or backend authorization evidence.

## 77. Race conditions and repeated actions

Test:

- Rapid repeated submit.
- Cancel during loading.
- Switch route during an operation.
- Switch project before a previous response returns.
- Logout during an operation.
- Retry after failure.
- Rapid filter changes.
- Theme switch during pending mutation.
- Reopen completed action.
- Repeated payment verification.
- Repeated entitlement fulfillment.
- Repeated administrative confirmation.

Use deterministic delays and scenarios supported by the existing mocks.

Do not introduce randomness into production-like prototype behavior.

Verify stale results cannot overwrite newer committed state.

---

# Part Q — Browser Errors and Performance Investigation

## 78. Browser console and request inspection

Collect actual evidence from representative browser journeys.

Inspect:

- Uncaught runtime exceptions.
- Unhandled promise rejections.
- React warnings.
- Hydration mismatches.
- Invalid DOM structure.
- Missing assets.
- Failed font requests.
- Broken module imports.
- Unexpected request failures.
- Worker errors.
- Editor errors.
- Canvas errors.
- Requests to real external providers.

Distinguish intentional simulated failure scenarios from unexpected application defects.

Do not hide browser errors through console suppression.

Do not disable Vite HMR overlays merely to conceal genuine errors.

Do not indiscriminately remove application logging.

Fix root causes.

## 79. Performance measurement

Measure relevant actual behavior before optimizing.

Applicable observations:

- Native development-server startup.
- First route response.
- Cold route navigation.
- Warm route navigation.
- Public page asset loading.
- Dashboard rendering.
- Feature Canvas initialization.
- ELK layout duration.
- Task Canvas initialization.
- Dagre layout duration.
- Tiptap initialization.
- Editor input responsiveness.
- Large task-list rendering.
- Administrative table rendering.
- Export preparation.
- Production build output.

Use the available browser Performance APIs, Playwright timing, existing development tooling, or browser profiling tools.

Record:

- Environment.
- Route.
- Scenario.
- Dataset size.
- Viewport.
- Browser.
- Cold or warm measurement.
- Actual observed result.

Separate intentional mock-generation latency from actual UI or application performance overhead.

Do not invent performance scores or claim improvements without measurements.

## 80. Performance remediation

Investigate actual bottlenecks.

Applicable fixes may include:

- Accidental eager imports.
- Unnecessary provider initialization.
- Repeated expensive graph layout.
- Excessive rerendering.
- Repeated full-project persistence.
- Repeated fixture generation.
- Unnecessary editor remounts.
- Incorrect query invalidation.
- Unreleased object URLs.
- Duplicate event listeners.
- Off-screen animation.
- Unnecessary large data serialization.

Preserve approved functionality and technology choices.

Do not optimize by removing required UI, reducing approved functionality, or substituting placeholder content.

Do not perform speculative major rewrites.

Measure the affected behavior again after a meaningful performance fix.

---

# Part R — Defect Management and Remediation

## 81. Record actual defects

Maintain a concise defect register.

Each confirmed defect should include:

```text
Defect ID
Application surface
Actual route
Source frame ID
Viewport and appearance
Reproduction steps
Expected behavior
Observed behavior
Severity
Root cause
Affected source files
Fix summary
Retest evidence
Regression status
```

Do not populate the register with fabricated bugs.

Do not assume every previously listed risk actually exists.

Record only issues supported by inspection or reproducible behavior.

## 82. Severity classification

Use a practical severity model.

### P0 — Blocker

Examples:

- Application cannot start.
- Main workflow cannot proceed.
- Committed project data is unexpectedly lost.
- Cross-account data corruption.
- Unintended real external financial or AI operation.

### P1 — Major

Examples:

- Broken primary feature.
- Invalid stage transition.
- Duplicate entitlement.
- Artifact overwrite.
- Incorrect administrative mutation.
- Unusable responsive layout.
- Reproducible crash.

### P2 — Moderate

Examples:

- Incorrect interaction state.
- Broken secondary navigation.
- Significant visual inconsistency.
- Recoverable usability defect.
- Incorrect spacing causing functional difficulty.

### P3 — Minor

Examples:

- Small source-supported spacing discrepancy.
- Minor typography inconsistency.
- Noncritical alignment defect.
- Minor visual polish issue.

Prioritize P0 and P1.

Fix all reproducible frontend defects that are reasonably within the approved scope.

Do not deliberately leave significant defects unresolved while focusing on decorative polish.

## 83. Fix and retest cycle

For every applicable defect:

1. Reproduce the defect.
2. Capture evidence.
3. Identify root cause.
4. Implement a targeted fix.
5. Rerun the original reproduction.
6. Verify expected behavior.
7. Verify relevant adjacent features.
8. Verify applicable responsive and appearance counterparts.
9. Add or update a regression test where meaningful.
10. Record the actual result.

Do not use screenshot manipulation to conceal defects.

Do not adjust design references to match incorrect implementation.

Do not mark a defect fixed merely because a code change was made.

A fix is verified only after the relevant behavior is successfully retested.

## 84. Design fidelity and anti-slop gate

Preserve all previously approved design decisions.

Inspect for:

- Generic AI-generated layouts.
- Random gradient backgrounds.
- Unapproved decorative badges.
- Oversized cards.
- Excessive rounded corners.
- Generic marketing copy.
- Duplicate topbars.
- Unapproved breadcrumbs.
- Inconsistent icon treatment.
- Incorrect spacing.
- Invented statistics.
- Decorative status dots.
- Three-dot loaders.
- Ellipsis-only action menus.
- Prohibited decorative middle-dot separators.

Preserve functional canvas connection handles, graph marks, ordinary punctuation, and necessary data indicators.

Do not remove functional graph controls under the ZERO DOTS rule.

Do not change approved content or product structure merely to satisfy subjective aesthetic preferences.

---

# Part S — Browser Test Organization and Evidence

## 85. Automated browser regression tests

Reuse existing Playwright configuration.

Add or update meaningful browser tests for critical workflows.

Suggested logical grouping:

```text
Public and navigation
Authentication and onboarding
Project lifecycle
Planning pipeline
Feature Canvas
PRD and artifact revisions
Acceptance Criteria
Task Workspace
Implementation handoff and exports
Account and billing
Admin management
Admin operations
Responsive and appearance
Persistence and recovery
```

Adapt to actual test-directory conventions.

Do not create hundreds of duplicate tests that assert identical shared behavior.

Use parameterized coverage where appropriate.

Use stable semantic locators and meaningful test identifiers where necessary.

Prefer waiting for actual observable conditions.

Do not rely on arbitrary sleep durations to make asynchronous tests pass.

Do not disable retries or errors in a way that hides intermittent failures.

Investigate flaky tests.

## 86. Test-data isolation

Use separate browser contexts or equivalent isolated fixture environments.

Do not mutate actual user-created projects.

Use deterministic seeded synthetic records for:

- Empty accounts.
- Normal projects.
- Large projects.
- Partial generation.
- Failed operations.
- Active paid subscriptions.
- Insufficient usage.
- Pending payment.
- Failed activation.
- Restricted accounts.
- Administrative events.

Do not expose scenario-control UI to ordinary production-facing application routes merely to facilitate tests.

Use the existing test injection or mock configuration architecture.

Preserve actual stored records outside the test environment.

## 87. Evidence storage

Use a consistent evidence organization compatible with the repository.

Suggested destinations:

```text
docs/frontend/qa/
  coverage.md
  defects.md
  performance.md

test-results/
  screenshots/
  traces/
  downloads/
```

Use existing output conventions where available.

Keep large generated browser artifacts out of ordinary version control where appropriate.

Retain enough evidence for reproducibility.

Record relative artifact paths in the QA report.

Suggested screenshot naming:

```text
[frame-id]-[scenario]-[viewport]-[theme]-before.png
[frame-id]-[scenario]-[viewport]-[theme]-after.png
```

Do not fabricate evidence paths.

Do not store real credentials, sensitive private data, or actual user project content in QA artifacts.

## 88. Coverage status

Update the F25 source-coverage inventory.

Use explicit statuses such as:

```text
Passed — visually and functionally verified
Passed — functional verification
Passed — structural source comparison
Verified shared component
Reference-only
Intentional adaptation
Failed
Blocked
Not verified
Deferred backend
```

Record evidence separately for:

- Visual fidelity.
- Functional behavior.
- Responsive behavior.
- Appearance.
- Automated regression.

Do not use a single Passed status to imply every category was verified.

Every one of the 646 product frames must receive an appropriate disposition.

A motion annotation or reusable component sheet may be verified through its actual associated runtime behavior.

Do not claim 646 distinct browser scenarios were executed if some frames were covered through shared or reference-only mappings.

---

# Part T — Required Execution Sequence

## 89. Complete the task in this order

### Step 1 — Baseline

Inspect the repository and F25 handoff.

Validate the actual source archives.

Run initial quality checks.

### Step 2 — Browser environment

Start the application.

Resolve genuine startup blockers.

Prepare isolated fixtures, browser contexts, and viewport configurations.

### Step 3 — Public and entry flows

Verify Public Website, Authentication, Onboarding, Landing handoff, and Project Library.

Fix discovered defects and retest.

### Step 4 — Initial planning

Verify Idea, Discovery, and Technology Stack.

Fix discovered defects and retest.

### Step 5 — Main planning workspaces

Verify Feature Canvas, PRD, Acceptance Criteria, and Tasks.

Perform actual editing, graph, proposal, diff, and history interactions.

Fix discovered defects and retest.

### Step 6 — Implementation and export

Verify mock CLI handoff, clipboard, task synchronization, and actual file downloads.

Fix discovered defects and retest.

### Step 7 — Account and Billing

Verify account settings, usage limits, plan lifecycle, checkout, payment recovery, and invoice downloads.

Fix discovered defects and retest.

### Step 8 — Admin Application

Verify access, shell, Overview, Users, Subscriptions, Transactions, Plans, AI Operations, System Health, Audit Logs, and administrative feedback.

Fix discovered defects and retest.

### Step 9 — End-to-end regression journeys

Execute the complete Golden journeys.

Resolve cross-feature defects.

### Step 10 — Responsive, appearance, motion, and accessibility

Verify source-aligned layouts and additional robustness viewports.

Resolve remaining applicable rendering and interaction defects.

### Step 11 — Performance investigation

Measure actual behavior.

Fix demonstrated bottlenecks.

Remeasure affected flows.

### Step 12 — Final regression and quality checks

Rerun relevant browser tests after remediation.

Run all required automated checks.

Ensure meaningful fixes have not caused regressions.

### Step 13 — Completion report

Finalize source coverage, defect register, actual test results, evidence, unresolved limitations, and frontend-to-backend handoff.

Stop after F26.

---

# Part U — Final Quality Gate

## 90. Required automated commands

Run the actual repository equivalents of:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Run the existing Playwright or applicable browser test command.

Determine the actual script from package.json.

Do not invent a passing script name.

If Playwright is configured directly, use the supported installed-version invocation.

Record actual:

- Command.
- Result.
- Test counts.
- Failed tests.
- Skipped tests.
- Environment limitations.
- Relevant output.

Do not report skipped or blocked tests as passed.

## 91. Final functional gate

The frontend should satisfy all applicable verified requirements.

### Public

- Approved routes and navigation work.
- Landing handoff works.
- Pricing remains truthful.
- Help and Contact interactions work.
- Legal and 404 routes work.

### User

- Authentication and onboarding work as simulated.
- Project lifecycle works.
- The complete planning pipeline works.
- Canvas editing works.
- PRD editing works.
- Acceptance Criteria works.
- Task views remain synchronized.
- AI proposals and history work.
- Implementation handoff works as simulated.
- Actual clipboard and export behavior is verified where available.

### Billing

- Usage state remains coherent.
- Manual actions remain available.
- Mock checkout works.
- Payment and activation remain separate.
- Duplicate fulfillment is prevented.
- Historical records remain stable.
- Invoice download works.

### Admin

- Administrative prototype access works.
- Overview navigation works.
- Management operations work against synthetic data.
- Payment reconciliation preserves financial history.
- Operational retry preserves original attempts.
- System Health remains explicitly simulated.
- Audit Logs reflect actual applicable events.

## 92. Final visual gate

Verify:

- Applicable source frame mappings are complete.
- Main page compositions remain faithful to FigCraft.
- Approved responsive layouts work.
- Light and Dark counterparts are covered.
- Appearance switching preserves application state.
- No confirmed significant visual defects remain unresolved without explanation.
- Shared visual primitives are coherent.
- Original approved artwork is preserved.

Do not claim 100% pixel-perfect visual parity unless appropriate direct reference-render comparison evidence actually supports it.

Distinguish source-faithful implementation from exact pixel identity.

## 93. Remaining blockers

If a genuine blocker remains:

- Explain its actual cause.
- Identify affected features and source frames.
- Record attempted remediation.
- Identify available evidence.
- Describe what remains unverified.
- Provide the smallest specific resolution needed.

Do not label the frontend fully verified if critical tests remain blocked.

Do not invent another large feature implementation phase.

Do not conceal unfinished work through vague completion claims.

---

# Part V — Final Documentation and Backend Handoff

## 94. Required final documentation

Create or update:

```text
docs/frontend/source-coverage.md

docs/frontend/qa/coverage.md
docs/frontend/qa/defects.md
docs/frontend/qa/performance.md

docs/frontend/F26-handoff.md
```

Reuse existing equivalent documentation where present.

Do not create redundant documents solely to match these suggested filenames.

The final handoff must record:

- Actual repository and source baseline.
- Actual tested routes.
- Actual browsers.
- Actual viewport coverage.
- Actual Light and Dark coverage.
- Source frame coverage.
- Reference rendering availability.
- Functional test results.
- End-to-end journey results.
- Actual screenshot evidence.
- Actual browser-console findings.
- Actual download verification.
- Performance observations.
- Defects discovered.
- Defects fixed.
- Regression results.
- Remaining defects.
- Blocked cases.
- Unverified cases.
- Actual quality-command results.
- Current frontend limitations.
- Final readiness verdict.

Do not reproduce this entire prompt in the report.

## 95. Readiness verdict

Use an evidence-based final verdict.

Possible outcomes:

```text
Frontend prototype verified and ready for backend integration

Frontend prototype substantially verified with documented limitations

Frontend prototype not yet ready due to unresolved critical blockers
```

Choose the verdict based on actual results.

Do not automatically select the first verdict.

Frontend readiness does not mean production readiness.

## 96. Future backend integration boundaries

Document the actual frontend service contracts that will eventually require replacement or connection.

Applicable boundaries:

```text
Mock authentication
→ Better Auth and actual OAuth integration

Local project persistence
→ Authenticated backend services and PostgreSQL/Drizzle

Deterministic AI operation services
→ Actual AI provider integration through the approved architecture

Local usage accounting
→ Authoritative backend usage enforcement

Mock checkout and payment provider
→ Midtrans and trusted payment verification

Local fulfillment
→ Durable backend entitlement processing

Simulated CLI authorization and progress
→ Actual supported implementation-agent integration

Synthetic administrative repository
→ Authorized backend administrative APIs

Synthetic System Health
→ Actual operational telemetry

Local administrative events
→ Production audit infrastructure
```

These are integration boundaries, not instructions to implement them during F26.

Preserve existing architecture decisions.

Do not invent final API contracts where they have not been approved.

Record unresolved legal, commercial, and operational policies separately.

---

# Part W — Strict Scope Exclusions

## 97. Do not implement

- Production authentication.
- Actual OAuth requests.
- Production database integration.
- Drizzle production migrations.
- Actual AI provider requests.
- Real 9Router generation.
- Authoritative financial usage metering.
- Real Midtrans payments.
- Payment webhooks.
- Real subscription charges.
- Refunds.
- Chargebacks.
- Final tax calculations.
- Final proration rules.
- Real CLI execution.
- Real implementation-agent authorization.
- Actual background workers.
- Production infrastructure monitoring.
- Production audit logging.
- Production deployment.

Do not introduce:

- Existing codebase planning.
- Team collaboration.
- Organization management.
- New subscription tiers.
- Automatic top-up.
- Pay-as-you-go.
- A new product redesign.
- New unrelated administrative modules.

Do not replace the approved stack.

Do not modify original FigCraft archives.

Do not delete actual user-created records during QA.

Do not remove legitimate features to make tests pass.

Do not fake test results.

Do not commit or push repository changes unless explicitly authorized.

## 98. Final instruction

Perform the actual final frontend browser QA and remediation of Specenter.

This task must produce working improvements, not merely a list of potential issues.

Verify the application against the actual approved FigCraft sources.

Exercise complete user and administrative workflows.

Find and fix genuine frontend defects.

Preserve data integrity, visual consistency, responsive behavior, accessibility, and performance.

Use deterministic synthetic fixtures and keep every external operation simulated.

Retest all applicable fixes.

Run the required final quality checks.

Provide accurate evidence, actual results, remaining limitations, and a justified frontend readiness verdict.

Do not claim production readiness.

Do not begin backend implementation.

F26 is the final task in the 26-prompt frontend implementation roadmap.

Stop after completing F26.