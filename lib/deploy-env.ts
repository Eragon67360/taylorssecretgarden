/*
  Which deployment this is: "production", "preview" or "development", or
  undefined for a local `next dev` / `next start` and CI.

  On Vercel it is VERCEL_ENV, set by the platform. Anywhere else (the
  self-hosted server, docs/hosting.md) APP_ENV says it, and wins when both are
  set. Builds read it too (indexing, the analytics script), so a host other
  than Vercel must set APP_ENV at build time as well as at run time.

  Pure and without path aliases: next.config.ts imports lib/indexing.ts,
  which imports this, before the app's build exists.
*/

type Env = Record<string, string | undefined>;

export type DeployEnv = "production" | "preview" | "development";

/** The deployment's environment, from APP_ENV, else VERCEL_ENV. */
export function deployEnv(env: Env = process.env): DeployEnv | undefined {
  const value = env.APP_ENV?.trim() || env.VERCEL_ENV?.trim();

  return value === "production" || value === "preview" || value === "development" ? value : undefined;
}

/** Whether this is the production deployment (Vercel's, or the self-hosted one). */
export function isProductionDeployment(env: Env = process.env): boolean {
  return deployEnv(env) === "production";
}
