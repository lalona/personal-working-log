import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, reportRevisions, reports, timeEntries } from "@/db/schema";
import type { ReportStatus } from "@/domain/entry-status";
import { deleteEntry, updateEntry } from "@/server/entries";
import {
  createDraft,
  discardDraft,
  getReport,
  listClientsWithUnsent,
  listReports,
  listUnsentEntries,
  ReportError,
  setDraftEntries,
} from "@/server/reports";

vi.mock("@/server/session", () => ({
  requireOwnerSession: vi.fn(async () => ({ userId: "owner", sessionId: "session" })),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`);
  }),
}));
const { createDraftAction, saveDraftEntriesAction, discardDraftAction } =
  await import("@/app/(app)/reportes/actions");

let acmeId = "";
let globexId = "";

async function insertClient(name: string, archived = false) {
  const [row] = await db
    .insert(clients)
    .values({
      name,
      reviewerName: "Ana",
      reviewerEmail: "ana@example.com",
      rateUsd: "40.00",
      ivaPercent: "16.00",
      archivedAt: archived ? new Date() : null,
    })
    .returning({ id: clients.id });
  return row!.id;
}

async function insertEntry(
  workDate: string,
  minutes = 60,
  clientId = acmeId,
  description = "ACME-1 trabajo",
) {
  const [row] = await db
    .insert(timeEntries)
    .values({ clientId, workDate, minutes, description })
    .returning({ id: timeEntries.id });
  return row!.id;
}

async function reportIdOf(entryId: string) {
  const [row] = await db
    .select({ reportId: timeEntries.reportId })
    .from(timeEntries)
    .where(eq(timeEntries.id, entryId));
  return row?.reportId ?? null;
}

async function expectReportError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toSatisfy((error) => error instanceof ReportError && error.code === code);
}

async function setStatus(reportId: string, status: ReportStatus) {
  await db.update(reports).set({ status }).where(eq(reports.id, reportId));
}

function form(values: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    for (const item of Array.isArray(value) ? value : [value]) data.append(key, item);
  }
  return data;
}

beforeEach(async () => {
  acmeId = await insertClient("Acme");
  globexId = await insertClient("Globex");
});

describe("createDraft", () => {
  it("creates a draft holding the chosen entries", async () => {
    const a = await insertEntry("2026-12-01");
    const b = await insertEntry("2026-12-02");
    const other = await insertEntry("2026-12-03");

    const id = await createDraft({ clientId: acmeId, entryIds: [a, b, a] });

    const [report] = await db.select().from(reports).where(eq(reports.id, id));
    expect(report).toMatchObject({ clientId: acmeId, status: "draft", currentRevision: 0 });
    expect(await reportIdOf(a)).toBe(id);
    expect(await reportIdOf(b)).toBe(id);
    expect(await reportIdOf(other)).toBeNull();
  });

  it("refuses an empty selection", async () => {
    await expectReportError(createDraft({ clientId: acmeId, entryIds: [] }), "noEntries");
  });

  it("refuses archived or unknown clients", async () => {
    const archivedId = await insertClient("Old", true);
    const entry = await insertEntry("2026-12-01", 60, archivedId);
    await expectReportError(createDraft({ clientId: archivedId, entryIds: [entry] }), "clientNotAvailable");
    await expectReportError(
      createDraft({ clientId: "00000000-0000-4000-8000-000000000000", entryIds: [entry] }),
      "clientNotAvailable",
    );
  });

  it("refuses entries of another client, in another report, or deleted", async () => {
    const ok = await insertEntry("2026-12-01");
    const globex = await insertEntry("2026-12-01", 60, globexId);
    await expectReportError(createDraft({ clientId: acmeId, entryIds: [ok, globex] }), "entriesUnavailable");

    const taken = await insertEntry("2026-12-02");
    await createDraft({ clientId: acmeId, entryIds: [taken] });
    await expectReportError(createDraft({ clientId: acmeId, entryIds: [ok, taken] }), "entriesUnavailable");

    await expectReportError(
      createDraft({ clientId: acmeId, entryIds: [ok, "00000000-0000-4000-8000-000000000000"] }),
      "entriesUnavailable",
    );
    // Nothing was linked by the refused attempts.
    expect(await reportIdOf(ok)).toBeNull();
    expect(await db.select().from(reports)).toHaveLength(1);
  });

  it("lets only one of two simultaneous drafts take the same entry", async () => {
    const entry = await insertEntry("2026-12-01");
    const results = await Promise.allSettled([
      createDraft({ clientId: acmeId, entryIds: [entry] }),
      createDraft({ clientId: acmeId, entryIds: [entry] }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.select().from(reports)).toHaveLength(1);
  });
});

describe("setDraftEntries", () => {
  it("adds and removes entries", async () => {
    const a = await insertEntry("2026-12-01");
    const b = await insertEntry("2026-12-02");
    const c = await insertEntry("2026-12-03");
    const id = await createDraft({ clientId: acmeId, entryIds: [a, b] });

    await setDraftEntries(id, [b, c]);

    expect(await reportIdOf(a)).toBeNull();
    expect(await reportIdOf(b)).toBe(id);
    expect(await reportIdOf(c)).toBe(id);
  });

  it("refuses entries of another client or another report", async () => {
    const a = await insertEntry("2026-12-01");
    const id = await createDraft({ clientId: acmeId, entryIds: [a] });
    const globex = await insertEntry("2026-12-01", 60, globexId);
    await expectReportError(setDraftEntries(id, [a, globex]), "entriesUnavailable");

    const b = await insertEntry("2026-12-02");
    await createDraft({ clientId: acmeId, entryIds: [b] });
    await expectReportError(setDraftEntries(id, [a, b]), "entriesUnavailable");
  });

  it("refuses an empty selection and reports that aren't drafts", async () => {
    const a = await insertEntry("2026-12-01");
    const id = await createDraft({ clientId: acmeId, entryIds: [a] });
    await expectReportError(setDraftEntries(id, []), "noEntries");

    await setStatus(id, "sent");
    const b = await insertEntry("2026-12-02");
    await expectReportError(setDraftEntries(id, [a, b]), "notDraft");
    await expectReportError(setDraftEntries("00000000-0000-4000-8000-000000000000", [a]), "notFound");
  });
});

describe("discardDraft", () => {
  it("deletes the draft and frees its entries", async () => {
    const a = await insertEntry("2026-12-01");
    const id = await createDraft({ clientId: acmeId, entryIds: [a] });

    await discardDraft(id);

    expect(await db.select().from(reports)).toHaveLength(0);
    expect(await reportIdOf(a)).toBeNull();
  });

  it("refuses reports that aren't drafts", async () => {
    const a = await insertEntry("2026-12-01");
    const id = await createDraft({ clientId: acmeId, entryIds: [a] });
    await setStatus(id, "sent");
    await expectReportError(discardDraft(id), "notDraft");
    expect(await reportIdOf(a)).toBe(id);
  });
});

describe("entries in a draft", () => {
  it("stay editable and deletable, but keep their client", async () => {
    const a = await insertEntry("2026-12-01");
    const b = await insertEntry("2026-12-02");
    const id = await createDraft({ clientId: acmeId, entryIds: [a, b] });
    const input = {
      clientId: acmeId,
      workDate: "2026-12-01",
      minutes: 90,
      startTime: null,
      endTime: null,
      description: "x",
    };

    await updateEntry(a, input);
    await expect(updateEntry(a, { ...input, clientId: globexId })).rejects.toMatchObject({
      code: "clientLocked",
    });
    await deleteEntry(b);
    expect((await getReport(id))?.entries.map((e) => e.id)).toEqual([a]);
  });
});

describe("listing", () => {
  it("lists active clients with their unsent work", async () => {
    await insertEntry("2026-12-01", 60);
    await insertEntry("2026-12-02", 45);
    const inDraft = await insertEntry("2026-12-03", 30);
    await createDraft({ clientId: acmeId, entryIds: [inDraft] });
    await insertClient("Old", true);

    expect(await listClientsWithUnsent()).toEqual([
      { id: acmeId, name: "Acme", entryCount: 2, minutes: 105 },
      { id: globexId, name: "Globex", entryCount: 0, minutes: 0 },
    ]);
  });

  it("lists a client's unsent entries oldest first", async () => {
    const late = await insertEntry("2026-12-05");
    const early = await insertEntry("2026-12-01");
    const taken = await insertEntry("2026-12-02");
    await createDraft({ clientId: acmeId, entryIds: [taken] });
    await insertEntry("2026-12-01", 60, globexId);

    expect((await listUnsentEntries(acmeId)).map((e) => e.id)).toEqual([early, late]);
  });

  it("shows a draft's period and hours from its entries", async () => {
    const a = await insertEntry("2026-12-03", 60);
    const b = await insertEntry("2026-12-01", 45);
    const id = await createDraft({ clientId: acmeId, entryIds: [a, b] });

    expect(await listReports({ status: null, clientId: null })).toEqual([
      {
        id,
        status: "draft",
        clientId: acmeId,
        clientName: "Acme",
        periodStart: "2026-12-01",
        periodEnd: "2026-12-03",
        totalMinutes: 105,
        totalMxn: null,
        sentAt: null,
        decidedAt: null,
      },
    ]);
  });

  it("shows a sent report's figures from its latest revision, and filters", async () => {
    const a = await insertEntry("2026-12-01", 60);
    const sentId = await createDraft({ clientId: acmeId, entryIds: [a] });
    const sentAt = new Date("2026-12-10T18:00:00Z");
    await db.update(reports).set({ status: "approved", currentRevision: 2 }).where(eq(reports.id, sentId));
    const revision = {
      reportId: sentId,
      clientName: "Acme",
      reviewerName: "Ana",
      reviewerEmail: "ana@example.com",
      emailLanguage: "es" as const,
      rateUsd: "40.00",
      ivaPercent: "16.00",
      fxRate: "18.4930",
      fxDate: "2026-12-09",
      fxSource: "banxico" as const,
      subtotalUsd: "0",
      subtotalMxn: "0",
      ivaMxn: "0",
    };
    await db.insert(reportRevisions).values([
      {
        ...revision,
        revision: 1,
        token: "t1",
        totalMinutes: 30,
        totalMxn: "1.00",
        periodStart: "2026-11-01",
        periodEnd: "2026-11-02",
        status: "changes_requested",
      },
      {
        ...revision,
        revision: 2,
        token: "t2",
        totalMinutes: 735,
        totalMxn: "10511.42",
        periodStart: "2026-12-01",
        periodEnd: "2026-12-05",
        status: "approved",
        sentAt,
        decidedAt: new Date("2026-12-11T15:00:00Z"),
      },
    ]);
    const draftId = await createDraft({
      clientId: globexId,
      entryIds: [await insertEntry("2026-12-02", 60, globexId)],
    });

    const all = await listReports({ status: null, clientId: null });
    // The draft was created after the report was sent, so it comes first.
    expect(all.map((r) => r.id)).toEqual([draftId, sentId]);
    expect(all[1]).toMatchObject({
      status: "approved",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-05",
      totalMinutes: 735,
      totalMxn: "10511.42",
      sentAt,
    });
    expect((await listReports({ status: "approved", clientId: null })).map((r) => r.id)).toEqual([sentId]);
    expect((await listReports({ status: null, clientId: globexId })).map((r) => r.id)).toEqual([draftId]);
  });
});

describe("actions", () => {
  it("createDraftAction creates the draft and opens it", async () => {
    const a = await insertEntry("2026-12-01");
    const b = await insertEntry("2026-12-02");
    await expect(createDraftAction({}, form({ clientId: acmeId, entryId: [a, b] }))).rejects.toThrow(
      /^REDIRECT \/reportes\/[0-9a-f-]{36}$/,
    );
    const [report] = await db.select().from(reports);
    expect(await reportIdOf(a)).toBe(report!.id);
  });

  it("createDraftAction returns errors instead of throwing", async () => {
    const a = await insertEntry("2026-12-01");
    expect(await createDraftAction({}, form({ clientId: acmeId }))).toEqual({ error: "noEntries" });
    expect(await createDraftAction({}, form({ clientId: "x", entryId: a }))).toEqual({
      error: "clientNotAvailable",
    });
    expect(await createDraftAction({}, form({ clientId: acmeId, entryId: "x" }))).toEqual({
      error: "entriesUnavailable",
    });
  });

  it("saveDraftEntriesAction updates the draft", async () => {
    const a = await insertEntry("2026-12-01");
    const b = await insertEntry("2026-12-02");
    const id = await createDraft({ clientId: acmeId, entryIds: [a] });

    const state = await saveDraftEntriesAction({}, form({ reportId: id, entryId: [b] }));
    expect(state.savedAt).toEqual(expect.any(Number));
    expect(await reportIdOf(a)).toBeNull();
    expect(await reportIdOf(b)).toBe(id);

    await setStatus(id, "sent");
    expect(await saveDraftEntriesAction({}, form({ reportId: id, entryId: [a] }))).toEqual({
      error: "notDraft",
    });
  });

  it("discardDraftAction discards and goes back to the list", async () => {
    const a = await insertEntry("2026-12-01");
    const id = await createDraft({ clientId: acmeId, entryIds: [a] });
    await expect(discardDraftAction(id)).rejects.toThrow("REDIRECT /reportes");
    expect(
      await db
        .select()
        .from(reports)
        .where(inArray(reports.id, [id])),
    ).toHaveLength(0);
    expect(await discardDraftAction("x")).toEqual({ error: "notFound" });
  });
});
