import { describe, expect, it } from "vitest";

import { isBotCheckProtected } from "@/lib/bot-check-routes";

describe("The bot check's routes", () => {
  it("guard deleting one's account, but not reading one's own data", () => {
    expect(isBotCheckProtected("DELETE", "/api/swiftter/me")).toBe(true);
    expect(isBotCheckProtected("GET", "/api/swiftter/me")).toBe(false);
    expect(isBotCheckProtected("GET", "/api/swiftter/me/export")).toBe(false);
  });

  it("still guard every Swiftter write and signing up or in", () => {
    expect(isBotCheckProtected("POST", "/api/swiftter/posts")).toBe(true);
    expect(isBotCheckProtected("DELETE", "/api/swiftter/posts/abc")).toBe(true);
    expect(isBotCheckProtected("POST", "/api/swiftter/posts/abc/report")).toBe(true);
    expect(isBotCheckProtected("POST", "/api/swiftter/posts/abc/appeal")).toBe(true);
    expect(isBotCheckProtected("POST", "/api/auth/sign-up/email")).toBe(true);
    expect(isBotCheckProtected("GET", "/api/swiftter/posts")).toBe(false);
  });

  it("guard the requests that make Neon Auth send an email, not the ones that use what it sent", () => {
    expect(isBotCheckProtected("POST", "/api/auth/request-password-reset")).toBe(true);
    expect(isBotCheckProtected("POST", "/api/auth/send-verification-email")).toBe(true);
    expect(isBotCheckProtected("POST", "/api/auth/reset-password")).toBe(false);
    expect(isBotCheckProtected("POST", "/api/auth/email-otp/verify-email")).toBe(false);
  });

  it("guard a moderator's decisions, but not reading the moderation list", () => {
    expect(isBotCheckProtected("POST", "/api/swiftter/moderation/abc")).toBe(true);
    expect(isBotCheckProtected("GET", "/api/swiftter/moderation")).toBe(false);
  });
});
