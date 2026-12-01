import "server-only";

import { createHmac, randomBytes } from "node:crypto";

import { CappedMap, createChallenge, randomInt, verifySolution, type Challenge } from "altcha-lib";

import { BOT_CHECK_HEADER } from "./bot-check-routes";
import { ALTCHA_ALGORITHM, ALTCHA_COST, ALTCHA_COUNTER_RANGE, ALTCHA_TTL_SECONDS, decodePayload, deriveKey } from "./bot-check-pow";
import { deployEnv } from "./deploy-env";

/**
 * The bot check's server half (docs/adr/0010): signed ALTCHA proof-of-work
 * challenges, and whether a request to a guarded route
 * (lib/bot-check-routes.ts) must be refused as a bot (403).
 *
 * On any deployment (Vercel or self-hosted: VERCEL_ENV or APP_ENV set,
 * lib/deploy-env.ts), challenges are signed with ALTCHA_HMAC_KEY and a request
 * passes only with a solved, unexpired challenge used once. Without the key a
 * deployment refuses every guarded request (fails closed) and logs why.
 *
 * Locally and in CI (no deployment, no key), challenges are signed with a key
 * made for the process, and the check is a stand-in: a request carrying the
 * header passes and one without is refused, which is what the Playwright
 * suite checks. The browser still solves real challenges there.
 */

/** Longest header accepted: a payload is about 700 characters. */
const MAX_HEADER_CHARS = 4_000;

const configuredKey = () => process.env.ALTCHA_HMAC_KEY?.trim() || null;

let localKey: string | null = null;
let warned = false;

/** The signing key, a key for this process when it is not a deployment, or null (a deployment without one). */
function signingKey(): string | null {
  const key = configuredKey();

  if (key) return key;
  if (deployEnv()) {
    if (!warned) {
      warned = true;
      // eslint-disable-next-line no-console
      console.error("ALTCHA_HMAC_KEY is not set: every request the bot check guards is refused.");
    }

    return null;
  }
  localKey ??= randomBytes(32).toString("hex");

  return localKey;
}

/** A second secret for the derived key's signature, so a check is one HMAC. */
const keySignatureSecret = (key: string) => createHmac("sha256", key).update("altcha-key-signature").digest("hex");

/** A fresh signed challenge, or null on a deployment without ALTCHA_HMAC_KEY. */
export async function createBotChallenge(nowMs = Date.now()): Promise<Challenge | null> {
  const key = signingKey();

  if (!key) return null;

  return createChallenge({
    algorithm: ALTCHA_ALGORITHM,
    cost: ALTCHA_COST,
    counter: randomInt(ALTCHA_COUNTER_RANGE.max, ALTCHA_COUNTER_RANGE.min),
    deriveKey,
    expiresAt: Math.floor(nowMs / 1_000) + ALTCHA_TTL_SECONDS,
    hmacSignatureSecret: key,
    hmacKeySignatureSecret: keySignatureSecret(key),
  });
}

/*
  Challenges already used, until they expire: a solved challenge counts once.
  Per server instance, which on the self-hosted server is the only one; on
  Vercel's functions a replay to another instance is bounded by the expiry.
*/
const used = new CappedMap<string, number>({ maxSize: 20_000 });

function markUsed(nonce: string, expiresAt: number): boolean {
  const now = Date.now() / 1_000;

  if ((used.get(nonce) ?? 0) > now) return false;
  used.set(nonce, expiresAt);

  return true;
}

/** Whether the header holds a valid, unexpired, unused solution signed with `key`. */
export async function verifyBotCheck(value: string | null, key: string): Promise<boolean> {
  if (!value || value.length > MAX_HEADER_CHARS) return false;

  const payload = decodePayload(value);

  if (!payload) return false;

  try {
    const result = await verifySolution({
      challenge: payload.challenge,
      solution: payload.solution,
      deriveKey,
      hmacSignatureSecret: key,
      hmacKeySignatureSecret: keySignatureSecret(key),
    });

    return result.verified && markUsed(payload.challenge.parameters.nonce, payload.challenge.parameters.expiresAt as number);
  } catch {
    return false;
  }
}

/** Whether a request to a guarded route comes from a bot, and must be refused (403). */
export async function isBot(request: Request): Promise<boolean> {
  const header = request.headers.get(BOT_CHECK_HEADER);
  const key = configuredKey();

  if (key) return !(await verifyBotCheck(header, key));
  // A deployment without a key: refused, and logged once (signingKey).
  if (deployEnv()) return signingKey() === null;

  // Locally and in CI: the stand-in.
  return !header;
}
