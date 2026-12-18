# Multi-stage build producing a small Next.js standalone server image.
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build
# Initialise the embedded Postgres (PGlite) data directory at build time. initdb is
# the most memory-hungry step, and a fresh container would otherwise run it on boot.
RUN mkdir -p /app/.data && node --liftoff-only --input-type=module -e "import {PGlite} from '@electric-sql/pglite'; const db = await PGlite.create('/app/.data/pglite'); await db.close();"

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PGLITE_DIR=/app/.data/pglite \
    NODE_OPTIONS=--max-old-space-size=256
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
# Externalised DB drivers (see next.config.ts) need their full package contents, including WASM.
COPY --from=deps --chown=app:app /app/node_modules/@electric-sql ./node_modules/@electric-sql
COPY --from=build --chown=app:app /app/.data ./.data
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
# --liftoff-only keeps V8 from re-compiling PGlite's large WebAssembly module with
# its optimising tier, which spikes memory past 800 MB; with it the server peaks
# near 300 MB, inside a 512 MB container.
CMD ["node", "--liftoff-only", "server.js"]
