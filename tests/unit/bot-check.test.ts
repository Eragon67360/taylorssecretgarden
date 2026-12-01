import { pbkdf2Sync } from "node:crypto";

import { solveChallenge } from "altcha-lib";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BOT_CHECK_HEADER } from "@/lib/bot-check-routes";
import { ALTCHA_COST, decodePayload, deriveKey, encodePayload } from "@/lib/bot-check-pow";
import { createBotChallenge, isBot, verifyBotCheck } from "@/lib/bot-protection";

// The bot check (docs/adr/0010): the browser's key function, the payload, and the server's verdicts.
const KEY = "unit-test-signing-key";

const guarded = (header?: string) =>
  new Request("https://site.test/api/swiftter/posts", { method: "POST", headers: header ? { [BOT_CHECK_HEADER]: header } : {} });

async function solved(nowMs?: number): Promise<string> {
  const challenge = await createBotChallenge(nowMs);

  if (!challenge) throw new Error("no challenge");
  const solution = await solveChallenge({ challenge, deriveKey });

  if (!solution) throw new Error("not solved");

  return encodePayload({ challenge, solution });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the browser's key function", () => {
  it("derives the same bytes as node:crypto's PBKDF2", async () => {
    const salt = new Uint8Array([1, 2, 3, 4]);
    const password = new Uint8Array([5, 6, 7, 8]);
    const { derivedKey } = await deriveKey(
      { algorithm: "PBKDF2/SHA-256", cost: ALTCHA_COST, keyLength: 32, keyPrefix: "", nonce: "", salt: "" },
      salt,
      password,
    );

    expect(Buffer.from(derivedKey).toString("hex")).toBe(pbkdf2Sync(password, salt, ALTCHA_COST, 32, "sha256").toString("hex"));
  });
});

describe("the payload", () => {
  it("reads back what was encoded, and nothing else", async () => {
    vi.stubEnv("ALTCHA_HMAC_KEY", KEY);
    const header = await solved();

    expect(decodePayload(header)?.challenge.parameters.algorithm).toBe("PBKDF2/SHA-256");
    expect(decodePayload("e2e")).toBeNull();
    expect(decodePayload(btoa(JSON.stringify({ challenge: {}, solution: {} })))).toBeNull();
  });
});

describe("verifyBotCheck", () => {
  it("accepts a solved challenge once, and refuses it the second time", async () => {
    vi.stubEnv("ALTCHA_HMAC_KEY", KEY);
    const header = await solved();

    expect(await verifyBotCheck(header, KEY)).toBe(true);
    expect(await verifyBotCheck(header, KEY)).toBe(false);
  });

  it("refuses a challenge signed with another key, a forged answer, an expired one and no header", async () => {
    vi.stubEnv("ALTCHA_HMAC_KEY", KEY);
    expect(await verifyBotCheck(await solved(), "another-key")).toBe(false);

    const payload = decodePayload(await solved());

    if (!payload) throw new Error("no payload");
    const forged = encodePayload({ ...payload, solution: { ...payload.solution, derivedKey: "00".repeat(32) } });

    expect(await verifyBotCheck(forged, KEY)).toBe(false);
    expect(await verifyBotCheck(await solved(Date.now() - 60 * 60 * 1000), KEY)).toBe(false);
    expect(await verifyBotCheck(null, KEY)).toBe(false);
    expect(await verifyBotCheck("x".repeat(5000), KEY)).toBe(false);
  });
});

describe("isBot", () => {
  it("with a key, lets only a solved challenge through", async () => {
    vi.stubEnv("ALTCHA_HMAC_KEY", KEY);

    expect(await isBot(guarded(await solved()))).toBe(false);
    expect(await isBot(guarded("e2e"))).toBe(true);
    expect(await isBot(guarded())).toBe(true);
  });

  it("on a deployment without a key, refuses everything and issues no challenge", async () => {
    vi.stubEnv("ALTCHA_HMAC_KEY", "");
    vi.stubEnv("APP_ENV", "production");
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await isBot(guarded("e2e"))).toBe(true);
    expect(await createBotChallenge()).toBeNull();
  });

  it("locally and in CI, is the stand-in: the header passes, its absence does not", async () => {
    vi.stubEnv("ALTCHA_HMAC_KEY", "");
    vi.stubEnv("APP_ENV", "");
    vi.stubEnv("VERCEL_ENV", "");

    expect(await isBot(guarded("e2e"))).toBe(false);
    expect(await isBot(guarded())).toBe(true);
    expect(await createBotChallenge()).not.toBeNull();
  });
});
