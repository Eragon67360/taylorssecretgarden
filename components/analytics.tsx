"use client";

import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import Script from "next/script";

import { redactUrl, UMAMI_BEFORE_SEND } from "@/lib/analytics";

/**
 * Vercel Web Analytics: page views, without cookies. The root layout renders
 * it on Vercel's production deployment only (previews and local builds have no
 * /_vercel/insights to load the script from). Every
 * address is cleaned of private query parameters first (lib/analytics.ts).
 */
export function Analytics() {
  return <VercelAnalytics beforeSend={(event) => ({ ...event, url: redactUrl(event.url) })} />;
}

type UmamiPayload = { url?: string; referrer?: string } & Record<string, unknown>;

/**
 * Umami's before-send hook: the same private parameters removed from the page
 * address and the referrer, each kept in the form Umami gave it (a path, or a
 * full address).
 */
function umamiBeforeSend(_type: string, payload: UmamiPayload): UmamiPayload {
  const clean = (value: string | undefined) => {
    if (!value) return value;

    const redacted = new URL(redactUrl(new URL(value, window.location.origin).toString()));

    return value.startsWith("/") ? `${redacted.pathname}${redacted.search}${redacted.hash}` : redacted.toString();
  };

  return { ...payload, url: clean(payload.url), referrer: clean(payload.referrer) };
}

// Set when this module loads, before the script below (afterInteractive) reads it by name.
if (typeof window !== "undefined") (window as unknown as Record<string, unknown>)[UMAMI_BEFORE_SEND] = umamiBeforeSend;

/**
 * Umami (self-hosted, cookieless): page views and the same custom events, on
 * the production deployment away from Vercel (docs/hosting.md). The root
 * layout renders it only when UMAMI_SCRIPT_URL and UMAMI_WEBSITE_ID are set.
 */
export function UmamiAnalytics({ scriptUrl, websiteId }: { scriptUrl: string; websiteId: string }) {
  return <Script data-before-send={UMAMI_BEFORE_SEND} data-website-id={websiteId} src={scriptUrl} strategy="afterInteractive" />;
}
