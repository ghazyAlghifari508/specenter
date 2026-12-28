# SDD ledger — plan: docs/prompts/p1.md (P14 Production Hardening & Release)

Repo: C:\Coding\Web Development\saas\specenter
Branch: fullstack
Starting HEAD: 9d2e0c8
User-owned modifications preserved: docs/prompts/p1.md–p5.md, .superpowers/

## Pre-flight

- Plan is the P14 brief (80 sections), not a task-numbered plan. Workstreams derived from it.
- No spec file beyond docs/backend/*.p1.md is the binding authority; AGENTS.md is the engineering contract.

## Workstreams

1. Runtime authority audit + deferred capability boundaries
2. Contact backend (M21) + delivery configuration
3. Production configuration validation + health endpoints + security headers
4. Database integrity, migration verification, backup/restore tooling + drill
5. Deployment infrastructure (Dockerfile/compose/Caddy) + production build/runtime verification
6. Worker lifecycle + observability documentation/verification
7. Performance and test reliability
8. Final regression suite + skipped test evaluation
9. Release documentation + final handoff
