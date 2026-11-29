# Klung Stock (PWA) — Next.js standalone image
# BACKEND_URL is baked into the /api rewrite at build time (next.config.ts).

FROM oven/bun:1.4.2 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM oven/bun:1.4.2 AS build
WORKDIR /app
ARG BACKEND_URL=http://klung-backend:8000
# klang-client origin for sign-in handoff; NEXT_PUBLIC_* is inlined at build time (.env* is not in the context)
ARG NEXT_PUBLIC_CLIENT_URL=
ENV BACKEND_URL=$BACKEND_URL NEXT_PUBLIC_CLIENT_URL=$NEXT_PUBLIC_CLIENT_URL NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3002 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
EXPOSE 3002
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:3002/manifest.webmanifest >/dev/null || exit 1
CMD ["node", "server.js"]
