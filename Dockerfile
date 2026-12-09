# syntax=docker/dockerfile:1

# ---- base: Node LTS + pnpm --------------------------------------------------
FROM node:26-slim AS base
RUN npm install -g pnpm@12.25.1 && npm cache clean --force
WORKDIR /app

# ---- dev: source is bind-mounted by compose.dev.yaml -------------------------
# Dependencies are installed into container volumes on start, so the host's
# node_modules (built for Windows/macOS) are never used inside Linux.
FROM base AS dev
ENV NODE_ENV=development
CMD ["sh", "-c", "pnpm install --frozen-lockfile --store-dir /pnpm-store && pnpm --filter @keeyl/core migrate:dev && pnpm --filter @keeyl/core dev"]

# ---- build: compile core and collect its production dependencies -------------
FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter "@keeyl/core..." build
RUN pnpm --filter @keeyl/core deploy --prod /out

# ---- core: production image ---------------------------------------------------
FROM node:26-slim AS core
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./package.json
COPY --from=build /app/packages/core/dist ./dist
COPY --from=build /app/packages/core/migrations ./migrations
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/healthz').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]
