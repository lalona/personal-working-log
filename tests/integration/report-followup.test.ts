import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, reportRevisions, reports, timeEntries } from "@/db/schema";
import { consoleOutbox, setMailTransport } from "@/lib/mailer";
import { updateEntry } from "@/server/entries";
import {
  cancelReport,
  getReportHistory,
  resendReportEmail,
  sendReportReminder,
} from "@/server/report-followup";
import { getSendPreview, sendReport, type SendFx } from "@/server/report-send";
import { createDraft, getReport, ReportError } from "@/server/reports";

vi.mock("@/server/session", () => ({
  requireOwnerSession: vi.fn(async () => ({ userId: "owner", sessionId: "session" })),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const { cancelReportAction, resendReportEmailAction, sendReminderAction } =
  await import("@/app/(app)/reportes/actions");

const FX: SendFx = { rate: "18.4930", date: "2026-12-11", source: "banxico" };
let acmeId = "";

async function sentReport() {
  const ids: string[] = [];
  for (const [workDate, minutes] of [
    ["2026-12-01", 120],
    ["2026-12-02", 615],
  ] as const) {
    const [row] = await db
      .insert(timeEntries)
      .values({ clientId: acmeId, workDate, minutes, description: "ACME-1 trabajo" })
      .returning({ id: timeEntries.id });
    ids.push(row!.id);
  }
  const reportId = await createDraft({ clientId: acmeId, entryIds: ids });
  const { fingerprint } = await getSendPreview(reportId, FX);
  await sendReport({ reportId, fingerprint, fx: FX });
  const report = await getReport(reportId);
  return { reportId, ids, token: report!.revision!.token };
}

async function expectReportError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toSatisfy((error) => error instanceof ReportError && error.code === code);
}

const failingTransport = {
  name: "smtp" as const,
  async send() {
    throw new Error("connection refused");
  },
};

beforeEach(async () => {
  consoleOutbox.length = 0;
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
});

afterEach(() => setMailTransport(null));

describe("resendReportEmail", () => {
  it("sends the same email and link again, and logs it", async () => {
    const { reportId, token } = await sentReport();
    expect(await resendReportEmail(reportId)).toEqual({ status: "sent" });

    expect(consoleOutbox).toHaveLength(2);
    expect(consoleOutbox[1]!.subject).toBe(consoleOutbox[0]!.subject);
    expect(consoleOutbox[1]!.text).toContain(`/r/${token}`);
    const { emails } = await getReportHistory(reportId);
    expect(emails.map((email) => [email.kind, email.status])).toEqual([
      ["report", "sent"],
      ["report", "sent"],
    ]);
  });
});

describe("sendReportReminder", () => {
  it("emails a reminder with the same link and counts it", async () => {
    const { reportId, token } = await sentReport();
    expect(await sendReportReminder(reportId)).toEqual({ status: "sent" });

    const reminder = consoleOutbox.at(-1)!;
    expect(reminder.to).toBe("ana@example.com");
    expect(reminder.subject).toBe(
      "Recordatorio: horas pendientes de revisión · Acme Corp · 01/12/2026 – 02/12/2026",
    );
    expect(reminder.text).toContain(`/r/${token}`);
    expect(reminder.text).toContain("12.25 h");
    const report = await getReport(reportId);
    expect(report?.revision).toMatchObject({ remindersSent: 1, lastReminderAt: expect.any(Date) });
  });

  it("doesn't count a reminder that failed", async () => {
    const { reportId } = await sentReport();
    setMailTransport(failingTransport);
    expect(await sendReportReminder(reportId)).toMatchObject({ status: "failed" });
    expect((await getReport(reportId))?.revision).toMatchObject({ remindersSent: 0, lastReminderAt: null });
    const { emails } = await getReportHistory(reportId);
    expect(emails[0]).toMatchObject({ kind: "reminder", status: "failed", error: "connection refused" });
  });
});

describe("cancelReport", () => {
  it("cancels the report and its revision, and frees the entries", async () => {
    const { reportId, ids } = await sentReport();
    await cancelReport(reportId);

    const report = await getReport(reportId);
    expect(report).toMatchObject({ status: "cancelled", entries: [] });
    // The snapshot stays for the history.
    expect(report?.revision).toMatchObject({ status: "cancelled", totalMxn: "10511.42" });
    expect(report?.revision?.items).toHaveLength(2);

    const entries = await db.select().from(timeEntries).where(eq(timeEntries.clientId, acmeId));
    expect(entries.every((entry) => entry.reportId === null)).toBe(true);
    // Unsent again: editable.
    await updateEntry(ids[0]!, {
      clientId: acmeId,
      workDate: "2026-12-01",
      minutes: 60,
      startTime: null,
      endTime: null,
      description: "editada",
    });
  });

  it("only works while pending", async () => {
    const { reportId } = await sentReport();
    await cancelReport(reportId);
    await expectReportError(cancelReport(reportId), "notPending");
    await expectReportError(resendReportEmail(reportId), "notPending");
    await expectReportError(sendReportReminder(reportId), "notPending");

    const [draftEntry] = await db
      .insert(timeEntries)
      .values({ clientId: acmeId, workDate: "2026-12-03", minutes: 15, description: "x" })
      .returning({ id: timeEntries.id });
    const draftId = await createDraft({ clientId: acmeId, entryIds: [draftEntry!.id] });
    await expectReportError(cancelReport(draftId), "notPending");
    await expectReportError(cancelReport("00000000-0000-4000-8000-000000000000"), "notFound");
  });

  it("loses to a decision already recorded", async () => {
    const { reportId } = await sentReport();
    // The reviewer approved first (Phase 9 updates the revision this way).
    await db
      .update(reportRevisions)
      .set({ status: "approved", decidedAt: new Date() })
      .where(eq(reportRevisions.reportId, reportId));
    await expectReportError(cancelReport(reportId), "notPending");
    const [report] = await db.select().from(reports).where(eq(reports.id, reportId));
    expect(report?.status).toBe("sent");
  });
});

describe("actions", () => {
  it("report whether the email went out, and errors", async () => {
    const { reportId } = await sentReport();
    expect(await resendReportEmailAction(reportId)).toEqual({ sent: true });
    setMailTransport(failingTransport);
    expect(await sendReminderAction(reportId)).toEqual({ sent: false });
    expect(await cancelReportAction(reportId)).toEqual({});
    expect(await resendReportEmailAction(reportId)).toEqual({ error: "notPending" });
    expect(await cancelReportAction("x")).toEqual({ error: "notFound" });
  });
});
