# P00 — Full-Stack Migration Roadmap

## Validated Phase Sequence

The P00–P14 sequence is validated against actual source code. No dependency conflicts requiring reordering were found.

| Phase | Objective | Prerequisites | Migration Matrix Entries | Exclusions |
|---|---|---|---|---|
| **P00** | Repository audit, branch setup, migration inventory, architecture readiness | — | — | No backend implementation |
| **P01** | Backend architecture, data modeling, entity relationships, persistence strategy | P00 | — | No SQL, no DB setup |
| **P02** | PostgreSQL connectivity, Drizzle schema, migrations, repository foundations | P01 | — | No business logic tables yet |
| **P03** | Better Auth, Google/GitHub OAuth, real sessions, onboarding, account persistence | P02 | M01, M02, M04, M20 | No project CRUD |
| **P04** | Project CRUD, ownership, lifecycle, persistence, query integration | P02, P03 | M03 | No AI features |
| **P05** | Discovery & Tech Stack persistence, editing, completion, lifecycle transitions | P03, P04 | M05 (persistence), M06 (persistence) | AI generation deferred to P06 |
| **P06** | 9Router integration, structured outputs, streaming, model config, usage accounting, entitlement enforcement | P02, P03, P04 | M05 (AI), M06 (AI) | No durable jobs yet |
| **P07** | Real feature generation, graph persistence, hierarchy validation, canvas operations | P05, P06 | — | No PRD generation yet |
| **P08** | Real PRD & AC generation, document persistence, autosave, revision management, version history | P06, P07 | M07, M08, M11, M12 | No design generation |
| **P09** | Real Design generation, Sitemap, Wireframe, Design artifact, editing, generation | P06, P08 | M09, M13 | No task generation |
| **P10** | Real Build generation, canvas, Kanban, dependencies, tracking, handoff/export | P06, P08, P09 | M10, M14, M22 | No durable jobs yet |
| **P11** | Durable job orchestration, retry, idempotency, progress, cancellation, recovery | P06 | — | Moves worker foundation earlier if P07-P10 need it |
| **P12** | Midtrans, subscription lifecycle, plan enforcement, usage reconciliation, transactions | P02, P03, P06 | M15, M16, M19 | No admin operations |
| **P13** | Real admin backend: authorized queries, operations, real data | P03, P04, P12 | M17, M18 | No production hardening |
| **P14** | Security verification, regression checks, deployment prep, monitoring, backup/restore | All | M21 | Production release |

## Dependency Map

```
P00 (Audit)
 └─ P01 (Data Modeling)
     └─ P02 (PostgreSQL)
         ├─ P03 (Auth) ──┐
         │               ├─ P04 (Projects) ── P05 (Discovery/Stack) ── P06 (AI Gateway)
         │               │                                              ├─ P07 (Features)
         │               │                                              ├─ P08 (PRD/AC) ── P09 (Design) ── P10 (Build)
         │               │                                              └─ P11 (Durable Jobs)
         │               │
         │               └─ P12 (Billing/Midtrans)
         │                    └─ P13 (Admin)
         └─ P14 (Hardening)
```

## Roadmap Validation Notes

- **P06 (AI Gateway) before P07-P10:** Essential. All generation operations require real AI. The mock services use domain logic that would call AI; they need the real provider first.
- **P05 persistence before P06 AI:** Discovery and Tech Stack need durable storage for their drafts/completion state before AI generation replaces the mock recommendations. Two sub-phases: P05a (persistence), P05b (AI integration, during P06).
- **P11 (Durable Jobs) can be deferred to after P10** if P07-P10 generation services can work synchronously within request timeouts. If generation routinely exceeds 30s, move worker foundation to P06.
- **P12 (Billing) after P06:** AI usage accounting must exist before billing. The entitlement checks in P06 should be foundational (plan limits, usage counting) but payment integration can wait.
- **P13 (Admin) after P12:** Admin needs real user, subscription, and transaction data before replacing mock dashboards.

## Phase Deliverable Structure

Each phase produces:
1. Working code changes on `fullstack` branch
2. Updated migration matrix entries
3. Phase handoff document in `docs/backend/phases/`
4. Updated `progress.md`
5. Atomic commits with descriptive messages