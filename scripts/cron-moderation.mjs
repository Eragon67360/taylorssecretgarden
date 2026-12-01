/* eslint-disable no-console -- command-line script: its output is the report */
// Swiftter's hourly job (app/api/cron/moderation) away from Vercel Cron: the
// host's scheduler runs `node scripts/cron-moderation.mjs` inside the app's
// container every hour (docs/hosting.md). It calls the route on the same
// container with the CRON_SECRET it shares with the app, prints the result
// and exits non-zero on a failure, so the scheduler shows it.
const secret = process.env.CRON_SECRET;
const port = process.env.PORT || "3000";

if (!secret) {
  console.error("CRON_SECRET is not set");
  process.exit(1);
}

try {
  const response = await fetch(`http://127.0.0.1:${port}/api/cron/moderation`, {
    headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(5 * 60 * 1000),
  });

  console.log(response.status, await response.text());
  process.exit(response.ok ? 0 : 1);
} catch (error) {
  console.error(error);
  process.exit(1);
}
