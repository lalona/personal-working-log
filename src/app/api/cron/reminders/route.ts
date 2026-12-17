import { createHash, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/env";
import { sendDueReminders } from "@/server/report-followup";

/** Compares hashes so the check takes the same time whatever the length of the guess. */
function isAuthorized(header: string | null): boolean {
  const expected = `Bearer ${getEnv().CRON_SECRET}`;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return header !== null && timingSafeEqual(digest(header), digest(expected));
}

/**
 * Daily Vercel Cron job (see `vercel.json`): sends the automatic reminders. Vercel calls it
 * with `Authorization: Bearer $CRON_SECRET`. Safe to call more than once a day.
 */
export async function GET(request: Request): Promise<Response> {
  if (!isAuthorized(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const run = await sendDueReminders();
  return Response.json(run, { headers: { "Cache-Control": "no-store" } });
}
