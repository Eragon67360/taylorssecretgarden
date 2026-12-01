import { solveChallenge, type Challenge } from "altcha-lib";

import { BOT_CHECK_CHALLENGE_PATH, BOT_CHECK_HEADER, isBotCheckProtected } from "./bot-check-routes";
import { deriveKey, encodePayload } from "./bot-check-pow";

/*
  The bot check's browser half (docs/adr/0010), started once by
  instrumentation-client.ts. It wraps the global `fetch`: a request to a
  guarded route (lib/bot-check-routes.ts) first gets a signed challenge from
  this site, solves it (ALTCHA proof of work, under a second on most devices)
  and carries the answer in one header. Nothing to click, no third party.

  To keep the wait off the click, the first focus in a text field (signing in,
  writing a note) solves one challenge ahead; a guarded request uses it if it
  is still fresh, else solves its own. Pages read without typing fetch nothing. Each answer is used once. A
  challenge that cannot be fetched or solved sends the request without the
  header, and the server's refusal says to reload.
*/

/** Leave this much of a challenge's life unused, so an answer never expires on its way. */
const MARGIN_SECONDS = 60;

type Ready = { header: string; expiresAt: number };

let ahead: Promise<Ready | null> | null = null;

async function solveOne(): Promise<Ready | null> {
  try {
    const response = await originalFetch(BOT_CHECK_CHALLENGE_PATH, { cache: "no-store", credentials: "same-origin" });

    if (!response.ok) return null;
    const challenge = (await response.json()) as Challenge;
    const solution = await solveChallenge({ challenge, deriveKey });

    if (!solution) return null;

    return { header: encodePayload({ challenge, solution }), expiresAt: challenge.parameters.expiresAt ?? 0 };
  } catch {
    return null;
  }
}

/** A fresh answer: the one solved ahead if still good (then another starts), else a new one. */
async function takeAnswer(): Promise<string | null> {
  const prepared = ahead ? await ahead : null;

  ahead = null;
  if (prepared && prepared.expiresAt - MARGIN_SECONDS > Date.now() / 1_000) {
    ahead = solveOne();

    return prepared.header;
  }

  return (await solveOne())?.header ?? null;
}

function guardedRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  const request = input instanceof Request ? input : null;
  const url = new URL(request?.url ?? String(input), window.location.href);
  const method = init?.method ?? request?.method ?? "GET";

  return url.origin === window.location.origin && isBotCheckProtected(method, url.pathname);
}

let originalFetch: typeof fetch = (...args) => fetch(...args);

/** Wraps `fetch` (once) and starts solving ahead on the first focus in a text field. */
export function startBotCheck() {
  if (typeof window === "undefined" || (window as { __botCheck?: boolean }).__botCheck) return;
  (window as { __botCheck?: boolean }).__botCheck = true;

  originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!guardedRequest(input, init)) return originalFetch(input, init);

    const answer = await takeAnswer();
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));

    if (answer) headers.set(BOT_CHECK_HEADER, answer);

    return originalFetch(input, { ...init, headers });
  };

  const warmUp = (event: FocusEvent) => {
    const target = event.target as HTMLElement | null;

    if (!target?.matches?.("input, textarea, [contenteditable]")) return;
    window.removeEventListener("focusin", warmUp, true);
    ahead ??= solveOne();
  };

  window.addEventListener("focusin", warmUp, true);
}
