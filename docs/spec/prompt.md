# F24 — Admin AI Operations, Operation Detail & Failure Investigation, System Health, Incident History, Audit Logs & Shared Administrative Feedback

## 1. Objective

Implement the remaining operational and administrative-management experiences of Specenter using the latest approved Admin FigCraft designs.

Continue directly from F21, F22, and F23.

Implement:

- AI Operations dashboard.
- Operation reporting periods.
- Operation metrics.
- Operation ID search.
- Operation type, status, and provider filters.
- Operation sorting.
- Cursor pagination.
- Operation Detail.
- Sanitized failure investigation.
- Review usage workflow.
- Retry operation workflow.
- Deterministic simulated retry outcomes.
- Operation and retry-attempt relationships.
- System Health.
- Six approved service-health indicators.
- Manual health-status refresh.
- Background job summary.
- Incident History.
- Incident Detail.
- CLI synchronization issue navigation.
- Audit Logs.
- Administrative action-event integration.
- Audit search and filtering.
- Audit Detail.
- Shared administrative data-management states.
- Action success, failure, and partial-success feedback.
- Permission-denied feedback.
- Responsive sensitive confirmations.
- Desktop, Tablet, Mobile, Light, and Dark appearances.

This task completes the feature implementation scope of the Admin Application.

F25 will handle full frontend integration.

F26 will handle comprehensive browser QA and final fixes.

All operational information and mutations in F24 remain frontend-only simulations.

Do not connect to actual AI providers, payment providers, databases, infrastructure monitoring services, background workers, or CLI processes.

Do not implement production audit infrastructure, real incident management, real provider retries, or production administrative APIs.

## 2. Inspect the existing repository

Before modifying the application, inspect the actual working directory and completed implementation handoffs.

Required references:

```text
design/figcraft/admin.figcraft
design/figcraft/user.figcraft
design/figcraft/public.figcraft

docs/frontend/figcraft-manifest.json
docs/frontend/design-system.md

docs/frontend/F02-handoff.md
docs/frontend/F09-handoff.md
docs/frontend/F11-handoff.md
docs/frontend/F12-handoff.md
docs/frontend/F13-handoff.md
docs/frontend/F14-handoff.md
docs/frontend/F15-handoff.md
docs/frontend/F16-handoff.md
docs/frontend/F17-handoff.md
docs/frontend/F18-handoff.md
docs/frontend/F19-handoff.md
docs/frontend/F20-handoff.md
docs/frontend/F21-handoff.md
docs/frontend/F22-handoff.md
docs/frontend/F23-handoff.md

docs/architecture/architecture.md
docs/architecture/dependency-baseline.md
docs/architecture/implementation-boundaries.md
docs/spec/DESIGN.md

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
```

Resolve actual paths where they differ from these suggestions.

Identify:

- Existing administrative route hierarchy.
- F21 Admin Shell.
- Administrative access boundary.
- Administrative mock repository.
- Admin Overview metric definitions.
- Needs Attention navigation contracts.
- Shared numbered-pagination primitive.
- Shared cursor-pagination primitive.
- Shared current-page bulk selection.
- Existing AI operation contracts from F11–F16.
- Existing AI proposal and artifact-revision contracts.
- Existing CLI handoff and synchronization concepts from F16–F17.
- F19 usage classification and consumption policy.
- F20 payment and fulfillment states.
- F22 administrative usage correction.
- F22 administrative action-event contract.
- F22 Account History projections.
- F23 reconciliation and catalog action events.
- Existing deterministic mock scenarios.
- Existing persistence and query-cache conventions.
- Existing feedback, dialog, table, tooltip, and skeleton components.
- Existing Appearance mechanism.

Do not recreate previous administrative features.

Do not introduce another canonical administrative repository.

Preserve unrelated working-directory changes and original FigCraft archives.

If an essential prerequisite is missing, implement only the smallest compatible extension required by F24.

## 3. Authoritative FigCraft references

Primary archive:

```text
design/figcraft/admin.figcraft
```

### AI Operations

Page ID: 49191.

```text
05 · AI Operations
```

| Frame | Light ID | Dark ID | Dimensions |
|---|---:|---:|---|
| Operations List | 48554 | 50427 | 1440 × 900 |
| Operation Detail & Failure Investigation | 48662 | 50535 | 1440 × 900 |
| AI Operations Mobile | 49133 | 50604 | 390 × 844 |

### System Health & Audit Logs

Page ID: 49192.

```text
06 · System Health & Audit Logs
```

| Frame | Light ID | Dark ID | Dimensions |
|---|---:|---:|---|
| Services & Incident History | 48731 | 50616 | 1440 × 900 |
| Audit Logs List | 48825 | 50710 | 1440 × 900 |
| System Health Mobile | 49145 | 50809 | 390 × 844 |
| Audit Logs Mobile | 49160 | 50824 | 390 × 844 |

### Data Management & Feedback

Page ID: 49193.

```text
07 · Data Management & Feedback
```

| Frame | Light ID | Dark ID | Dimensions |
|---|---:|---:|---|
| Data Management Components | 48925 | 50836 | 1040 × 383 |
| Administrative Feedback States | 48959 | 50870 | 1080 × 185 |
| Sensitive Confirmation Mobile | 49172 | 50885 | 390 × 844 |

### Shared design-system references

```text
47382 — Admin Dashboard Components (P18)

47385 — Admin Topbar
47389 — Overview Metric Group
47407 — Admin Sidebar
47443 — Admin Account Dropdown
47451 — Numbered Pagination
47458 — Cursor Pagination
47466 — Bulk Selection Bar
```

### Related previous references

```text
47686 — Overview Needs Attention
47691 — Failed Generations
47694 — CLI Sync Failures

48268 — Correct Monthly Usage
47946 — User Detail
48375 — Transaction Detail & Reconciliation
48530 — Plan Configuration Review
50901 — Extra Usage Packages
```

Inspect actual visible characters, layer hierarchy, component instances, layout properties, typography, borders, semantic colors, and responsive dimensions.

All ten inspected Light and Dark frame pairs have matching visible copy.

Use actual theme-specific styling rather than assuming the Dark appearance is a simple color inversion.

If a newer owner-approved archive exists, locate its equivalent references and document relevant differences.

Do not implement interaction-reference sheets as independent application routes.

## 4. Source interpretation and scope

Preserve the approved administrative navigation.

```text
Overview

Management
  Users
  Subscriptions
  Transactions
  Plans & Pricing

Operations
  AI Operations
  System Health
  Audit Logs
```

Preserve the Plans & Pricing navigation naming established in F23.

The remaining FigCraft pages do not establish additional top-level administrative destinations.

Do not create:

- Provider Management.
- API Keys.
- Infrastructure Management.
- Database Explorer.
- Worker Management.
- Model Leaderboard.
- Token Analytics.
- Terminal.
- File Manager.
- General Admin Settings.
- Roles and Permissions.
- Data Management as a new sidebar destination.

Data Management & Feedback is a reusable component and interaction-reference page.

It is not an independent administrative product module.

Resolve the following runtime gaps conservatively:

- Operation metrics must derive from coherent synthetic data.
- Operation retries must preserve original operation history.
- Usage correction must reuse F22 rather than introducing another accounting system.
- Health timestamps must reflect actual simulated snapshots.
- Incident Detail requires a minimal adaptation because the source provides View without a complete detail artboard.
- Audit Detail requires a minimal adaptation for the same reason.
- Sessions revoked is a historical event example, not approval to implement a new session-revocation feature.
- Cursor pagination must use actual result sizes rather than reproducing representative counts.
- Missing loading layouts should reuse established skeleton primitives.

Apply the existing ZERO DOTS requirement.

Do not introduce decorative status dots, ellipsis-only menus, or animated three-dot loading indicators.

Preserve functional punctuation and legitimate graph, selection, and data indicators.

## 5. Technology constraints

Continue using the existing installed stack:

- TanStack Start.
- TanStack Router.
- React and TypeScript.
- Tailwind CSS v4.
- Base UI.
- Lucide React.
- TanStack Query.
- Zod.
- Existing Geist Variable and Geist Mono fonts.
- Existing Appearance mechanism.
- Existing Vitest, Oxlint, and Oxfmt tooling.

Consult Context7 for relevant installed-version APIs involving routing, validated search parameters, query mutations, cursor pagination, dialogs, menus, and accessible feedback.

Verify applicable APIs against installed package definitions.

Use official documentation if Context7 is unavailable.

Do not unnecessarily upgrade dependencies.

Do not install a monitoring SDK, job scheduler, analytics library, charting library, log-management system, or payment SDK solely for F24.

Keep existing dormant backend dependencies outside frontend operational bundles.

---

# Part A — Administrative Boundary and Data Contracts

## 6. Route architecture

Replace the remaining temporary F21 operational routes with actual functionality.

Illustrative destinations:

```text
/admin/ai-operations
/admin/ai-operations/$operationId

/admin/system-health
/admin/system-health/incidents/$incidentId

/admin/audit-logs
/admin/audit-logs/$eventId
```

The incident and audit detail destinations may use accessible dialogs instead of dedicated routes if that is more consistent with existing components.

These paths are illustrative, not FigCraft-defined URLs.

Follow actual repository conventions.

Keep the correct parent sidebar item active for detail views.

Reuse the F21 Admin Shell and route-level administrative access boundary.

Do not create separate operational authentication.

All administrative reads and mutations must resolve the current configured administrative mock identity.

Reuse the actual F22 sensitive-action capability policy.

Do not derive permissions from ordinary profile fields, URL parameters, or selected record values.

Client-side checks are prototype interaction boundaries, not production authorization.

## 7. Canonical operational repository

Extend the existing F21–F23 administrative repository with compatible synthetic operational records.

Maintain coherent relationships between:

```text
Synthetic users
    ├── Subscription and usage records
    ├── Transaction and fulfillment records
    └── AI operation records

AI operation records
    ├── Original operation identity
    ├── Retry attempts
    ├── Sanitized failure information
    └── Usage review references

System health snapshots
    ├── Service statuses
    ├── Background jobs
    └── Incidents

Administrative action events
    ├── Actor
    ├── Target
    ├── Outcome
    └── Sanitized change summary
```

Do not duplicate the same operation or incident into independently mutable records for Overview, list, and detail pages.

Use stable identifiers.

Do not use mutable display labels as foreign keys.

Keep operational fixture records synthetic.

Do not collect actual user prompts, private project content, production provider responses, real system logs, or external service credentials.

Reuse compatible earlier domain contracts without exposing private ordinary-user data through the administrative repository.

## 8. Deterministic fixture clock

Reuse F21's established fixture reference time.

The source contains illustrative November 29, 2026 timestamps.

Do not make Last 24 hours unexpectedly empty because old fixture timestamps are compared with the actual current date.

Use explicit deterministic period boundaries.

Preserve historical timestamps rather than rewriting them on every render or application reload.

For simulated status refreshes and retries, use the existing controlled operation clock or an equivalent documented fixture-time mechanism.

Distinguish:

- Operation creation time.
- Operation completion time.
- Incident start time.
- Incident update time.
- Health snapshot check time.
- Administrative action time.

Do not present these different timestamps as interchangeable.

---

# Part B — AI Operations List

## 9. Desktop composition

Use:

```text
48554 — Operations List / Light
50427 — Dark counterpart

48595 — Main Content
48596 — Header
48599 — Last 24 hours
48600 — Operation Metrics
48613 — Toolbar
48625 — Data Table
48654 — Cursor Pagination
```

Reference dimensions:

- Sidebar: 240px.
- Topbar: 52px.
- Main inner content: 1144px.
- Metric group: 1144 × 78px.
- Toolbar: 1144 × 34px.
- Representative data table: 1144 × 227px.

Approved composition:

```text
AI Operations                       Last 24 hours

[Operations] [Completed] [Failed] [Average duration]

Search operation ID...
Type | Status | Provider | Newest first

Operation ID | Operation | Provider | Duration | Status | Action

Showing 25 records
Rows per page: 25
Previous | Next
```

Preserve the source's compact metric cards and table hierarchy.

Do not add a generic AI analytics dashboard.

Do not introduce usage cost charts, token graphs, provider rankings, or model performance benchmarks.

## 10. Reporting period

Approved default:

"Last 24 hours"

The source does not define a complete selection menu.

Implement a small useful reporting-period inventory using existing application conventions.

Recommended prototype choices:

- Last 24 hours.
- Last 7 days.
- Last 30 days.

Additional periods are runtime recommendations.

Use explicit fixture-time boundaries.

The selected period must scope both the operation metrics and the applicable list dataset.

Search, type, status, and provider filters may narrow the table without silently changing the meaning of the period-level metrics.

Document this distinction.

Do not calculate period-level metrics from only the currently visible page.

Reset or reconcile cursor state when the reporting period changes.

## 11. Operation metrics

Approved source example:

| Metric | Example value |
|---|---:|
| Operations | 1,284 |
| Completed | 1,259 |
| Failed | 25 |
| Average duration | 23s |

These are illustrative statistics.

Use derived synthetic operation records where practical.

If the repository intentionally uses representative detail records with an explicitly larger aggregate fixture, preserve that distinction and document the aggregate scope.

Do not imply that the three displayed records constitute all 1,284 operations.

### Operations

Count applicable operation attempts within the selected reporting period.

Define whether retry attempts count as separate executions.

The recommended policy is to count each actual execution attempt once.

Do not count ordinary manual editing or simple artifact viewing as AI operations.

### Completed

Count operations with actual completed execution status.

Do not count a completed status-check request as a completed generation.

### Failed

Count operations with actual failed execution status.

Do not infer failure solely from usage-review status.

### Average duration

Calculate the mean from applicable operations with valid measured simulated durations.

Prefer terminal operations with meaningful duration data.

Exclude missing, negative, or invalid durations.

Do not substitute zero duration for unavailable duration.

Document the calculation denominator.

If no valid duration exists, display an appropriate unavailable value.

Do not hardcode 23s into the metric card.

## 12. Operation types

Reuse the actual F11–F16 AI operation inventory.

Applicable categories may include:

- Discovery generation.
- Technology recommendation.
- Feature generation.
- Generate PRD.
- Generate acceptance criteria.
- Generate tasks.
- AI revision.

Use actual implemented operation classifications.

Do not invent operations merely to populate filters.

Do not count:

- Manual canvas edits.
- Manual artifact edits.
- Version History viewing.
- Markdown export.
- Clipboard operations.
- Manual Kanban updates.

These are not AI generation operations.

Keep administrative retries separate from ordinary new user requests.

## 13. Operation domain model

Extend existing compatible operation types.

Illustrative direction:

```ts
type AdminAIOperation = {
  id: string
  accountId: string
  type: string

  providerLabel: string
  status: OperationStatus

  createdAt: string
  completedAt?: string
  durationMs?: number

  errorCategory?: SanitizedErrorCategory
  usageAccounting: UsageAccountingStatus

  relatedProjectId?: string
  relatedArtifactId?: string

  retryOfOperationId?: string

  revision: string
  simulated: true
}
```

Adapt to the actual existing contracts.

Do not introduce a conflicting AI execution model.

Do not store complete prompts or model responses in the administrative read model.

The source's visible provider label is:

"Configured provider"

Use this neutral label when specific provider information has not been explicitly established.

Do not fabricate actual provider, model, endpoint, token cost, or infrastructure details.

## 14. Search and filters

Approved toolbar:

```text
Search operation ID...

Type
Status
Provider
Newest first
```

Search actual stable operation IDs.

Use case-insensitive matching where appropriate.

Preserve actual filter combinations.

Type filter uses supported operation categories.

Status filter uses actual compatible operation states.

Provider filter uses actual available synthetic provider categories.

Do not manufacture multiple providers to make a dropdown look populated.

Do not expose 9Router API keys, routing configuration, or model credentials.

Sort by actual relevant operation timestamps.

Newest first is the source default.

Use stable tie-breakers.

Reset cursor navigation when search, filters, sort, or period changes.

Distinguish no matching records from failed retrieval.

## 15. Operations table

Approved columns:

```text
Operation ID
Operation
Provider
Duration
Status
Action
```

Source examples:

| ID | Operation | Provider | Duration | Status |
|---|---|---|---|---|
| OP-1042 | Generate PRD | Configured provider | 24s | Completed |
| OP-1043 | Generate tasks | Configured provider | 60s | Failed |
| OP-1044 | AI revision | Configured provider | 12s | Completed |

Use actual canonical synthetic records.

The Action column contains Details.

Details opens the actual selected operation.

Do not add direct destructive actions to each row.

Do not introduce bulk retry or bulk usage correction.

Display duration through a consistent formatting utility.

Do not interpret a source example of 60s as an approved production timeout limit.

## 16. Cursor pagination

Use:

```text
48654 — Operation List Cursor Pagination
47458 — Reusable Cursor Pagination
```

Approved source presentation:

```text
Showing 25 records
Rows per page: 25

Previous
Next
```

Reuse the actual F21 cursor-pagination contract.

Requirements:

- Actual returned record count.
- Actual page size.
- Actual previous cursor availability.
- Actual next cursor availability.
- Stable ordering.
- Valid cursor reset after scope changes.
- Appropriate loading and disabled states.

Do not use numbered pagination when the total count is unknown.

Do not fabricate page numbers or totals.

Do not hardcode Showing 25 records when fewer records were returned.

Use opaque synthetic cursors from the mock service.

Handle invalid or obsolete cursors through a safe restart or documented recovery policy.

---

# Part C — Operation Detail & Failure Investigation

## 17. Detail composition

Use:

```text
48662 — Operation Detail & Failure Investigation
50535 — Dark counterpart

48703 — Main Content
48704 — Back to AI Operations
48705 — Header
48706 — Operation Title
48709 — Review usage
48711 — Retry operation
48712 — Detail
```

Reference information region: 1144 × 204px.

Approved example:

```text
← Back to AI Operations

OP-1043 — Generate tasks

Review usage                 Retry operation

Operation ID
Associated user
Operation status
Duration
Error category
Usage accounting
```

Use the actual selected operation.

Do not hardcode OP-1043.

Missing or invalid operation IDs must not fall back to another operation.

Back to AI Operations restores the previous valid reporting period, filters, sorting, and pagination context where possible.

## 18. Detail fields

Approved failure example:

```text
Operation ID: OP-1043
Associated user: usr_1042
Operation status: Failed
Duration: 60s
Error category: Provider timeout (sanitized)
Usage accounting: Requires review
```

Resolve the actual synthetic associated account.

Use the same account identity established in F22.

Provide navigation to User Detail where the account reference is valid.

Do not fabricate a linked account when association is missing.

For completed operations, omit failure-specific fields or show an honest not-applicable value.

Do not display Requires review for every operation.

## 19. Sanitized error categories

The source explicitly provides:

"Provider timeout (sanitized)"

Use actual existing sanitized operation classifications where available.

A limited prototype category inventory may include:

- Provider timeout.
- Provider unavailable.
- Invalid generated result.
- Operation cancelled.
- Local persistence failure.
- Unknown failure.

These additional categories are implementation recommendations.

Do not fabricate actual provider error codes.

Do not expose:

- Raw stack traces.
- API keys.
- Authentication headers.
- Private prompts.
- Model response transcripts.
- Environment variables.
- Local filesystem paths.
- Database connection strings.
- Payment credentials.
- Internal provider configuration.

Construct administrative error summaries from validated structured fields.

Do not render arbitrary raw exception strings as operational details.

This is a failure-investigation summary, not a production log viewer.

---

# Part D — Review Usage

## 20. Reuse F22 usage correction

The source provides the Review usage action.

Connect it to the existing F22 monthly usage correction workflow.

Do not create another independently writable usage-adjustment service.

The review must resolve:

- Original operation identity.
- Associated synthetic account.
- Applicable subscription.
- Applicable usage period.
- Current usage-accounting status.
- Existing related correction events.

Use actual F19 monthly and extra usage records.

Do not infer a correction amount from operation duration.

Do not assume a failed generation always consumed usage.

Do not assume every failed generation should receive a complete usage restoration.

The production AI accounting policy remains unresolved.

## 21. Usage-review eligibility

Review usage is meaningful when the existing operation has applicable accounting uncertainty or a supported administrative review state.

Distinguish:

- No applicable usage accounting.
- Usage recorded.
- Requires review.
- Correction or review completed.

Use the actual existing domain vocabulary.

Do not automatically classify every successful or failed operation as requiring correction.

If an applicable monthly allowance record cannot be resolved, explain the limitation.

Do not fabricate a current subscription or usage amount.

If the operation belongs to a previous usage period, do not silently apply its correction to the current allowance period.

Use the existing period-validation policy.

## 22. Review workflow

Recommended minimal flow:

```text
Operation Detail

Review usage
    ↓
Resolve associated account and relevant usage
    ↓
Review current accounting information
    ↓
Open existing F22 correction form when justified
    ↓
Review correction
    ↓
Explicit confirmation
    ↓
Commit correction and action event
```

Preserve the actual F22 review and confirmation behavior.

Prefill Related operation with the valid original operation ID.

Do not allow it to reference an unrelated account's operation.

Do not automatically apply a suggested correction when Review usage is clicked.

Do not require a correction when review determines no adjustment is necessary.

If an accounting review may be completed without changing the balance, use a small explicit review outcome with a meaningful reason.

This is a runtime adaptation because the source does not define a complete review dialog.

## 23. Correction outcome integration

After a successful applicable correction:

- Update the canonical synthetic monthly usage record.
- Preserve purchased extra usage.
- Preserve the monthly reset date.
- Preserve the original operation's execution status.
- Update the relevant usage-review state.
- Record the existing F22-compatible correction event.
- Connect the event to the original operation.
- Refresh relevant User Detail and Subscription Detail projections.
- Refresh applicable Audit Logs.

A failed operation remains a failed operation after its accounting is corrected.

Do not change Failed to Completed simply because a usage discrepancy was resolved.

Do not count usage correction as financial revenue or a refund.

Do not automatically execute another generation.

---

# Part E — Retry Operation

## 24. Retry eligibility

The source provides:

"Retry operation"

Expose the action only for applicable recoverable synthetic operations.

Resolve actual operation type, state, target context, and administrative capability.

Do not enable ordinary retries for:

- Already completed operations.
- Operations with an active retry.
- Missing or invalid associated records.
- Unsupported operation types.
- Obsolete artifact context.
- Nonrecoverable failures.

Do not treat every failure as safe to retry.

The retry policy must remain explicit and deterministic.

## 25. Retry confirmation

The source does not define a complete confirmation dialog.

Use the existing compact administrative dialog.

Recommended composition:

```text
Retry operation?

Operation: OP-1043
Type: Generate tasks
Associated user: usr_1042

This creates a simulated retry attempt.
The original operation record will be preserved.

Reason: [required input]

Cancel                 Retry operation
```

Use actual selected values.

Do not prefill fictional reasons.

Do not create a new execution attempt merely by opening the dialog.

Do not promise that retrying is free, paid, or automatically refunded.

The production operation-rate and retry-accounting policies are not finalized.

## 26. Retry-attempt identity

A retry is a new execution attempt associated with an existing operation.

Preserve the original operation identity and historical failure.

Conceptual representation:

```text
Original operation
OP-1043
Generate tasks
Failed

Retry attempt
OP-DEMO-RETRY-001
retryOfOperationId: OP-1043
Generate tasks
Completed / Failed / Pending
```

Use actual generated stable synthetic IDs.

Do not overwrite OP-1043 as though it never failed.

Do not create an unlimited chain of automatic retries.

Record explicit parent relationships.

Use the same compatible operation vocabulary.

## 27. Deterministic retry execution

Implement the simulated retry through the existing mock operation service.

Support controlled outcomes:

- Retry accepted and pending.
- Retry completed.
- Retry failed.
- Retry unavailable.
- Retry rejected because context changed.
- Duplicate retry request.

Do not contact an actual AI provider.

Do not call 9Router.

Do not launch Codex, Claude Code, or another CLI process.

Do not send actual user artifact contents to any external service.

A simulated retry may produce a synthetic operation outcome and summary.

It must not generate fictional real provider telemetry.

Do not use random success rates.

## 28. Artifact integrity

Administrative operation retry must not automatically overwrite the ordinary user's committed:

- Discovery answers.
- Technology stack.
- Feature Canvas.
- PRD.
- Acceptance Criteria.
- Tasks.
- Dependency graph.
- Kanban state.
- Existing version history.

F11–F17 establish explicit generation, proposal, revision, and artifact-ownership contracts.

Preserve those contracts.

For a dedicated isolated synthetic user scenario, a successfully retried generation may produce a new mock result or proposal only where the existing operation interface supports it.

Applying that result must continue to follow the applicable user-workspace validation and revision policy.

Do not bypass approval or replace newer manual edits.

Do not introduce administrator editing of private artifacts.

## 29. Retry accounting

Reuse the F19 usage classification boundary.

Do not invent production retry consumption rates.

Do not automatically deduct an arbitrary amount because a retry was requested.

Do not automatically restore previously used allowance.

Do not reuse the original operation's usage identity in a way that creates a duplicate deduction.

If the deterministic synthetic retry scenario explicitly includes configured demo usage, validate it using the existing monthly-first allocation and operation-identity policy.

Otherwise, preserve the applicable unresolved accounting state.

Keep execution outcome and usage-accounting outcome independent.

## 30. Retry feedback and duplicate protection

Associate retries with:

- Original operation ID.
- Current administrative actor.
- Target account ID.
- Expected operation revision.
- Retry request ID.
- Actual retry attempt ID.
- Relevant artifact-context revision, where applicable.

Prevent duplicate active retry attempts.

Do not rely solely on disabled UI controls.

On successful acceptance:

- Record the actual new retry identity.
- Preserve original failure history.
- Update applicable operational projections.
- Record the administrative retry action.

Distinguish Retry requested from Retry completed.

Do not display generation success when only a retry was accepted.

On failure:

- Preserve original operation information.
- Preserve existing artifact and usage data.
- Preserve recoverable confirmation context.
- Restore appropriate retry availability.

---

# Part F — System Health

## 31. Source composition

Use:

```text
48731 — Services & Incident History / Light
50616 — Dark counterpart

48772 — Main Content
48773 — Header
48775 — System Health
48776 — Last checked
48778 — Refresh status
48779 — Services
48798 — Background Jobs
48803 — Incident history
48804 — Incident Data Table
```

Reference dimensions:

- Header: 1144 × 47px.
- Service list: 1144 × 248px.
- Individual service row: approximately 41px.
- Background Jobs summary: 1144 × 47px.
- Incident History table: 1144 × 141px.

Approved composition:

```text
System Health

Last checked: Nov 29, 2026, 01:15

Refresh status

Application API           Operational
Database                  Operational
Background workers        Operational
AI provider               Degraded
Payment integration       Operational
CLI synchronization       Operational

Background jobs
Queued: 4     Running: 2     Failed: 5

Incident history

Service | Incident | Started | Status | Action

Cursor pagination
```

Preserve the compact service list.

Do not convert the page into an infrastructure observability dashboard.

## 32. Approved service inventory

Implement exactly these six service categories:

| Service | Source example |
|---|---|
| Application API | Operational |
| Database | Operational |
| Background workers | Operational |
| AI provider | Degraded |
| Payment integration | Operational |
| CLI synchronization | Operational |

These are synthetic example statuses.

Do not imply that those services are actually deployed or monitored.

Do not add:

- VPS CPU utilization.
- Memory usage.
- Disk capacity.
- Network traffic.
- PostgreSQL query analytics.
- Redis health.
- Model latency benchmarks.
- Payment-provider uptime.
- Real-time server logs.

The prototype has no actual infrastructure telemetry.

## 33. Health snapshot contract

Illustrative direction:

```ts
type ServiceHealthStatus =
  | 'operational'
  | 'degraded'
  | 'unavailable'
  | 'unknown'

type ServiceHealthRecord = {
  serviceId: ServiceId
  displayName: string
  status: ServiceHealthStatus
  checkedAt: string | null
}

type AdminHealthSnapshot = {
  services: ServiceHealthRecord[]
  checkedAt: string | null
  revision: string
  simulated: true
}
```

Adapt to existing repository conventions.

Operational and Degraded are the source-backed visible examples.

Unavailable and Unknown are minimal recovery-oriented runtime states.

Do not confuse health retrieval failure with a confirmed service outage.

Unknown does not mean Operational.

Display actual available status text.

Do not use decorative status dots.

## 34. Last checked

Use the actual latest successfully retrieved synthetic health snapshot timestamp.

Do not update Last checked merely because the page opened.

Do not update it when a refresh request failed.

Do not represent the timestamp as a real external infrastructure check.

Use the existing fixture clock and locale-formatting conventions.

The source's example Last checked and incident start timestamps should remain independent.

Do not force an older snapshot to imply knowledge of an incident that had not yet occurred at that snapshot's reference time.

Use coherent fixture chronology.

## 35. Refresh status

Approved action:

"Refresh status"

Connect this action to the actual synthetic health retrieval operation.

Requirements:

- Resolve the current administrative identity.
- Prevent duplicate concurrent refreshes.
- Display a meaningful pending state.
- Resolve the deterministic mock snapshot.
- Update actual available health records.
- Update Last checked only after successful retrieval.
- Preserve previous valid data on failure.
- Ignore obsolete responses.

A successful refresh request does not mean every service is operational.

Do not force all statuses to Operational.

Do not implement real HTTP health checks against arbitrary user-provided endpoints.

Do not start polling a database, VPS, AI provider, Midtrans, or CLI process.

The source does not establish automatic refresh intervals.

Do not introduce persistent polling.

## 36. Health unavailable and stale data

Distinguish:

- Initial loading.
- Successful current snapshot.
- Last known snapshot.
- Refresh failure.
- No available snapshot.
- Individual service unknown.

If refresh fails after a previous successful result, preserve the last known values and display concise recovery feedback.

Do not claim those values are current.

Use actual last-check information.

If there has never been a successful snapshot, do not fabricate operational statuses.

Try again must invoke the actual mock retrieval operation.

---

# Part G — Background Jobs and Incident History

## 37. Background job summary

Use node 48798.

Approved copy:

```text
Background jobs

Queued: 4
Running: 2
Failed: 5
```

Use coherent synthetic job records or an explicitly documented aggregate fixture.

Keep job state separate from AI operation state.

Not every background job is an AI generation.

Do not infer background worker health solely from a nonzero failed-job count.

Do not add worker start, stop, restart, purge, or terminal controls.

Do not instantiate pg-boss, Trigger.dev, or another job-processing service.

Do not start real background tasks.

If job data is unavailable, display an honest unavailable summary.

## 38. Incident History

Use:

```text
48804 — Incident History Data Table
48805 — Header
48811 — Incident Row
48817 — Cursor Pagination
```

Approved columns:

```text
Service
Incident
Started
Status
Action
```

Source example:

```text
AI provider
Elevated generation failures
Nov 29, 10:12
Investigating
View
```

Use actual synthetic incident records.

Preserve stable incident IDs and associated service IDs.

Do not fabricate an actual incident affecting Specenter.

Use Investigating for applicable synthetic records.

Additional states such as Resolved may be supported where the existing fixture data establishes them.

Do not infer a production incident lifecycle from one example.

Reuse cursor pagination.

The source does not show a full incident-search toolbar.

Do not introduce a complex incident filter system merely to populate more controls.

## 39. Incident domain and detail

The source includes View but does not establish a complete Incident Detail artboard.

Use a minimal compact dialog or detail page consistent with F22/F23 information layouts.

Display applicable:

- Incident ID.
- Associated service.
- Incident title.
- Current synthetic status.
- Start time.
- Last update time, where available.
- Sanitized incident summary.
- Related synthetic operation or issue references, where available.
- Resolution time, only when actually resolved.

Do not fabricate an engineering root-cause analysis.

Do not claim a provider admitted an outage.

Do not expose raw production logs.

Do not add incident declaration, severity escalation, assignment, resolution, restart, or remediation workflows unless already owner-approved.

View is a read-only investigation action in this task.

## 40. CLI synchronization issue navigation

F21 Needs Attention includes:

"CLI sync failures"

Consume its actual validated drill-down intent.

Navigate to the System Health page with the relevant synthetic CLI issue context.

The default CLI synchronization service may be Operational while historical or unresolved synchronization issues still exist.

Do not assume those concepts are contradictory.

A service can currently be operational while an individual previous synchronization attempt requires attention.

Use actual corresponding issue or incident records.

If no applicable issue exists, display a truthful filtered-empty state.

Do not create fake CLI failures simply to satisfy navigation.

Do not execute CLI commands.

Do not implement a production agent synchronization service.

Preserve the F16/F17 frontend-only implementation boundary.

---

# Part H — Audit Logs

## 41. Canonical administrative events

Reuse the shared administrative action-event contract introduced in F22 and extended in F23.

Do not create a second independently writable audit-log dataset.

The Audit Logs page is a read model of actual synthetic administrative events and clearly identified historical seed records.

Applicable event categories include:

```text
Account restrictions
- Account suspended
- Account banned
- Account access restored

Subscription management
- Subscription granted
- Subscription changed
- Subscription extended
- Subscription revoked

Usage management
- Monthly usage corrected
- Usage review completed

Transaction management
- Payment status verified
- Activation retried

Catalog management
- Plan created
- Plan updated
- Plan published
- Plan archived
- Extra usage package created
- Extra usage package updated
- Extra usage package archived

Operational management
- Operation retry requested
- Other supported simulated administrative outcomes
```

Use actual repository action identifiers.

Do not invent successful events for functionality that does not exist.

Do not introduce account or session-revocation controls solely because the source displays a historical Sessions revoked event.

## 42. Audit event contract

Extend the existing compatible event type only where necessary.

Illustrative projection:

```ts
type AdminAuditEvent = {
  id: string

  actorAccountId: string
  actorDisplayName: string

  action: string

  targetType: string
  targetId: string
  targetDisplayLabel: string

  occurredAt: string
  result: AdminActionResult

  reason?: string
  operationId?: string

  before?: SanitizedChangeSummary
  after?: SanitizedChangeSummary

  simulated: true
}
```

Adapt to the existing event representation.

Preserve stable event identity.

Do not mutate historical before/after values when the target's current state changes.

Do not rewrite historical actor identity when the administrator later edits their display profile, if the event already stores a snapshot.

Use explicit action-specific structured projections.

Do not append entire account objects, provider responses, or private project contents.

## 43. Audit Logs layout

Use:

```text
48825 — Audit List / Light
50710 — Dark counterpart

48866 — Main Content
48867 — Audit Logs
48868 — Toolbar
48880 — Data Table
48916 — Cursor Pagination
```

Reference dimensions:

- Main content width: 1144px.
- Toolbar: 1144 × 34px.
- Search and filter group: approximately 533px wide.
- Representative table: 1144 × 270px.

Approved toolbar:

```text
Search action or target...

Action
Administrator
Date
Newest first
```

Approved columns:

```text
Action
Target
Performed by
Date
Result
Detail
```

Preserve the compact administrative table.

Do not add generic audit analytics cards.

Do not create a production security-monitoring console.

## 44. Audit search and filters

Search actual action labels and supported target identifiers.

Do not search hidden secrets or arbitrary raw diagnostic content.

Action filter uses actual supported event categories.

Administrator filter uses actual synthetic actor identities.

Do not derive identity from mutable display-name text alone.

Date filter uses actual event timestamps and the existing deterministic fixture clock.

Use existing date-control conventions.

Sort by actual event occurrence time.

Newest first is the source default.

Use a stable secondary event identifier.

Reset cursor state when relevant filters or sort order changes.

Preserve valid list context when opening a detail.

## 45. Audit table content

Source examples:

| Action | Target | Performed by | Result |
|---|---|---|---|
| Account banned | User #1042 | Alex Morgan | Success |
| Subscription extended | User #1028 | Alex Morgan | Success |
| Plan updated | Pro | Alex Morgan | Success |
| Sessions revoked | User #1031 | Alex Morgan | Success |

These are representative historical fixtures.

Use coherent actual synthetic records.

Do not duplicate historical seed records when a page opens or reloads.

Do not fabricate completed events for newly initiated operations.

The Detail column contains View.

View opens the actual selected event.

Do not add Edit or Delete actions to Audit Logs.

## 46. Audit Detail

The source provides View without a dedicated complete detail frame.

Implement a minimal source-consistent read-only dialog or detail view.

Recommended information structure:

```text
Audit details

Event ID
Action
Target
Performed by
Date
Result
Reason

Change details
Before
After

Related record
```

Display only actual available event fields.

For state-changing events, render meaningful before/after differences.

For read-only verification events, show actual verification outcome rather than a fictional configuration diff.

For failed or denied actions, show sanitized applicable outcome information.

Do not invent missing reasons.

Do not fabricate historical snapshots.

Use an honest unavailable value when a historical field was never recorded.

Provide valid related-entity navigation where the target still exists.

A historical event may remain visible even when its target is no longer available.

Do not delete the event merely because its target cannot be opened.

## 47. Event results and integrity

Preserve the actual operation outcome.

Distinguish applicable:

- Success.
- Failed.
- Partial success.
- Permission denied.

The source Audit List shows Success examples, while the shared feedback sheet establishes other outcome categories.

Do not classify every attempted action as successfully completed.

Where failed and denied attempts are recorded, distinguish them from committed state-change events.

For partial bulk actions, use actual per-target outcomes or the existing structured aggregate-event representation.

Do not hide unresolved targets.

Do not count duplicate event append attempts as separate completed mutations.

The event repository should expose append-oriented behavior through ordinary UI operations.

Do not claim browser persistence is tamper-proof or legally compliant production auditing.

## 48. F22 Account History integration

Account History and Audit Logs must use the same underlying administrative event identities.

Example:

```text
Administrator corrects Jamie Wilson's monthly usage

Canonical event:
EV-DEMO-001

User Detail > Account history:
EV-DEMO-001

Admin > Audit Logs:
EV-DEMO-001
```

Do not generate two separate independent events describing the same mutation merely because the event appears on two pages.

Account History is an account-scoped administrative projection.

Audit Logs is the applicable platform-wide synthetic administrative projection.

Use stable affected-account references.

Do not use names or email strings as the sole relationship.

## 49. Audit scope and privacy

Audit Logs must not expose:

- Real OAuth tokens.
- Passwords.
- Session secrets.
- API credentials.
- Full payment details.
- Raw environment variables.
- Database credentials.
- Private user prompts.
- Complete project contents.
- Raw model responses.
- Unsanitized stack traces.

Use explicit allowed event fields and structured projections.

Do not implement arbitrary raw-object JSON inspection.

Do not add unrestricted log export or an administrator-editable audit trail.

Production audit retention, tamper resistance, compliance, authorization, and access logging remain outside this frontend phase.

---

# Part I — Shared Data Management Components

## 50. Source coverage

Use:

```text
48925 — Data Management Components
50836 — Dark counterpart

48927 — Numbered Pagination
48934 — Cursor Pagination
48942 — Bulk Selection Bar

48949 — States
48950 — Empty Database
48953 — Filtered Empty State
48956 — Request Failure
```

Reuse the actual F21 shared components.

Do not rebuild independent pagination or selection components for F24.

Complete missing shared behavior only where necessary.

## 51. Numbered pagination

Verify coherent existing usage in:

- Users.
- Subscriptions.
- Transactions.

Preserve actual totals, visible ranges, page sizes, and page boundaries.

Do not introduce a competing numbered-pagination style.

Do not use the platform user count for unrelated record collections.

## 52. Cursor pagination

Complete shared use in:

- AI Operations.
- Incident History.
- Audit Logs.

The same primitive must consume actual returned record counts and cursor availability.

Do not fabricate total pages.

Handle filter changes, invalid cursors, loading, and boundary conditions.

Do not force numbered pagination on cursor-based datasets.

## 53. Bulk selection

Preserve the F22 current-page selection policy.

Approved source:

```text
5 selected (current page)

Bulk actions
Clear
```

Do not broaden selection to hidden records or all platform data.

Do not introduce bulk actions in AI Operations, System Health, or Audit Logs where the source does not establish them.

Do not add bulk deletion.

## 54. Empty, filtered-empty, loading, and failure states

Source examples:

```text
Empty Database
No users yet.

Filtered Empty State
No matching users. Clear filters

Request Failure
Couldn't load users. Try again
```

Adapt the resource-specific copy minimally.

For example:

- No operations yet.
- No matching operations.
- Couldn't load operations.
- No incidents recorded.
- No matching audit events.
- Couldn't load audit logs.

Distinguish:

- Actual empty dataset.
- No matching filtered records.
- Initial loading.
- Retrieval failure.
- Background refresh.

Clear filters and Try again must perform actual actions.

Do not display fake zero counts after failed retrieval.

Use existing source-aligned skeleton primitives for loading.

The Data Management source names Loading but does not provide a complete dedicated skeleton composition.

Do not create another global loading system.

---

# Part J — Administrative Feedback

## 55. Feedback references

Use:

```text
48959 — Administrative Feedback States
50870 — Dark counterpart

48962 — Action Completed
48965 — Action Failed
48968 — Partial Success
48971 — Permission Denied
```

Reuse the feedback architecture established in F22 and F23.

Complete missing behavior without introducing another toast provider.

Approved examples:

```text
Account access restored

The change was recorded in Audit Logs.
```

```text
Couldn't update subscription

No changes were made. Try again.
```

```text
4 of 5 accounts updated

Review the account that couldn't be updated.
```

```text
Permission required

Your account lacks permission for this action.
```

## 56. Successful actions

Show success only after the corresponding local operation has actually committed.

Use the Audit Logs supporting sentence only when an actual recoverable event exists.

Do not report a successful retry when only a retry request was accepted.

Do not report successful usage correction if the balance did not change as intended.

Use temporary non-obstructive feedback.

Do not introduce permanent success notifications that cover administrative controls.

## 57. Failed actions

Preserve previous valid committed state where the operation guarantees it.

Preserve recoverable form and confirmation context.

Use accurate action-specific feedback.

Do not claim No changes were made after a partially committed operation.

Do not hide persistence failures.

Restore retry availability only where retry is actually valid.

## 58. Partial success

Reuse the existing F22 per-target bulk-action outcome policy.

Display actual successful and unresolved counts.

Allow review of unresolved records.

Do not retry already successful records blindly.

Do not represent partial success as complete success.

Do not add unrelated bulk operations to F24 solely to demonstrate this feedback state.

## 59. Permission denied

Use actual administrative capability rejection.

Do not mutate the target entity after denial.

Do not treat permission denial as a network failure.

Do not provide a retry path that bypasses the capability policy.

Do not expose internal authorization implementation details unnecessarily.

---

# Part K — Sensitive Confirmation

## 60. Mobile confirmation reference

Use:

```text
49172 — Sensitive Confirmation / Mobile
50885 — Dark counterpart

49179 — Ban Dialog
49180 — Ban account?
49181 — Restriction Explanation
49182 — Typed Confirmation
49183 — Actions
```

Approved example:

```text
Ban account?

Jamie Wilson will lose access to Specenter
until the restriction is removed.

Type BAN to confirm.

Cancel                 Ban account
```

The source displays an already entered BAN value.

A fresh confirmation must remain empty.

Reuse the existing F22 sensitive-action confirmation component.

Do not remove the required reason field or typed-confirmation policy merely because the representative Mobile artboard abbreviates the form.

## 61. Shared confirmation behavior

Ensure existing sensitive operations retain their applicable safeguards.

Examples:

- Ban account.
- Revoke subscription.
- Retry activation.
- Plan archive.
- Package archive.
- Usage correction.
- Applicable operation retry.

Use the appropriate existing confirmation requirements for each action.

Do not force every low-risk read or filter operation to use a destructive confirmation.

Do not introduce intrusive confirmation for ordinary AI usage, navigation, or manual editing.

Preserve:

- Actual target identity.
- Accurate impact description.
- Required reason where applicable.
- Required confirmation phrase where applicable.
- Explicit final action.
- Cancel.
- Pending-operation protection.

Do not prepopulate destructive confirmation phrases.

Do not allow keyboard submission to bypass validation.

---

# Part L — Integration Across Administrative Features

## 62. Overview integration

Consume F21 Needs Attention contracts.

### Failed generations

Use actual operational records and the documented unresolved-attention policy.

Keep historical failed-attempt counts distinct from unresolved issue counts.

A successfully completed retry does not erase the original failed operation.

It may resolve the original attention item according to the documented retry relationship.

Do not count every historic resolved failure forever as a current unresolved problem.

### CLI sync failures

Use actual applicable unresolved synthetic synchronization records.

Do not derive the count solely from the current CLI service-health label.

### Other Overview metrics

Do not change confirmed revenue because an AI operation was retried.

Do not create a paid subscriber because usage was reviewed.

Do not modify account access status when a service health snapshot is refreshed.

Preserve existing F21 reporting definitions.

## 63. F22 integration

Ensure:

- Operation-associated user links resolve the correct User Detail.
- Review usage resolves the same canonical usage record.
- Related operation references remain valid.
- Usage correction preserves account identity and period constraints.
- Account History receives actual administrative events.
- Subscription details reflect applicable committed corrections.

Do not create competing usage balances.

Do not modify unrelated ordinary user accounts.

## 64. F23 integration

Audit Logs must consume actual F23 events for:

- Payment verification.
- Activation retry.
- Plan configuration creation.
- Plan changes.
- Plan publication.
- Plan archive.
- Extra usage package management.

Preserve immutable transaction amounts and original purchase snapshots.

Do not reinterpret payment verification as a new financial transaction.

Do not overwrite existing fulfillment markers.

## 65. Persistence and stale-result protection

Use the existing canonical synthetic persistence boundary.

Associate applicable asynchronous operations with:

- Current administrative identity.
- Actual target identity.
- Expected revision.
- Operation identity.
- Applicable usage period.
- Current selected report scope.
- Relevant retry or review context.

Prevent:

- Duplicate retry attempts.
- Duplicate corrections.
- Duplicate audit events.
- Cross-account updates.
- Stale status overwrites.
- Older reporting-period results replacing newer results.
- Obsolete callbacks after logout.
- Mutations after applicable administrative permission is lost.

Use coherent local commits and documented recoverable boundaries.

Do not claim production atomicity or distributed exactly-once processing.

---

# Part M — Responsive Design and Appearance

## 66. Desktop

Preserve the approved 240px expanded sidebar, 52px topbar, compact content padding, and source-supported 1144px inner content layout.

For AI Operations:

- Four metrics appear in one row at the reference Desktop width.
- Preserve the actual search/filter toolbar.
- Preserve all six table columns.

For System Health:

- Preserve six compact service rows.
- Preserve background job summary.
- Preserve incident history below the service information.

For Audit Logs:

- Preserve compact toolbar and six-column table.
- Preserve cursor pagination.

Do not introduce excessive whitespace or oversized dashboard cards.

## 67. AI Operations Mobile

Use:

```text
49133 — AI Operations Mobile
50604 — Dark counterpart
```

Reference viewport: 390 × 844px.

Approved representative rows:

```text
OP-1042 — Generate PRD
24s — Completed

OP-1043 — Generate tasks
60s — Failed
```

Use compact stacked rows.

Preserve actual operation navigation.

The source Mobile frame omits some Desktop controls.

Retain access to:

- Reporting period.
- Operation metrics.
- Search.
- Type, status, and provider filters.
- Sorting.
- Cursor pagination.
- Operation Detail.
- Usage review.
- Retry confirmation.

Do not create a second Mobile operation dataset.

## 68. System Health Mobile

Use:

```text
49145 — System Health Mobile
50809 — Dark counterpart
```

Approved representative rows:

```text
Application API
Operational

AI provider
Degraded

CLI synchronization
Operational
```

Preserve all six service categories in the actual implementation.

Retain access to:

- Last checked.
- Refresh status.
- Background jobs.
- Incident History.
- Incident Detail.
- Applicable cursor pagination.

Use natural vertical scrolling.

Do not remove Database, Background workers, or Payment integration merely because the representative frame shows only three services.

## 69. Audit Logs Mobile

Use:

```text
49160 — Audit Logs Mobile
50824 — Dark counterpart
```

Approved representative rows:

```text
Account banned — User #1042
Alex Morgan — Success

Subscription extended — User #1028
Alex Morgan — Success
```

Use compact stacked event rows.

Preserve actual action, target, actor, timestamp, result, and detail navigation.

Retain search, filtering, sorting, and cursor pagination through compact responsive controls.

Do not squeeze the full Desktop table into unreadable Mobile typography.

## 70. Tablet and responsive detail adaptation

The F24 source does not contain dedicated complete Tablet layouts.

Reuse the responsive navigation and table conventions from F21–F23.

Use fluid widths.

Stack detail fields and header actions when required.

Keep all required administrative actions accessible.

Adapt dialogs to available viewport width.

Ensure long identifiers, operation labels, error categories, and audit summaries wrap safely.

Do not allow the entire document to overflow horizontally.

## 71. Light and Dark

Inspect all ten Dark counterparts.

Reuse the global Appearance mechanism.

Apply actual source-supported styling to:

- Metric cards.
- Operation filters and tables.
- Operation Detail.
- Sanitized failure information.
- Usage review.
- Retry confirmation.
- Service health list.
- Background job summary.
- Incident History.
- Audit Logs.
- Audit Detail.
- Shared pagination.
- Bulk selection.
- Loading and empty states.
- Error feedback.
- Sensitive confirmations.

Appearance switching must preserve:

- Current route.
- Selected reporting period.
- Filters and sort.
- Cursor navigation state.
- Selected operation.
- Selected incident.
- Selected audit event.
- Open confirmation.
- Required reason input.
- Pending asynchronous operation.

Do not restart a retry or refresh merely because appearance changed.

---

# Part N — Engineering and Visual Quality

## 72. Suggested source organization

Adapt to actual repository conventions.

```text
src/
├── features/
│   └── admin/
│       ├── access/
│       │   └── Existing administrative access boundary
│       ├── shared/
│       │   ├── Existing data table
│       │   ├── Existing numbered pagination
│       │   ├── Existing cursor pagination
│       │   ├── Existing bulk selection
│       │   ├── admin-data-state.tsx
│       │   ├── admin-action-feedback.tsx
│       │   └── sensitive-action-dialog.tsx
│       ├── ai-operations/
│       │   ├── ai-operations-page.tsx
│       │   ├── operation-metrics.tsx
│       │   ├── operation-toolbar.tsx
│       │   ├── operations-table.tsx
│       │   ├── operation-detail.tsx
│       │   ├── review-operation-usage.tsx
│       │   ├── retry-operation-dialog.tsx
│       │   └── operation-retry-policy.ts
│       ├── system-health/
│       │   ├── system-health-page.tsx
│       │   ├── service-health-list.tsx
│       │   ├── background-job-summary.tsx
│       │   ├── incident-history.tsx
│       │   └── incident-detail.tsx
│       ├── audit-logs/
│       │   ├── audit-logs-page.tsx
│       │   ├── audit-toolbar.tsx
│       │   ├── audit-table.tsx
│       │   └── audit-detail.tsx
│       └── domain/
│           ├── Existing administrative event contracts
│           ├── operation-selectors.ts
│           ├── health-selectors.ts
│           └── audit-selectors.ts
│
├── services/
│   └── mock/
│       └── Existing administrative repository
│
└── routes/
    └── Existing Admin route hierarchy
```

These filenames are illustrative.

Do not create unnecessary empty directories.

Do not recreate F22 usage correction under another filename.

Do not create another independent audit persistence store.

Keep operation aggregation, retry validation, health snapshots, and event filtering independent from visual components.

## 73. Performance

Operational pages must remain lightweight.

Do not eagerly import:

- AI provider SDKs.
- Payment SDKs.
- PostgreSQL drivers.
- pg-boss workers.
- CLI execution libraries.
- Tiptap.
- React Flow.
- ELK.
- Dagre.
- ZIP compression libraries.

Use existing route-level code splitting.

Use narrow query keys and targeted invalidation.

Do not deserialize all private project contents to calculate operation metrics.

Do not recreate large synthetic datasets on every render.

Do not start persistent polling or real background jobs.

Use existing deterministic mock services.

## 74. Accessibility

Implement:

- Accessible reporting-period selection.
- Associated search labels.
- Semantic filters.
- Semantic metric information.
- Semantic tables.
- Readable operation and health statuses.
- Accessible cursor controls.
- Keyboard-accessible detail navigation.
- Accessible Retry operation and Review usage actions.
- Meaningful loading announcements.
- Dialog focus trapping and restoration.
- Associated reason and confirmation fields.
- Visible focus indicators.
- Reduced-motion support.

Do not communicate operational status exclusively through color.

Do not introduce unlabeled icon-only sensitive actions.

## 75. Anti-slop requirements

Do not introduce:

- Generic AI analytics dashboard.
- Provider leaderboards.
- Fake AI benchmarks.
- Fake token accounting.
- Invented provider costs.
- Unapproved usage charts.
- Fake server telemetry.
- Live terminal interfaces.
- CPU and memory gauges.
- Fake infrastructure logs.
- Decorative system diagrams inside management pages.
- Automatic retry loops.
- Unapproved model configuration.
- Arbitrary endpoint monitoring.
- Worker restart controls.
- Database management controls.
- Raw credential displays.
- Fake real-time incident notifications.
- Editable audit history.
- Decorative status dots.
- Three-dot action menus.
- Animated three-dot loaders.
- Oversized cards.
- Random gradients.
- Duplicate topbars.
- Unapproved sidebar destinations.

Preserve the restrained Specenter administrative identity.

Do not redesign the product.

---

# Part O — Required Implementation Sequence

## 76. Execution order

Complete F24 in the following sequence.

### Step 1 — Source and prerequisite inspection

Inspect all twenty F24 frames and relevant F21–F23 contracts.

Resolve actual operation, usage, event, and fixture-time representations.

### Step 2 — Operational domain integration

Extend the canonical synthetic administrative repository.

Establish coherent operation identities, retry relationships, service health snapshots, incidents, and audit projections.

### Step 3 — AI Operations List

Implement reporting periods, operation metrics, search, filters, sorting, and cursor pagination.

Replace the temporary F21 AI Operations route.

### Step 4 — Operation Detail

Implement actual selected-operation information, sanitized failure details, and associated-account navigation.

### Step 5 — Review usage

Connect the existing F22 correction workflow and usage-review outcomes.

Preserve usage-period and revision validation.

### Step 6 — Retry operation

Implement explicit confirmation, deterministic simulated retry attempts, original-history preservation, and duplicate protection.

Do not execute external AI or CLI operations.

### Step 7 — System Health

Implement six service categories, manual mock refresh, Last checked, and background job summary.

Replace the temporary F21 System Health route.

### Step 8 — Incident History

Implement canonical incident records, cursor pagination, minimal read-only detail, and CLI issue navigation.

### Step 9 — Audit Logs

Connect actual F22/F23 administrative events and F24 operational events.

Implement search, filters, sorting, cursor pagination, and read-only detail.

Replace the temporary F21 Audit Logs route.

### Step 10 — Shared administrative feedback

Complete applicable loading, empty, filtered-empty, error, partial-success, permission-denied, and sensitive-confirmation states.

Reuse existing shared components.

### Step 11 — Responsive and appearance variants

Complete Desktop, Tablet, Mobile, Light, and Dark behavior.

### Step 12 — Verification and handoff

Run existing quality checks.

Add meaningful deterministic tests.

Document source coverage, runtime adaptations, actual limitations, and F25 integration requirements.

Do not start F25 automatically.

---

# Part P — Verification

## 77. Required quality checks

Run the existing repository commands:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

Use `pnpm check` where appropriate.

Fix genuine failures introduced by F24.

Do not weaken compiler settings, validation, formatting rules, lint rules, or existing tests.

Do not install another testing framework unnecessarily.

## 78. AI Operations tests

Verify:

- Operations List uses canonical synthetic records.
- Reporting periods use deterministic boundaries.
- Metrics use the actual documented population.
- Metrics are not derived solely from the visible table page.
- Completed and Failed counts follow actual statuses.
- Average duration handles valid and unavailable durations correctly.
- Search matches actual operation identities.
- Type, status, and provider filters combine correctly.
- Sorting is deterministic.
- Cursor pagination uses actual record counts.
- Filter changes reset or reconcile cursor state.
- Operation Detail resolves the actual selected operation.
- Missing IDs do not fall back to another record.
- Associated-account navigation resolves the correct user.
- Sanitized errors contain no prohibited credential or private artifact content.
- Ordinary user routes cannot perform administrative operations.

## 79. Usage review and retry tests

Verify:

- Review usage resolves the actual associated account and usage record.
- Related operation ownership is validated.
- Old operation references cannot silently modify a new usage period.
- Review does not automatically change usage.
- Existing F22 correction validation is reused.
- Completed accounting review preserves original execution status.
- Retry requires the applicable confirmation.
- Invalid or unsupported retries are rejected.
- Retry creates a distinct attempt identity.
- Original failed operation history remains preserved.
- Duplicate active retries are prevented.
- Retry outcomes are deterministic.
- Accepted retry and completed retry remain distinct.
- Failed retry preserves original data.
- Retry does not overwrite newer user artifact revisions.
- Retry does not automatically invent usage charges.
- Retry does not create payment records.
- No actual AI provider or CLI process is invoked.

## 80. System Health and incident tests

Verify:

- Exactly six approved service categories are represented.
- Health statuses derive from actual synthetic snapshots.
- Refresh status invokes the actual mock retrieval.
- Last checked changes only after successful retrieval.
- Refresh failure preserves the last valid snapshot.
- Unknown service status is not falsely displayed as Operational.
- Older refresh results cannot overwrite newer snapshots.
- Background job counts derive from actual documented fixture data.
- Job status is not confused with service status.
- Incident History uses actual stable records.
- Incident Detail resolves the selected incident.
- CLI synchronization drill-down resolves applicable issue context.
- No artificial incident is created to satisfy a filter.
- Cursor pagination handles actual result boundaries.
- No real infrastructure health checks occur.

## 81. Audit Logs tests

Verify:

- Audit Logs consumes the existing canonical event contract.
- Successful F22 administrative mutations appear through actual events.
- Successful F23 administrative mutations appear through actual events.
- Applicable F24 retry and usage-review events appear.
- Failed actions do not fabricate completed state changes.
- Historical before/after summaries remain immutable.
- Account History and Audit Logs share event identities.
- Search and filters use actual action and target data.
- Administrator filters use actual actor identities.
- Date filtering uses deterministic boundaries.
- Cursor pagination uses actual returned records.
- Audit Detail resolves the correct event.
- Missing historical fields remain unavailable rather than invented.
- Historical events survive unavailable target records.
- Duplicate event appends are prevented.
- Audit Logs contains no ordinary edit or delete action.
- Sensitive raw data is not exposed through audit projections.
- No production audit-integrity guarantee is claimed.

## 82. Shared component and integration tests

Verify:

- Numbered pagination remains correct in Users, Subscriptions, and Transactions.
- Cursor pagination remains correct in operational lists.
- Current-page bulk selection excludes hidden records.
- Empty and filtered-empty states remain distinct.
- Retrieval failure is not represented as empty data.
- Retry invokes the intended mock operation.
- Partial-success counts reflect actual per-target outcomes.
- Permission-denied outcomes do not mutate records.
- Fresh typed confirmations are empty.
- Sensitive confirmation validation cannot be bypassed.
- Overview Failed Generations drill-down works.
- Overview CLI Sync Failures drill-down works.
- Resolved retry relationships affect attention counts according to the documented policy.
- Historical operation failures remain preserved.
- Existing subscription and transaction history remains coherent.
- Theme switching preserves applicable state.
- No obsolete administrative callback mutates another account.

Use isolated deterministic fixtures.

Do not write superficial tests that merely assert the presence of button labels.

## 83. Source coverage

Account for all twenty F24 top-level frames.

Verify coverage of:

- AI Operations List.
- Operation metrics.
- Reporting period.
- Operation search.
- Type, status, and provider filters.
- Sorting.
- Cursor pagination.
- Operation Detail.
- Sanitized failure investigation.
- Review usage.
- Retry operation.
- System Health.
- Six service categories.
- Last checked.
- Refresh status.
- Background jobs.
- Incident History.
- Incident Detail adaptation.
- Audit Logs.
- Audit search and filters.
- Audit Detail adaptation.
- Shared numbered pagination.
- Shared cursor pagination.
- Current-page bulk selection.
- Empty states.
- Loading states.
- Request failure.
- Action completed.
- Action failed.
- Partial success.
- Permission denied.
- Sensitive Confirmation Mobile.
- AI Operations Mobile.
- System Health Mobile.
- Audit Logs Mobile.
- Applicable Light and Dark counterparts.

Distinguish source-defined behavior from minimal inferred runtime adaptations.

Across F21–F24, account for the complete seventy-frame Admin Application product-source inventory.

Do not mark unimplemented interactions as complete merely because the corresponding route exists.

## 84. Browser QA boundary

Comprehensive browser QA remains assigned to F26.

Do not start a full browser QA campaign during F24.

Use existing automated infrastructure for domain behavior, validation, persistence, state transitions, data calculations, and supported component integration.

Record browser-dependent cases for F26:

- Overview operational drill-downs.
- AI Operations reporting-period selection.
- Operation filtering and pagination.
- Operation Detail navigation.
- Review usage flow.
- Retry operation confirmation.
- Retry feedback.
- System Health refresh.
- Last checked rendering.
- Incident detail interaction.
- CLI issue navigation.
- Audit filters.
- Audit detail.
- Cross-page event synchronization.
- Mobile operational lists.
- Mobile sensitive confirmations.
- Responsive table behavior.
- Light and Dark appearance.
- Keyboard and dialog accessibility.

Do not claim pixel-perfect parity solely from source inspection or successful compilation.

Do not claim actual browser testing that was not performed.

---

# Part Q — Strict Scope Exclusions

## 85. Do not implement

- Real AI-provider execution.
- Real 9Router integration.
- Real AI retry infrastructure.
- Production AI metering.
- Actual AI cost accounting.
- Production administrator authorization.
- Actual administrative user-data access.
- Real VPS monitoring.
- Real database monitoring.
- Real worker monitoring.
- Real payment-provider health checks.
- Real CLI synchronization monitoring.
- Real background-job execution.
- Production incident management.
- Infrastructure restart or remediation controls.
- Arbitrary endpoint probing.
- Real audit-log collection.
- Production audit storage.
- Production tamper-resistant logging.
- Audit retention or compliance infrastructure.
- Production database migrations.
- Durable background workers.
- Production deployment.

Do not:

- Reinitialize Specenter.
- Rebuild F21 Admin Shell.
- Duplicate F22 usage correction.
- Duplicate F23 reconciliation or catalog management.
- Introduce another canonical administrative repository.
- Add a new Data Management sidebar destination.
- Expose private actual user data.
- Modify original FigCraft archives.
- Require Docker, PostgreSQL, external API keys, or production services.
- Start F25 automatically.

---

# Part R — Acceptance Criteria and Handoff

## 86. Acceptance criteria

F24 is complete when the following applicable conditions are satisfied.

### AI Operations

- Actual Operations List exists.
- Reporting periods work.
- Metrics use coherent synthetic data.
- Search, filters, sorting, and cursor pagination work.
- Operation Detail works.
- Failure categories are sanitized.
- Associated-user navigation works.
- Review usage reuses F22.
- Retry creates a distinct valid mock attempt.
- Original operation history remains preserved.
- Duplicate retries are controlled.
- Existing user artifacts are not overwritten.

### System Health

- All six approved service categories exist.
- Actual synthetic health status is displayed.
- Refresh status works.
- Last checked reflects the actual accepted snapshot.
- Recovery preserves valid previous information.
- Background job summary uses coherent data.
- Incident History works.
- Incident Detail works.
- CLI synchronization issue navigation works.
- No real infrastructure is contacted.

### Audit Logs

- Canonical administrative events are consumed.
- Search and filters work.
- Cursor pagination works.
- Audit Detail works.
- Actual historical changes are preserved.
- Account History shares event identities.
- Successful mutations and failed outcomes remain distinguishable.
- No fictional successful action is recorded.
- Ordinary audit editing and deletion are unavailable.

### Shared administrative components

- Numbered pagination remains coherent.
- Cursor pagination is reusable.
- Current-page bulk selection remains coherent.
- Empty, loading, and failure states work.
- Partial-success feedback is accurate.
- Permission-denied behavior preserves data.
- Sensitive confirmations remain functional on Mobile.

### Engineering and design

- Existing F21–F23 architecture is reused.
- All twenty F24 source frames are accounted for.
- Desktop, Tablet, Mobile, Light, and Dark are implemented.
- Existing user functionality remains intact.
- Original FigCraft archives remain unchanged.
- Relevant automated quality checks pass.
- No production backend is required.

Only mark acceptance criteria verified when corresponding evidence exists.

## 87. Completion report

Create:

```text
docs/frontend/F24-handoff.md
```

Record concisely:

- Actual operational routes.
- Exact FigCraft references.
- Reused Admin Shell and access boundary.
- Canonical operational data contracts.
- Synthetic fixture strategy.
- Reporting-period and fixture-clock policy.
- Operation metric definitions.
- Average-duration calculation.
- Search and filter semantics.
- Cursor pagination behavior.
- Operation Detail fields.
- Sanitized failure categories.
- Related account navigation.
- F22 usage-review integration.
- Usage-period validation.
- Retry eligibility.
- Retry confirmation.
- Retry-attempt relationships.
- Artifact-integrity safeguards.
- Retry accounting limitations.
- Duplicate-operation protection.
- Six service categories.
- Health snapshot representation.
- Refresh and Last checked policy.
- Background job count semantics.
- Incident representation.
- Incident Detail runtime adaptation.
- CLI issue navigation.
- Canonical Audit Logs event contract.
- F22 and F23 event integration.
- Audit search and filter behavior.
- Audit Detail runtime adaptation.
- Historical snapshot policy.
- Account History integration.
- Sanitized event-data rules.
- Shared administrative feedback.
- Sensitive confirmation behavior.
- Responsive adaptations.
- Source inconsistencies and runtime resolutions.
- Actual automated quality-check results.
- Genuine limitations and blockers.
- Browser-dependent cases assigned to F26.

Clearly distinguish:

- Verified frontend functionality.
- Synthetic operational records.
- Simulated retries.
- Simulated health information.
- Simulated administrative action events.
- Actual local persistence behavior.
- Implemented but browser-unverified functionality.
- Intentionally deferred production functionality.

Do not duplicate this entire prompt in the handoff.

Do not manufacture another feature implementation phase for minor integration issues.

## 88. F25 integration handoff

The next task is:

F25 — Complete Frontend Integration, Route & Navigation Consistency, Cross-Feature Data Synchronization, Mock Service Cohesion, Design-System Consolidation & Implementation Readiness.

Provide a concise inventory of:

- Remaining temporary routes, if any.
- Cross-feature navigation contracts.
- Relevant shared domain dependencies.
- Known source deviations.
- Inconsistent or duplicated shared components.
- Unresolved synthetic fixture relationships.
- Persistence limitations.
- Deferred backend operations.
- Existing tests.
- Browser-dependent verification cases.

F25 must not need to recreate operational features that belong to F24.

Do not perform a comprehensive final integration or browser QA campaign during this task.

Stop after completing F24.

Implement Specenter's approved operational administration experience with coherent synthetic AI operation records, safe retry simulation, existing usage correction integration, truthful service-health presentation, functional incident history, canonical administrative events, and reusable feedback components.

Preserve the frontend-only boundary and complete the final Admin Application feature scope without introducing real operational infrastructure.