# Specenter Dedicated Worker Boundary

This directory reserves the dedicated Node.js background worker boundary for future durable job processing using `pg-boss` and PostgreSQL.

## Current Status (F01)

- **Status:** Deferred (dormant boundary only).
- **Active worker process:** None.
- **Database connection:** None.

## Architectural Rules

1. The worker runs as a separate Node.js process in this same repository (modular monolith) and shares domain schemas/services with the TanStack Start web application.
2. Do not start or connect a worker process during normal frontend development (`pnpm dev`).
3. Do not register queues, polling loops, or job handlers until the backend phase implements PostgreSQL persistence and AI artifact generation.
