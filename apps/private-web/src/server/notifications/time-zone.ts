import { notificationSummarySchema } from "@ice24/contracts";
import { cache } from "react";
import type { BrowserSession } from "../session/session";
import { callPrivateApi } from "../session/supabase-auth";

/** Capture one request instant on the server; clients receive it as hydration data. */
export const notificationRequestTime = cache(() => Date.now());

/** Only notification metadata, under notifications.read; no account directory permission. */
export async function loadNotificationTimeZone(session: BrowserSession): Promise<string | null> {
  try {
    const response = await callPrivateApi("notifications/summary", session, {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const summary = notificationSummarySchema.safeParse(await response.json());
    return summary.success ? (summary.data.timeZone ?? null) : null;
  } catch {
    return null;
  }
}
