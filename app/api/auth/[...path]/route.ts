import { NextResponse } from "next/server";

import { isAuthProxyRoute } from "@/lib/auth/proxy-routes";
import { getAuth } from "@/lib/auth/server";
import { isBot } from "@/lib/bot-protection";
import { BOT_REFUSAL, isBotCheckProtected } from "@/lib/bot-check-routes";

/*
  Neon Auth's API on this origin: sign-up, sign-in (email and Google),
  sign-out, the session, resetting a password and confirming an email
  address, and nothing else (lib/auth/proxy-routes.ts). Those requests are
  proxied to the branch's Neon Auth URL, and its session cookies are set here,
  first-party. Signing up, signing in and anything that sends an email are
  refused to bots (the bot check, docs/adr/0010) before they reach Neon Auth.
*/
type Context = { params: Promise<{ path: string[] }> };

/** Neon Auth's cookies (session, cached session data, OAuth challenge) all start with this. */
const AUTH_COOKIE_PREFIX = "__Secure-neon-auth";

/**
 * A visitor asking "am I signed in?" with no Neon Auth cookie at all (and no
 * Google sign-in coming back, which carries a query): the answer is no, so it
 * is given here instead of asking Neon Auth. Every visitor's check would
 * otherwise reach Neon Auth from this server's one address, and share its
 * rate limit with every sign-in.
 */
function isAnonymousSessionCheck(request: Request, path: string[]) {
  if (request.method !== "GET" || path.join("/") !== "get-session" || new URL(request.url).search) return false;

  return !(request.headers.get("cookie") ?? "").split(";").some((cookie) => cookie.trim().startsWith(AUTH_COOKIE_PREFIX));
}

const handler = async (request: Request, context: Context) => {
  // The decoded path segments, which are what Neon Auth's handler proxies
  // (so `sign%2Dup` cannot slip past as something else).
  const { path } = await context.params;

  // Only the endpoints this site uses are forwarded (lib/auth/proxy-routes.ts):
  // the rest of Neon Auth's API, and any oddly spelled path, stop here.
  if (!isAuthProxyRoute(request.method, path)) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });

  if (isAnonymousSessionCheck(request, path)) return NextResponse.json(null, { headers: { "Cache-Control": "private, no-store" } });

  if (isBotCheckProtected(request.method, `/api/auth/${path.join("/")}`) && (await isBot(request))) {
    // Shaped like Neon Auth's own errors, which the guestbook form reads (`code`).
    return NextResponse.json({ code: "BOT_DETECTED", message: BOT_REFUSAL }, { status: 403 });
  }

  const methods = getAuth().handler();

  return methods[request.method as keyof typeof methods](request, context);
};

export { handler as GET, handler as POST, handler as PUT, handler as DELETE, handler as PATCH };
