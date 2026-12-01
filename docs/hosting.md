# Hosting away from Vercel

The site is moving from Vercel to a server of the owner's at Hetzner, run by Coolify (the same server as Le Bon Tempérament). Until the cutover, Vercel serves production and nothing here changes it. This page says how the self-hosted deployment is built and what it needs.

## Build

Coolify builds the `Dockerfile` at the repository root, on the server, from `main`:

- `BUILD_STANDALONE=1` (set in the Dockerfile) makes `next build` emit Next's standalone server; Vercel builds leave it unset.
- The image runs `node server.js` as the `node` user on port 3000, with a health check on `/robots.txt`.
- **Build arguments**: `APP_ENV=production`, plus `UMAMI_SCRIPT_URL` and `UMAMI_WEBSITE_ID`. They are read at build time (indexing, robots.txt, the noindex header and the analytics script are decided then), so they must be build arguments as well as runtime variables.
- The build fetches the Deezer tracklists and the Google fonts for the social cards, so the server needs outbound HTTPS while it builds.

## Environment

`lib/deploy-env.ts` reads `APP_ENV` where Vercel's `VERCEL_ENV` is missing, and `APP_ENV` wins when both are set. Everything that asked "is this Vercel production?" asks "is this production?" instead: indexing, the seed and moderator guards, the analytics script.

Runtime variables, as in `.env.example`: `APP_ENV`, `DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `REQUIRE_EMAIL_VERIFICATION`, `RESEND_API_KEY`, `CRON_SECRET`, `OWNER_ALERTS_GITHUB_TOKEN`, `AI_GATEWAY_API_KEY`, `ALTCHA_HMAC_KEY`, `UMAMI_SCRIPT_URL`, `UMAMI_WEBSITE_ID`. Values live in Coolify, never in the repository.

- **AI moderation**: off Vercel there is no OIDC token, so `AI_GATEWAY_API_KEY` is required, or every Post waits for the hourly re-check. `SWIFTTER_MODERATION=fake` is ignored when `APP_ENV` is set.
- **Analytics**: Vercel Web Analytics on Vercel, Umami on the self-hosted production. Both get the same events (`lib/analytics.ts`) and the same private query parameters removed.
- **Bot protection**: ALTCHA proof-of-work ([ADR-0010](adr/0010-altcha-replaces-botid.md)), the same on Vercel and on the server. `ALTCHA_HMAC_KEY` is required on every deployment: without it `lib/bot-protection.ts` refuses every guarded request (sign-up, sign-in, Swiftter writes). Generate it with `openssl rand -hex 32` and set it as a secret; changing it only invalidates challenges handed out in the last 10 minutes.

## Hourly job

Vercel Cron calls `/api/cron/moderation` every hour (`vercel.json`). On the server, a Coolify scheduled task does it, inside the app's container:

- command: `node scripts/cron-moderation.mjs`
- frequency: `0 * * * *`

The script calls the route on the same container with `Authorization: Bearer $CRON_SECRET`, prints the status and exits non-zero on a failure. Only one of the two schedulers may run at a time: the `crons` entry leaves `vercel.json` at the cutover.

## Database

Unchanged: Neon, project `taylorssecretgarden`, with Neon Auth (docs/adr/0003, 0004). Migrations still run from the Migrate production workflow.
