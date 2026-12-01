import type { Challenge, DeriveKeyFunction, Solution } from "altcha-lib/types";

/*
  ALTCHA's proof of work, the parts both sides share (docs/adr/0010). The
  server signs a challenge (lib/bot-protection.ts); the browser finds the
  counter whose PBKDF2 key starts with the challenge's prefix
  (lib/bot-check-client.ts) and sends both back in one header.

  altcha-lib's own key functions use node:crypto, so this one uses Web Crypto,
  which the browser and Node both have: the server verifies with the same
  function the browser solved with.
*/

export const ALTCHA_ALGORITHM = "PBKDF2/SHA-256";
/**
 * PBKDF2 iterations per attempt, and how many attempts the answer takes
 * (picked at random in this range). Measured 1 Dec 2026: 0.31 ms an attempt
 * on a server core, so 0.3 to 0.6 s; a slow phone is several times slower,
 * which is why the browser starts on it as soon as someone touches the page.
 */
export const ALTCHA_COST = 1_000;
export const ALTCHA_COUNTER_RANGE = { min: 1_000, max: 2_000 } as const;
/** How long a challenge may be solved and used. */
export const ALTCHA_TTL_SECONDS = 10 * 60;

/** PBKDF2 through Web Crypto: the same bytes as node:crypto's pbkdf2 for the same inputs. */
export const deriveKey: DeriveKeyFunction = async (parameters, salt, password) => {
  const key = await crypto.subtle.importKey("raw", password as BufferSource, "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: parameters.cost, hash: "SHA-256" },
    key,
    (parameters.keyLength ?? 32) * 8,
  );

  return { derivedKey: new Uint8Array(bits) };
};

export type BotCheckPayload = { challenge: Challenge; solution: Solution };

/** The header's value: base64 of the JSON. */
export function encodePayload(payload: BotCheckPayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";

  for (const byte of bytes) binary += String.fromCharCode(byte);

  return btoa(binary);
}

/** The header's value read back, or null when it is not a payload of this algorithm. */
export function decodePayload(value: string): BotCheckPayload | null {
  try {
    const binary = atob(value);
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))) as unknown;

    if (!data || typeof data !== "object") return null;
    const { challenge, solution } = data as Partial<BotCheckPayload>;
    const p = challenge?.parameters;

    if (
      !p ||
      p.algorithm !== ALTCHA_ALGORITHM ||
      typeof p.nonce !== "string" ||
      typeof p.salt !== "string" ||
      typeof p.keyPrefix !== "string" ||
      typeof p.expiresAt !== "number" ||
      typeof challenge?.signature !== "string" ||
      typeof solution?.counter !== "number" ||
      typeof solution.derivedKey !== "string"
    ) {
      return null;
    }

    return { challenge, solution };
  } catch {
    return null;
  }
}
