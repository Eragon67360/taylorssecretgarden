# The self-hosted image (docs/hosting.md): Coolify builds it from this file
# on the server and runs Next's standalone server. Vercel ignores it.
#
# Build arguments are read at build time as well as at run time, because some
# decisions are baked into the build: APP_ENV (indexing, robots.txt, the
# noindex header, the analytics script) and the Umami settings.

FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-bookworm-slim AS build
WORKDIR /app
ARG APP_ENV
ARG UMAMI_SCRIPT_URL
ARG UMAMI_WEBSITE_ID
ENV APP_ENV=$APP_ENV \
    UMAMI_SCRIPT_URL=$UMAMI_SCRIPT_URL \
    UMAMI_WEBSITE_ID=$UMAMI_WEBSITE_ID \
    BUILD_STANDALONE=1 \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# The hourly Swiftter job, run by the host's scheduler (docs/hosting.md).
COPY --from=build --chown=node:node /app/scripts/cron-moderation.mjs ./scripts/cron-moderation.mjs
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/robots.txt').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "server.js"]
