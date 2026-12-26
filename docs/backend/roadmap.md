# Specenter — Full-Stack Migration Roadmap (P01 Updated)

## Validated Phase Sequence

| Phase   | Objective                                                                                                                                                                  | Prerequisites | Migration Matrix Entries             | Exclusions                                                               |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------ | ------------------------------------------------------------------------ |
| **P00** | Repository audit, branch setup, migration inventory, architecture readiness                                                                                                | —             | —                                    | No backend implementation                                                |
| **P01** | Backend architecture, data modeling, entity relationships, persistence strategy                                                                                            | P00           | —                                    | No SQL, no DB setup                                                      |
| **P02** | PostgreSQL connectivity, Drizzle schema, migrations, repository foundations                                                                                                | P01           | —                                    | No business logic tables yet; **foundation entities only**               |
| **P03** | Better Auth, Google/GitHub OAuth, real sessions, onboarding, account persistence                                                                                           | P02           | M01, M02, M04, M20                   | No project CRUD                                                          |
| **P04** | Project CRUD, ownership, lifecycle, persistence, query integration                                                                                                         | P02, P03      | M03                                  | No AI features                                                           |
| **P05** | Discovery & Tech Stack persistence, editing, completion, lifecycle transitions                                                                                             | P03, P04      | M05 (persistence), M06 (persistence) | AI generation deferred to P06                                            |
| **P06** | 9Router integration, structured outputs, streaming, model config, usage accounting, entitlement enforcement, **essential worker foundations**                              | P02, P03, P04 | M05 (AI), M06 (AI)                   | Durable recommendation worker and shared execution foundation            |
| **P07** | Durable Feature Generation, Feature Canvas persistence, canonical Spec handoff                                                                                             | P05, P06      | —                                    | No PRD generation yet                                                    |
| **P08** | Real PRD & AC generation, document persistence, autosave, revision management, version history                                                                             | P06, P07      | M07, M08, M11, M12                   | No design generation                                                     |
| **P09** | Real Design generation, Design artifact, editing, generation                                                                                                               | P06, P08      | M09, M13                             | No task generation; **no Sitemap**                                       |
| **P10** | Real Build generation, canvas, Kanban, dependencies, tracking, handoff/export                                                                                              | P06, P08, P09 | M10, M14, M22                        | No Assistant generation; CLI integration only under an approved contract |
| **P11** | Durable execution reliability: ownership/fencing, lease heartbeat, dispatch reconciliation, orphan recovery, interruption policy, worker lifecycle, operational read model | P06           | —                                    | No new queue system, no admin redrive UI, no commercial policy           |
| **P12** | Midtrans, subscription lifecycle, plan enforcement, usage reconciliation, transactions                                                                                     | P02, P03, P06 | M15, M16, M19                        | No admin operations                                                      |
| **P13** | Real admin backend: authorized queries, operations, real data                                                                                                              | P03, P04, P12 | M17, M18                             | No production hardening                                                  |
| **P14** | Security verification, regression checks, deployment prep, monitoring, backup/restore                                                                                      | All           | M21                                  | Production release                                                       |

## Dependency Map

```text
P00 (Audit)
 └─ P01 (Data Modeling)
     └─ P02 (PostgreSQL)
         ├─ P03 (Auth) ──┐
         │               ├─ P04 (Projects) ── P05 (Discovery/Stack) ── P06 (AI Gateway + Worker)
         │               │                                              ├─ P07 (Features)
         │               │                                              ├─ P08 (PRD/AC) ── P09 (Design) ── P10 (Build)
         │               │                                              └─ P11 (Durable execution reliability) ✅
         │               │
         │               └─ P12 (Billing/Midtrans) ✅
         │                    └─ P13 (Admin)
         └─ P14 (Hardening)
```

P12 implementation and automated verification are complete on `fullstack`.
Commercial configuration (IDR checkout amounts, usage allowances) remains
pending approval, and manual verification is deferred until after P14 by
explicit user decision. See [billing.md](billing.md) and
[phases/P12.md](phases/P12.md).

P11 implementation and automated verification are complete on `fullstack`.
Manual verification is deferred until after P14 by explicit user decision. See
[execution-recovery.md](execution-recovery.md) and [phases/P11.md](phases/P11.md).

## P01 Changes to Roadmap

### Worker Foundations Moved Earlier

**Change:** Essential worker foundations now part of P06 instead of P11.

**Rationale:** P07–P10 generation operations require execution that survives browser navigation and disconnection. Synchronous 30s timeouts are insufficient for real AI generation. The worker foundation scope in P06 includes:

- pg-boss connection and queue initialization
- Execution operation registration and status tracking
- Cancellation support
- Retry and idempotency primitives

**Result:** P06 is now a combined AI Gateway + Worker Foundations phase. P11 handles remaining recovery, reliability, and operational requirements that are not blocking P07–P10.

### Sitemap Removed

**Change:** Sitemap excluded from all phases.

**Affected:** P09 previously mentioned Sitemap; now removed from description.

### Scope Screen-Structure Artifact REMOVED (S02)

**Change:** The Scope screen-structure artifact was removed from the product. It was previously recorded here as an active feature consumed by the Feature Canvas page; S02 retired it entirely. The product now goes Features Map → Spec, and the Features Map is the sole Scope artifact and the sole visual source for Design. Migration `0017` dropped its columns; historical `execution_operations` rows of the retired operation type remain as immutable accounting evidence only. See `database.md` for the migration record.

### Plan Entitlement Corrected

**Change:** Free = 1 project (not 3 as P00 stated). Starter = 3 projects. All roadmap references to plan limits updated.

### Implement Route Redirects

**Change:** `/$projectId/implement` route redirects to tasks. CLI/agent integration (M22) is CONDITIONAL — only implemented if confirmed as active product requirement.

## Phase Deliverable Structure

Each phase produces:

1. Working code changes on `fullstack` branch
2. Updated migration matrix entries
3. Phase handoff document in `docs/backend/phases/`
4. Updated `progress.md`
5. Atomic commits with descriptive messages

## Excluded Capabilities

The following capabilities are explicitly excluded from all roadmap phases:

- **Sitemap** — removed from product scope
- **Credit top-up** — not approved commercial policy
- **Pay-as-you-go credits** — unresolved (UD01)
- **Scope screen-structure artifact** — removed from product scope (S02)
- **Separate List view for tasks** — replaced by Phases view

P13 implementation and automated verification are complete on `fullstack`.
Administrator authorization and provisioning, canonical administrative read
models, persistent account restrictions, durable audit history and mock
administration retirement are implemented. Commercial configuration and manual
verification remain deferred. See [administration.md](administration.md) and
[phases/P13.md](phases/P13.md).

P14 implementation and automated verification are complete on `fullstack`.
Contact backend, production configuration validation, health endpoints,
security headers, deployment assets, backup/restore tooling and the final
documentation set are prepared. Production deployment, commercial launch and
the cumulative manual verification have **not** been completed. See
[release-readiness.md](release-readiness.md) and [phases/P14.md](phases/P14.md).
