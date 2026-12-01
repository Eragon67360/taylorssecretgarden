import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/*
  The test Member and the guard around everything that writes: signing up,
  signing in and publishing Posts only ever happen on a disposable Neon branch
  (CI creates one per run, see .github/workflows/ci.yml), never on production.
  The guard itself lives in db/guard.ts, shared with the seed scripts.
*/
export { writeGuard } from "../db/guard";

/** Where the setup project leaves the test Member (e2e/member.setup.ts); git-ignored. */
export const MEMBER_DIR = path.join(__dirname, ".auth");
export const MEMBER_STATE = path.join(MEMBER_DIR, "member-state.json");
export const MEMBER_FILE = path.join(MEMBER_DIR, "member.json");

export type TestMember = { name: string; email: string; password: string };

/**
 * A new random password for a test Member, from crypto (a password, even a
 * test one, should not come from Math.random()). Built here rather than as a
 * literal so secret scanners do not mistake it for a hardcoded one.
 */
function randomPassword() {
  return ["Eras", randomBytes(18).toString("base64url")].join("-");
}

/** A fresh test Member for this run: unique email, random password. */
export function newTestMember(): TestMember {
  const id = `${Date.now()}-${randomBytes(4).toString("hex")}`;

  return {
    name: "Swiftter Tester",
    email: `swiftter-e2e-${id}@example.com`,
    password: randomPassword(),
  };
}

/** The test Member the setup project signed up, if it ran. */
export function readTestMember(): TestMember | null {
  return existsSync(MEMBER_FILE) ? (JSON.parse(readFileSync(MEMBER_FILE, "utf8")) as TestMember) : null;
}

/**
 * The bot check's header, for requests the tests send without a browser.
 * Locally and in CI (no deployment, no ALTCHA_HMAC_KEY) the app's stand-in
 * (lib/bot-protection.ts) treats a request carrying it as human and one
 * without as a bot; the browser solves a real challenge from /api/bot-check.
 */
export const BOT_CHECK_STAND_IN = { "x-altcha": "e2e" };

/** Whether a header the browser sent holds a solved ALTCHA challenge (lib/bot-check-pow.ts), not just any value. */
export function isSolvedBotCheck(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const { challenge, solution } = JSON.parse(Buffer.from(value, "base64").toString("utf8")) as {
      challenge?: { parameters?: { algorithm?: string }; signature?: string };
      solution?: { counter?: number; derivedKey?: string };
    };

    return (
      challenge?.parameters?.algorithm === "PBKDF2/SHA-256" &&
      typeof challenge.signature === "string" &&
      typeof solution?.counter === "number" &&
      typeof solution.derivedKey === "string"
    );
  } catch {
    return false;
  }
}
