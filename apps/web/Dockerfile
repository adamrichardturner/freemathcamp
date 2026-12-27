# syntax=docker/dockerfile:1.7
# Build context: repository root (the web app depends on the workspace curriculum package).
# What reaches the context is listed in apps/web/Dockerfile.dockerignore.

FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate
WORKDIR /repo

# Install dependencies from manifests only, so code edits don't bust this layer.
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY packages/curriculum/package.json packages/curriculum/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter @fmc/web...

FROM deps AS build
# Names this build to browsers, so a tab left open across a deploy reloads instead of
# asking the new server for the old build's files. The deploy workflow passes the commit.
ARG DEPLOYMENT_ID=""
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_DEPLOYMENT_ID=$DEPLOYMENT_ID
COPY tsconfig.base.json ./
COPY packages/curriculum packages/curriculum
COPY apps/web apps/web
RUN pnpm --filter @fmc/web build

# Production: the standalone server and its traced dependencies, unprivileged user.
# Configuration (API_URL, PROXY_SECRET) arrives as environment variables at start.
# The server writes nothing to disk (see isrFlushToDisk in next.config.ts), so the
# container can run with a read-only filesystem.
FROM node:24-alpine AS prod
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
# A file the server answers itself, so the check does not depend on the API.
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/robots.txt >/dev/null || exit 1
CMD ["node", "apps/web/server.js"]
