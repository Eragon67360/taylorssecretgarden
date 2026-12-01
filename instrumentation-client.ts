import { startBotCheck } from "@/lib/bot-check-client";

// The bot check (docs/adr/0010): wraps `fetch` so the requests it guards
// (lib/bot-check-routes.ts) carry a solved proof of work. Pages that never
// sign in or publish only download this small wrapper.
startBotCheck();
