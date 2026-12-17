import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, reportRevisions, timeEntries } from "@/db/schema";
import { consoleOutbox } from "@/lib/mailer";
import { updateEntry } from "@/server/entries";
import { getSendPreview, sendReport, type SendFx } from "@/server/report-send";
import {
  createDraft,
  discardDraft,
  getReport,
  getRevision,
  ReportError,
  setDraftEntries,
} from "@/server/reports";
import { decideReview, getReviewState } from "@/server/review";

const FX1: SendFx = { rate: "18.4930", date: "2026-12-11", source: "banxico" };
const FX2: SendFx = { rate: "18.6000", date: "2026-12-14", source: "banxico" };
let acmeId = "";

async function insertEntry(workDate: string, minutes: number, description: string) {
  const [row] = await db
    .insert(timeEntries)
    .values({ clientId: acmeId, workDate, minutes, description })
    .returning({ id: timeEntries.id });
  return row!.id;
}

async function send(reportId: string, fx: SendFx) {
  const { fingerprint } = await getSendPreview(reportId, fx);
  return sendReport({ reportId, fingerprint, fx });
}

beforeEach(async () => {
  consoleOutbox.length = 0;
  const [row] = await db
    .insert(clients)
    .values({
      name: "Acme Corp",
      reviewerName: "Ana",
      reviewerEmail: "ana@example.com",
      rateUsd: "40.00",
      ivaPercent: "16.00",
    })
    .returning({ id: clients.id });
  acmeId = row!.id;
});

describe("changes requested, then resend", () => {
  it("edits, resends as revision 2 with a new token and rate, and keeps revision 1 intact", async () => {
    const a = await insertEntry("2026-12-01", 120, "ACME-1 trabajo");
    const b = await insertEntry("2026-12-02", 615, "ACME-2 trabajo");
    const later = await insertEntry("2026-12-03", 60, "ACME-3 extra");
    const reportId = await createDraft({ clientId: acmeId, entryIds: [a, b] });
    const { revisionId: firstId } = await send(reportId, FX1);
    const first = (await getReport(reportId))!.revision!;
    await decideReview({
      token: first.token,
      input: { decision: "changes_requested", name: "Ana López", comment: "Quita ACME-1 y agrega ACME-3" },
      ip: null,
      userAgent: null,
    });

    // Edit: an entry's duration, then swap entries.
    await updateEntry(b, {
      clientId: acmeId,
      workDate: "2026-12-02",
      minutes: 600,
      startTime: null,
      endTime: null,
      description: "ACME-2 trabajo corregido",
    });
    await setDraftEntries(reportId, [b, later]);
    expect((await getReport(reportId))?.status).toBe("changes_requested");
    // A report the reviewer has seen can't be discarded.
    await expect(discardDraft(reportId)).rejects.toSatisfy(
      (e) => e instanceof ReportError && e.code === "notDraft",
    );

    consoleOutbox.length = 0;
    const { revisionId: secondId } = await send(reportId, FX2);
    const report = await getReport(reportId);
    expect(report).toMatchObject({ status: "sent", currentRevision: 2 });
    const second = report!.revision!;
    expect(second).toMatchObject({
      id: secondId,
      revision: 2,
      status: "sent",
      fxRate: "18.6000",
      fxDate: "2026-12-14",
      totalMinutes: 660,
      totalMxn: "9493.44",
    });
    expect(second.token).not.toBe(first.token);
    expect(second.items.map((item) => [item.minutes, item.description])).toEqual([
      [600, "ACME-2 trabajo corregido"],
      [60, "ACME-3 extra"],
    ]);
    expect(consoleOutbox).toHaveLength(1);
    expect(consoleOutbox[0]!.text).toContain(`/r/${second.token}`);

    // Revision 1 keeps its entries, amounts and decision.
    const old = await getRevision(reportId, 1);
    expect(old).toMatchObject({
      id: firstId,
      status: "changes_requested",
      fxRate: "18.4930",
      totalMinutes: 735,
      totalMxn: "10511.42",
      decisionComment: "Quita ACME-1 y agrega ACME-3",
    });
    expect(old!.items.map((item) => [item.minutes, item.description])).toEqual([
      [120, "ACME-1 trabajo"],
      [615, "ACME-2 trabajo"],
    ]);

    // The old link says "updated"; the new one is pending, and approving it approves the report.
    expect(await getReviewState(first.token)).toEqual({ kind: "updated", language: "es" });
    expect((await getReviewState(second.token)).kind).toBe("pending");
    await decideReview({
      token: second.token,
      input: { decision: "approved", name: "Ana López", comment: null },
      ip: null,
      userAgent: null,
    });
    expect((await getReport(reportId))?.status).toBe("approved");

    // The removed entry is unsent again; the sent ones are locked.
    const [removed] = await db.select().from(timeEntries).where(eq(timeEntries.id, a));
    expect(removed?.reportId).toBeNull();
    await expect(
      updateEntry(later, {
        clientId: acmeId,
        workDate: "2026-12-03",
        minutes: 15,
        startTime: null,
        endTime: null,
        description: "x",
      }),
    ).rejects.toMatchObject({ code: "locked" });
    expect(
      await db.select().from(reportRevisions).where(eq(reportRevisions.reportId, reportId)),
    ).toHaveLength(2);
  });

  it("refuses to resend while the report is still pending or approved", async () => {
    const a = await insertEntry("2026-12-01", 60, "x");
    const reportId = await createDraft({ clientId: acmeId, entryIds: [a] });
    await send(reportId, FX1);
    await expect(getSendPreview(reportId, FX1)).rejects.toMatchObject({ code: "notDraft" });
    await expect(setDraftEntries(reportId, [a])).rejects.toMatchObject({ code: "notDraft" });
  });
});
