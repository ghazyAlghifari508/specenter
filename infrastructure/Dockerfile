# syntax=docker/dockerfile:1

# Specenter production image: TanStack Start/Nitro web + pg-boss worker +
# controlled migration entry in one reproducible artifact.
#
# Reproducibility trade-off: the runtime image keeps the lockfile-installed
# dependency tree (including `tsx`, which executes the TypeScript worker entry)
# instead of a pruned production-only tree. This keeps web, worker and the
# migration step on exactly one lockfile. Image size is the documented cost;
# see docs/backend/deployment.md.
#
# The base tag is floating by minor version (node:24-slim). Pin a digest when
# the operator selects the production host if byte-for-byte reproducibility is
# required.

FROM node:24-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@11.17.0
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# Public browser configuration is compile-time (Vite inlines VITE_*). Secrets
# are never passed here.
ARG VITE_APP_URL=""
ARG VITE_SENTRY_DSN=""
ENV VITE_APP_URL=$VITE_APP_URL
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN

RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.output ./.output
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=build /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=build /app/tsconfig.json ./tsconfig.json
COPY --from=build /app/drizzle.config.ts ./drizzle.config.ts
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/src ./src
COPY --from=build /app/worker ./worker

RUN chown -R node:node /app
USER node

EXPOSE 3000

# Liveness only: readiness (/api/ready) depends on external configuration and
# must not restart a healthy process.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Web entry. The worker and migration step use the same image with an
# overridden command (see infrastructure/compose.yml).
CMD ["node", ".output/server/index.mjs"]
