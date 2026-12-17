import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, emailLog, reportRevisions, settings, timeEntries } from "@/db/schema";
import { consoleOutbox, setMailTransport } from "@/lib/mailer";
import { decideReview } from "@/server/review";
import { sendDueReminders, sendReportReminder } from "@/server/report-followup";
import { getSendPreview, sendReport, type SendFx } from "@/server/report-send";
import { createDraft, getReport } from "@/server/reports";
import { GET } from "@/app/api/cron/reminders/route";

const FX: SendFx = { rate: "18.4930", date: "2026-12-11", source: "banxico" };
const NOW = new Date("2026-12-16T15:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
let acmeId = "";

/** A report sent `daysAgo` days before NOW, with its email delivered. */
async function reportSent(daysAgo: number, description = "ACME-1 trabajo") {
  const [entry] = await db
    .insert(timeEntries)
    .values({ clientId: acmeId, workDate: "2026-12-01", minutes: 60, description })
    .returning({ id: timeEntries.id });
  const reportId = await createDraft({ clientId: acmeId, entryIds: [entry!.id] });
  const { fingerprint } = await getSendPreview(reportId, FX);
  await sendReport({ reportId, fingerprint, fx: FX });
  const revision = (await getReport(reportId))!.revision!;
  await db
    .update(reportRevisions)
    .set({ sentAt: new Date(NOW.getTime() - daysAgo * DAY) })
    .where(eq(reportRevisions.id, revision.id));
  return { reportId, revisionId: revision.id, token: revision.token };
}

async function revisionRow(id: string) {
  const [row] = await db.select().from(reportRevisions).where(eq(reportRevisions.id, id));
  return row!;
}

const failingTransport = {
  name: "smtp" as const,
  async send() {
    throw new Error("connection refused");
  },
};

beforeEach(async () => {
  const [row] = await db
    .insert(clients)
    .values({
      name: "Acme Corp",
      reviewerName: "Ana Revisora",
      reviewerEmail: "ana@example.com",
      rateUsd: "40.00",
      ivaPercent: "16.00",
    })
    .returning({ id: clients.id });
  acmeId = row!.id;
  consoleOutbox.length = 0;
});

afterEach(() => {
  setMailTransport(null);
  vi.useRealTimers();
});

describe("sendDueReminders", () => {
  it("reminds only reports sent at least 3 days ago, once", async () => {
    const twoDays = await reportSent(2, "ACME-2 dos días");
    const threeDays = await reportSent(3, "ACME-3 tres días");
    consoleOutbox.length = 0;

    expect(await sendDueReminders(NOW)).toEqual({ sent: 1, failed: 0 });
    expect(consoleOutbox).toHaveLength(1);
    expect(consoleOutbox[0]!.to).toBe("ana@example.com");
    expect(consoleOutbox[0]!.text).toContain(`/r/${threeDays.token}`);
    expect(await revisionRow(threeDays.revisionId)).toMatchObject({ remindersSent: 1, lastReminderAt: NOW });
    expect(await revisionRow(twoDays.revisionId)).toMatchObject({ remindersSent: 0, lastReminderAt: null });
    expect(await db.select().from(emailLog).where(eq(emailLog.kind, "reminder"))).toHaveLength(1);

    // Running the job again (the same day, or days later) sends no duplicate.
    expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 0 });
    expect(await sendDueReminders(new Date(NOW.getTime() + 5 * DAY))).toEqual({ sent: 1, failed: 0 });
    expect(consoleOutbox).toHaveLength(2);
    expect(consoleOutbox[1]!.text).toContain(`/r/${twoDays.token}`);
  });

  it("doesn't send twice when two runs overlap", async () => {
    await reportSent(4);
    consoleOutbox.length = 0;
    const runs = await Promise.all([sendDueReminders(NOW), sendDueReminders(NOW)]);
    expect(runs[0]!.sent + runs[1]!.sent).toBe(1);
    expect(consoleOutbox).toHaveLength(1);
  });

  it("uses the days from the settings", async () => {
    await db
      .insert(settings)
      .values({ id: 1, reminderAfterDays: 5 })
      .onConflictDoUpdate({
        target: settings.id,
        set: { reminderAfterDays: 5 },
      });
    await reportSent(4);
    expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 0 });
    expect(await sendDueReminders(new Date(NOW.getTime() + DAY))).toEqual({ sent: 1, failed: 0 });
  });

  it("skips decided reports, failed report emails and reports already reminded by hand", async () => {
    const decided = await reportSent(4, "ACME-4 aprobado");
    await decideReview({
      token: decided.token,
      input: { decision: "approved", name: "Ana Revisora", comment: "" },
      ip: null,
      userAgent: null,
    });
    const undelivered = await reportSent(4, "ACME-5 sin correo");
    await db
      .update(reportRevisions)
      .set({ emailSentOk: false })
      .where(eq(reportRevisions.id, undelivered.revisionId));
    const remindedByHand = await reportSent(4, "ACME-6 a mano");
    expect(await sendReportReminder(remindedByHand.reportId)).toEqual({ status: "sent" });
    consoleOutbox.length = 0;

    expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 0 });
    expect(consoleOutbox).toHaveLength(0);
  });

  it("gives the reminder back when the email fails, so the next run tries again", async () => {
    const report = await reportSent(3);
    setMailTransport(failingTransport);
    expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 1 });
    expect(await revisionRow(report.revisionId)).toMatchObject({ remindersSent: 0, lastReminderAt: null });

    setMailTransport(null);
    consoleOutbox.length = 0;
    expect(await sendDueReminders(NOW)).toEqual({ sent: 1, failed: 0 });
    expect(consoleOutbox).toHaveLength(1);
  });
});

describe("GET /api/cron/reminders", () => {
  const call = (authorization?: string) =>
    GET(
      new Request("http://localhost:3000/api/cron/reminders", {
        headers: authorization ? { authorization } : {},
      }),
    );

  it("refuses requests without the secret", async () => {
    await reportSent(3);
    consoleOutbox.length = 0;
    for (const header of [undefined, "Bearer wrong-secret", "integration-test-cron-secret"]) {
      const response = await call(header);
      expect(response.status).toBe(401);
    }
    expect(consoleOutbox).toHaveLength(0);
  });

  it("sends the due reminders with the secret", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    await reportSent(3);
    consoleOutbox.length = 0;
    const response = await call("Bearer integration-test-cron-secret");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sent: 1, failed: 0 });
    expect(consoleOutbox).toHaveLength(1);
  });
});
