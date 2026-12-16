import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, emailLog, reportRevisionItems, reportRevisions, reports, timeEntries } from "@/db/schema";
import { setFxProvider } from "@/lib/fx";
import { FxUnavailableError } from "@/lib/fx/types";
import { consoleOutbox, setMailTransport } from "@/lib/mailer";
import { deleteEntry, updateEntry } from "@/server/entries";
import { getSendPreview, retryReportEmail, sendReport, type SendFx } from "@/server/report-send";
import { createDraft, getReport, ReportError } from "@/server/reports";

vi.mock("@/server/session", () => ({
  requireOwnerSession: vi.fn(async () => ({ userId: "owner", sessionId: "session" })),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`);
  }),
}));
const { sendReportAction } = await import("@/app/(app)/reportes/actions");

const FX: SendFx = { rate: "18.4930", date: "2026-12-11", source: "banxico" };

let acmeId = "";

async function insertClient(name: string) {
  const [row] = await db
    .insert(clients)
    .values({
      name,
      reviewerName: "Ana Revisora",
      reviewerEmail: "ana@example.com",
      rateUsd: "40.00",
      ivaPercent: "16.00",
      jiraBaseUrl: "https://acme.atlassian.net",
    })
    .returning({ id: clients.id });
  return row!.id;
}

async function insertEntry(workDate: string, minutes: number, description: string) {
  const [row] = await db
    .insert(timeEntries)
    .values({ clientId: acmeId, workDate, minutes, description })
    .returning({ id: timeEntries.id });
  return row!.id;
}

/** A draft with the §4.5 example's 12.25 h (735 minutes) over four entries. */
async function exampleDraft() {
  const ids = [
    await insertEntry("2026-12-01", 120, "ACME-142, ACME-143: migración de datos"),
    await insertEntry("2026-12-02", 15, "Daily y planeación"),
    await insertEntry("2026-12-03", 255, "ACME-150 revisión del flujo de pagos"),
    await insertEntry("2026-12-09", 345, "ACME-142 cierre de la migración"),
  ];
  const reportId = await createDraft({ clientId: acmeId, entryIds: ids });
  return { reportId, ids };
}

async function send(reportId: string, fx: SendFx = FX) {
  const { fingerprint } = await getSendPreview(reportId, fx);
  return sendReport({ reportId, fingerprint, fx });
}

async function expectReportError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toSatisfy((error) => error instanceof ReportError && error.code === code);
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const failingTransport = {
  name: "smtp" as const,
  async send() {
    throw new Error("connection refused");
  },
};

beforeEach(async () => {
  consoleOutbox.length = 0;
  acmeId = await insertClient("Acme Corp");
});

afterEach(() => {
  setMailTransport(null);
  setFxProvider(null);
});

describe("getSendPreview", () => {
  it("shows the totals and the real email without saving anything", async () => {
    const { reportId } = await exampleDraft();
    const preview = await getSendPreview(reportId, FX);

    expect(preview.totals).toEqual({
      hours: "12.25",
      subtotalUsd: "490.00",
      subtotalMxn: "9061.57",
      ivaMxn: "1449.85",
      totalMxn: "10511.42",
    });
    expect(preview.period).toEqual({ from: "2026-12-01", to: "2026-12-09" });
    expect(preview.email?.subject).toContain("Acme Corp");
    expect(preview.email?.text).toContain("$10,511.42 MXN");
    expect(await db.select().from(reportRevisions)).toHaveLength(0);
    expect(consoleOutbox).toHaveLength(0);
  });

  it("has no amounts while there's no exchange rate", async () => {
    const { reportId } = await exampleDraft();
    const preview = await getSendPreview(reportId, null);
    expect(preview).toMatchObject({ fx: null, totals: null, email: null, entryCount: 4 });
  });
});

describe("sendReport", () => {
  it("saves revision 1 with the §4.5 totals, the snapshot and the entries", async () => {
    const { reportId, ids } = await exampleDraft();
    const { revisionId, email } = await send(reportId);
    expect(email).toEqual({ status: "sent" });

    const [revision] = await db.select().from(reportRevisions).where(eq(reportRevisions.id, revisionId));
    expect(revision).toMatchObject({
      reportId,
      revision: 1,
      clientName: "Acme Corp",
      reviewerName: "Ana Revisora",
      reviewerEmail: "ana@example.com",
      emailLanguage: "es",
      jiraBaseUrl: "https://acme.atlassian.net",
      rateUsd: "40.00",
      ivaPercent: "16.00",
      fxRate: "18.4930",
      fxDate: "2026-12-11",
      fxSource: "banxico",
      totalMinutes: 735,
      subtotalUsd: "490.00",
      subtotalMxn: "9061.57",
      ivaMxn: "1449.85",
      totalMxn: "10511.42",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-09",
      status: "sent",
      emailSentOk: true,
    });
    expect(revision!.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const items = await db
      .select()
      .from(reportRevisionItems)
      .where(eq(reportRevisionItems.revisionId, revisionId))
      .orderBy(reportRevisionItems.position);
    expect(items.map((item) => [item.timeEntryId, item.minutes, item.position])).toEqual([
      [ids[0], 120, 0],
      [ids[1], 15, 1],
      [ids[2], 255, 2],
      [ids[3], 345, 3],
    ]);

    const [report] = await db.select().from(reports).where(eq(reports.id, reportId));
    expect(report).toMatchObject({ status: "sent", currentRevision: 1 });
  });

  it("emails the reviewer the breakdown, hours per ticket and the link, and logs it", async () => {
    const { reportId } = await exampleDraft();
    const { revisionId } = await send(reportId);
    const [revision] = await db.select().from(reportRevisions).where(eq(reportRevisions.id, revisionId));

    expect(consoleOutbox).toHaveLength(1);
    const mail = consoleOutbox[0]!;
    expect(mail.to).toBe("ana@example.com");
    expect(mail.subject).toBe("Horas para revisión: Acme Corp · 01/12/2026 – 09/12/2026 · 12.25 h");
    expect(mail.text).toContain(`http://localhost:3000/r/${revision!.token}`);
    expect(mail.text).toContain("Tipo de cambio FIX del 11/12/2026");
    expect(mail.text).toContain("$1,449.85 MXN");
    expect(mail.text).toContain("ACME-142");
    expect(mail.html).toContain("https://acme.atlassian.net/browse/ACME-150");

    const logs = await db.select().from(emailLog);
    expect(logs).toEqual([expect.objectContaining({ kind: "report", revisionId, status: "sent" })]);
  });

  it("records a typed rate as manual, and the email says so", async () => {
    const { reportId } = await exampleDraft();
    const { revisionId } = await send(reportId, { rate: "18.5000", date: "2026-12-13", source: "manual" });
    const [revision] = await db.select().from(reportRevisions).where(eq(reportRevisions.id, revisionId));
    expect(revision).toMatchObject({ fxSource: "manual", fxRate: "18.5000", fxDate: "2026-12-13" });
    expect(consoleOutbox[0]!.text).toContain("capturado a mano");
  });

  it("keeps the report unchanged when the client's rate changes afterwards", async () => {
    const { reportId } = await exampleDraft();
    await send(reportId);
    await db
      .update(clients)
      .set({ rateUsd: "55.00", ivaPercent: "8.00", name: "Acme Renamed" })
      .where(eq(clients.id, acmeId));

    const report = await getReport(reportId);
    expect(report?.revision).toMatchObject({
      clientName: "Acme Corp",
      rateUsd: "40.00",
      ivaPercent: "16.00",
      totalMxn: "10511.42",
    });
  });

  it("locks the entries of a sent report", async () => {
    const { reportId, ids } = await exampleDraft();
    await send(reportId);
    const input = {
      clientId: acmeId,
      workDate: "2026-12-01",
      minutes: 60,
      startTime: null,
      endTime: null,
      description: "x",
    };
    await expect(updateEntry(ids[0]!, input)).rejects.toMatchObject({ code: "locked" });
    await expect(deleteEntry(ids[1]!)).rejects.toMatchObject({ code: "locked" });
  });

  it("keeps the sent snapshot when the live entries change", async () => {
    const { reportId } = await exampleDraft();
    await send(reportId);
    // Not possible through the app (the entries are locked), but the snapshot must not depend on them.
    await db.update(timeEntries).set({ description: "cambiado" });
    const report = await getReport(reportId);
    expect(report?.revision?.items[0]?.description).toBe("ACME-142, ACME-143: migración de datos");
  });

  it("refuses when an entry or the client changed since the preview", async () => {
    const { reportId, ids } = await exampleDraft();
    const { fingerprint } = await getSendPreview(reportId, FX);
    await db.update(timeEntries).set({ minutes: 60 }).where(eq(timeEntries.id, ids[0]!));
    await expectReportError(sendReport({ reportId, fingerprint, fx: FX }), "changedSincePreview");

    const fresh = (await getSendPreview(reportId, FX)).fingerprint;
    await db.update(clients).set({ rateUsd: "45.00" }).where(eq(clients.id, acmeId));
    await expectReportError(sendReport({ reportId, fingerprint: fresh, fx: FX }), "changedSincePreview");

    expect(await db.select().from(reportRevisions)).toHaveLength(0);
    expect(consoleOutbox).toHaveLength(0);
  });

  it("refuses reports that aren't drafts, and archived clients", async () => {
    const { reportId } = await exampleDraft();
    const { fingerprint } = await getSendPreview(reportId, FX);
    await db.update(clients).set({ archivedAt: new Date() }).where(eq(clients.id, acmeId));
    await expectReportError(sendReport({ reportId, fingerprint, fx: FX }), "clientNotAvailable");

    await db.update(clients).set({ archivedAt: null }).where(eq(clients.id, acmeId));
    await sendReport({ reportId, fingerprint, fx: FX });
    await expectReportError(sendReport({ reportId, fingerprint, fx: FX }), "notDraft");
  });

  it("sends only once when sent twice at the same time", async () => {
    const { reportId } = await exampleDraft();
    const { fingerprint } = await getSendPreview(reportId, FX);
    const results = await Promise.allSettled([
      sendReport({ reportId, fingerprint, fx: FX }),
      sendReport({ reportId, fingerprint, fx: FX }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.select().from(reportRevisions)).toHaveLength(1);
    expect(consoleOutbox).toHaveLength(1);
  });
});

describe("a failed email", () => {
  it("leaves the report sent, and Reintentar envío sends it with the same link", async () => {
    const { reportId } = await exampleDraft();
    setMailTransport(failingTransport);
    const { revisionId, email } = await send(reportId);
    expect(email).toMatchObject({ status: "failed" });

    let report = await getReport(reportId);
    expect(report).toMatchObject({ status: "sent", revision: { emailSentOk: false } });

    setMailTransport(null);
    expect(await retryReportEmail(reportId)).toEqual({ status: "sent" });
    report = await getReport(reportId);
    expect(report?.revision?.emailSentOk).toBe(true);
    expect(consoleOutbox[0]!.text).toContain(`/r/${report!.revision!.token}`);

    // Already delivered: a second retry sends nothing.
    expect(await retryReportEmail(reportId)).toEqual({ status: "sent" });
    expect(consoleOutbox).toHaveLength(1);
    const logs = await db.select().from(emailLog).where(eq(emailLog.revisionId, revisionId));
    expect(logs.map((log) => log.status).sort()).toEqual(["failed", "sent"]);
  });

  it("can't be retried for a draft", async () => {
    const { reportId } = await exampleDraft();
    await expectReportError(retryReportEmail(reportId), "notPending");
  });
});

describe("sendReportAction", () => {
  async function fields(reportId: string, fx: Record<string, string>) {
    const { fingerprint } = await getSendPreview(reportId, FX);
    return form({ reportId, fingerprint, ...fx });
  }

  it("sends with Banxico's rate when it matches the preview", async () => {
    const { reportId } = await exampleDraft();
    setFxProvider({
      name: "banxico",
      getLatestUsdMxn: async () => ({ rate: "18.4930", date: "2026-12-11" }),
    });
    const data = await fields(reportId, { fxSource: "banxico", fxRate: "18.4930", fxDate: "2026-12-11" });
    await expect(sendReportAction({}, data)).rejects.toThrow(`REDIRECT /reportes/${reportId}`);
    expect((await getReport(reportId))?.status).toBe("sent");
  });

  it("refuses when Banxico's rate changed since the preview, or Banxico is down", async () => {
    const { reportId } = await exampleDraft();
    setFxProvider({
      name: "banxico",
      getLatestUsdMxn: async () => ({ rate: "18.6000", date: "2026-12-14" }),
    });
    const data = await fields(reportId, { fxSource: "banxico", fxRate: "18.4930", fxDate: "2026-12-11" });
    expect(await sendReportAction({}, data)).toEqual({ error: "fxChanged" });

    setFxProvider({
      name: "banxico",
      getLatestUsdMxn: async () => {
        throw new FxUnavailableError("timeout", "slow");
      },
    });
    expect(await sendReportAction({}, data)).toEqual({ error: "fxUnavailable" });
    expect((await getReport(reportId))?.status).toBe("draft");
  });

  it("sends with a typed rate, dated today, and refuses an invalid one", async () => {
    const { reportId } = await exampleDraft();
    expect(await sendReportAction({}, await fields(reportId, { fxSource: "manual", fxRate: "abc" }))).toEqual(
      {
        error: "invalidFx",
      },
    );
    await expect(
      sendReportAction({}, await fields(reportId, { fxSource: "manual", fxRate: "18,5" })),
    ).rejects.toThrow("REDIRECT");
    const report = await getReport(reportId);
    expect(report?.revision).toMatchObject({ fxSource: "manual", fxRate: "18.5000", totalMxn: "10515.40" });
  });
});
