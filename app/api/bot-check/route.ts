import { NextResponse } from "next/server";

import { createBotChallenge } from "@/lib/bot-protection";

// A new challenge on every request, never one made at build time.
export const dynamic = "force-dynamic";

/**
 * A fresh signed proof-of-work challenge for the bot check (docs/adr/0010),
 * which the browser solves before a guarded request (lib/bot-check-client.ts).
 * Never cached: each challenge counts once. 503 on a deployment without
 * ALTCHA_HMAC_KEY, where guarded requests are refused anyway.
 */
export async function GET() {
  const challenge = await createBotChallenge();
  const headers = { "Cache-Control": "no-store" };

  if (!challenge) return NextResponse.json({ error: "The bot check is not configured." }, { status: 503, headers });

  return NextResponse.json(challenge, { headers });
}
