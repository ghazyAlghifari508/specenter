# F26 performance observations

Measured on the actual repository after remediation. No invented scores.

## Environment

| Item            | Value                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------- |
| OS              | Windows 10.0.26200 (x64)                                                                              |
| Node / pnpm     | Node 24.20.0 / pnpm workspace                                                                         |
| Server          | `pnpm dev` (Vite 8.4.0), localhost:3000, warm HMR server                                              |
| Browser         | Chromium via Playwright 1.65.1 (headless), 1440×900                                                   |
| Project fixture | 1 project (Campus Equipment): 8 PRD sections, 1 module / 4 features, 17 acceptance criteria, 10 tasks |
| Admin fixture   | 1,248 synthetic users, 30 audit entries, 27 AI operations                                             |
| Appearance      | Light                                                                                                 |

## Navigation timings (dev server, warm, single run per route)

`PerformanceNavigationTiming` read after `load` + 1.2 s settle. TTFB includes Vite module transforms; this is a development server, not production.

| Route                    |  TTFB | DOMContentLoaded |   Load | Time until heading visible* |
| ------------------------ | ----: | ---------------: | -----: | --------------------------: |
| `/app`                   | 26 ms |            67 ms |  96 ms |                     ~102 ms |
| `/projects/:id/features` | 29 ms |            66 ms |  78 ms |                      ~89 ms |
| `/projects/:id/prd`      | 41 ms |            75 ms |  90 ms |                     ~123 ms |
| `/projects/:id/tasks`    | 82 ms |           130 ms | 147 ms |                     ~113 ms |
| `/admin/users`           | 34 ms |            97 ms | 112 ms |                     ~100 ms |

\*The capture script waited a fixed 900 ms after load before measuring; the last column is the total minus that settle window, so it reflects navigation + first paint of the route shell, not full data hydration.

## Interaction observations

- Task Canvas (Dagre): 10 nodes rendered within ~2 s at 390×844 and 1440×900; screenshot taken at 800 ms still showed “Loading dependency canvas…”, so initial canvas bootstrap is between 0.8 s and 2 s on the dev server.
- Feature Canvas (React Flow + ELK worker): initial project (6 nodes) reached interactive canvas and `Generate PRD` within the 30 s assertion budget in the journey; screenshots captured at 2.6 s show the laid-out graph.
- PRD workspace (Tiptap): editor and assistant panel interactive within ~1 s of load on the fixture.
- Admin tables: first page of 1,248 synthetic users renders within the ~100 ms route budget; pagination/filter changes are client-side.
- Reloads of every tested state (dashboard, PRD edit, Kanban, admin filters, pending payment) restored without visible re-initialization stalls.

## Production build

`pnpm build` (Vite + Nitro) completed in **20.2–23.7 s** across runs; output `.output` ≈ 19 MB (server + client).

Largest client assets (raw / gzip):

| Asset                                                  | Size                  |
| ------------------------------------------------------ | --------------------- |
| `index-*.js` (shared entry)                            | 833.61 kB / 257.03 kB |
| `editor-extensions-*.js` (PRD Tiptap extensions, lazy) | 496.48 kB / 156.86 kB |
| `elk.worker-*.js` (Feature Canvas worker, lazy)        | 1,566.40 kB           |
| `prd-workspace-*.js`                                   | 141.60 kB / 36.61 kB  |
| `feature-canvas-page-*.js`                             | 107.66 kB / 26.82 kB  |
| `ac-*.js`                                              | 88.98 kB / 22.48 kB   |
| `tech-stack-page-*.js`                                 | 75.38 kB / 16.82 kB   |
| `tasks-*.js`                                           | 66.38 kB / 15.44 kB   |
| `_public-*.js`                                         | 63.36 kB / 13.58 kB   |
| `admin-*.js`                                           | 43.55 kB / 11.61 kB   |
| `app-*.css`                                            | 144.01 kB / 24.69 kB  |

Heavy surfaces remain split into their own chunks (Tiptap, React Flow, ELK worker, admin). The shared entry includes React, TanStack Router/Start and Base UI; no accidental eager import of editor/canvas/admin modules was found while tracing the bundles.

## Browser errors

50 route captures (25 routes × Light/Dark) plus 12 responsive captures produced **zero** console errors, zero page errors, and zero requests to external providers. The two warnings present at baseline (hidden React Flow attribution, route-file code-split) were fixed during F26.

## Remediation

No measured bottleneck justified a performance rewrite. Changes that reduce avoidable work were made for correctness/quality rather than speed:

- Task plan is committed once at generation (D-01), removing a redundant in-memory seed/save cycle on every Tasks mount.
- AC module filter options are deduplicated (D-05), preventing duplicated React children.
- Landing demo controls no longer expand the document (D-04), avoiding layout work on an overflowed page.

No frame-rate, latency-improvement, or Lighthouse-score claim is made. Production-server measurements (minified assets, cold cache, CDN) are out of scope for F26.
