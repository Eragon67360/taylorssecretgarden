/**
 * The routes the bot check guards: the ones a script would abuse. The browser
 * attaches a solved ALTCHA proof of work to requests matching these
 * (lib/bot-check-client.ts, started by instrumentation-client.ts) and the
 * routes refuse requests without a valid one (lib/bot-protection.ts,
 * docs/adr/0010): every Swiftter write (lib/member-write.ts), and signing up
 * or signing in (email or Google), checked in front of Neon Auth in
 * app/api/auth/[...path], and the two requests that make Neon Auth send an
 * email (a reset link, a verification code), which a script could otherwise
 * aim at anyone's inbox. Setting the new password and entering the code are
 * not guarded: they need what the email carried, and the Member comes to them
 * from that email.
 *
 * `*` matches the rest of the path.
 */
export const BOT_CHECK_ROUTES = [
  { path: "/api/swiftter/posts", method: "POST" },
  // Tearing up, resharing and undoing it, "check again", reporting, appealing: every other Swiftter write (lib/member-write.ts).
  { path: "/api/swiftter/posts/*", method: "POST" },
  { path: "/api/swiftter/posts/*", method: "DELETE" },
  // Deleting one's account (app/api/swiftter/me).
  { path: "/api/swiftter/me", method: "DELETE" },
  // A moderator's decisions (app/api/swiftter/moderation/[id]); reading the list is not a write.
  { path: "/api/swiftter/moderation/*", method: "POST" },
  { path: "/api/auth/sign-up/*", method: "POST" },
  { path: "/api/auth/sign-in/*", method: "POST" },
  { path: "/api/auth/request-password-reset", method: "POST" },
  { path: "/api/auth/send-verification-email", method: "POST" },
];

/** What a Member reads when the bot check refuses their request (403). */
export const BOT_REFUSAL = "This browser couldn't be checked just now. Reload the page and try again.";

/** The header carrying the solved proof of work (base64 JSON: the signed challenge and its solution). */
export const BOT_CHECK_HEADER = "x-altcha";

/** Where the browser gets a fresh signed challenge (app/api/bot-check/route.ts). */
export const BOT_CHECK_CHALLENGE_PATH = "/api/bot-check";

/** Whether a request (method and path) is one the bot check guards. */
export function isBotCheckProtected(method: string, pathname: string): boolean {
  return BOT_CHECK_ROUTES.some(
    (route) => route.method === method.toUpperCase() && (route.path.endsWith("/*") ? pathname.startsWith(route.path.slice(0, -1)) : pathname === route.path),
  );
}
