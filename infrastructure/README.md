# Specenter Infrastructure Foundation

This directory contains dormant deployment configuration templates aligned with Specenter's target Linux VPS architecture (`Docker Compose` + `Caddy` + `TanStack Start / Nitro` + `PostgreSQL` + future `Node.js pg-boss worker`).

## Important Boundaries (F01)

- **Not required for local development:** Run `pnpm dev` directly on Windows without Docker, WSL, PostgreSQL, or Caddy.
- **Not yet verified via container runtime:** Docker is not installed in the current local Windows environment, so `Dockerfile` and `compose.yml` are prepared structurally from the verified Nitro `.output/` build artifact and Caddy 2 documentation, not executed in a live Docker daemon.
- **Worker deferred:** The `worker` service in `compose.yml` is commented out because `worker/` is intentionally unimplemented during F01.
- **Database isolation:** PostgreSQL uses `expose: ["5432"]` (internal Docker network only) with no public host port mapping.
- **SSE streaming:** `Caddyfile` configures `reverse_proxy web:3000 { flush_interval -1 }` so future AI `text/event-stream` responses flush without proxy buffering.
