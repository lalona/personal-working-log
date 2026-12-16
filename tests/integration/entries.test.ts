import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, reports, timeEntries } from "@/db/schema";
import type { ReportStatus } from "@/domain/entry-status";
import type { EntryInput } from "@/domain/forms";
import { addDays, todayIn } from "@/domain/dates";
import {
  countCopyableEntries,
  createEntry,
  deleteEntry,
  duplicateDay,
  EntryError,
  listEntries,
  recentDescriptions,
  updateEntry,
} from "@/server/entries";
import { getSettings } from "@/server/settings";

// The server actions are called directly, like a hand-crafted request would: the session
// check passes, and refresh() (which needs a Next.js request) does nothing.
vi.mock("@/server/session", () => ({
  requireOwnerSession: vi.fn(async () => ({ userId: "owner", sessionId: "session" })),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const { saveEntryAction, deleteEntryAction, duplicateYesterdayAction } =
  await import("@/app/(app)/horas/actions");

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

function entryInput(overrides: Partial<EntryInput> = {}): EntryInput {
  return {
    clientId: acmeId,
    workDate: "2026-12-16",
    minutes: 60,
    startTime: null,
    endTime: null,
    description: "ACME-1 trabajo",
    ...overrides,
  };
}

/** Puts the entry in a report with the given status. */
async function putInReport(entryId: string, status: ReportStatus, clientId = acmeId) {
  const [report] = await db.insert(reports).values({ clientId, status }).returning({ id: reports.id });
  await db.update(timeEntries).set({ reportId: report!.id }).where(eq(timeEntries.id, entryId));
  return report!.id;
}

async function getEntry(id: string) {
  const [row] = await db.select().from(timeEntries).where(eq(timeEntries.id, id));
  return row;
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

async function expectEntryError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toSatisfy((error) => error instanceof EntryError && error.code === code);
}

beforeEach(async () => {
  acmeId = await insertClient("Acme");
  globexId = await insertClient("Globex");
});

describe("createEntry", () => {
  it("creates an unsent entry", async () => {
    const id = await createEntry(entryInput({ minutes: 75, startTime: "09:00", endTime: "10:08" }));
    expect(await getEntry(id)).toMatchObject({
      minutes: 75,
      startTime: "09:00:00",
      endTime: "10:08:00",
      reportId: null,
    });
  });

  it("refuses archived or unknown clients", async () => {
    const archivedId = await insertClient("Old", true);
    await expectEntryError(createEntry(entryInput({ clientId: archivedId })), "clientNotAvailable");
    await expectEntryError(
      createEntry(entryInput({ clientId: "00000000-0000-0000-0000-000000000000" })),
      "clientNotAvailable",
    );
  });
});

describe("updateEntry and deleteEntry", () => {
  it.each<ReportStatus | null>([null, "draft", "changes_requested"])(
    "allow changes when the report is %s",
    async (status) => {
      const id = await createEntry(entryInput());
      if (status) await putInReport(id, status);
      await updateEntry(id, entryInput({ minutes: 30, description: "Cambiado" }));
      expect(await getEntry(id)).toMatchObject({ minutes: 30, description: "Cambiado" });
      await deleteEntry(id);
      expect(await getEntry(id)).toBeUndefined();
    },
  );

  it.each<ReportStatus>(["sent", "approved"])("refuse changes when the report is %s", async (status) => {
    const id = await createEntry(entryInput());
    await putInReport(id, status);
    await expectEntryError(updateEntry(id, entryInput({ minutes: 30 })), "locked");
    await expectEntryError(deleteEntry(id), "locked");
    expect(await getEntry(id)).toMatchObject({ minutes: 60 });
  });

  it("can move an unsent entry to another active client", async () => {
    const id = await createEntry(entryInput());
    await updateEntry(id, entryInput({ clientId: globexId }));
    expect((await getEntry(id))?.clientId).toBe(globexId);
  });

  it("keeps the client of an entry that is in a report", async () => {
    const id = await createEntry(entryInput());
    await putInReport(id, "draft");
    await expectEntryError(updateEntry(id, entryInput({ clientId: globexId })), "clientLocked");
  });

  it("lets an entry of a client archived later be edited, but not moved to an archived client", async () => {
    const id = await createEntry(entryInput());
    await db.update(clients).set({ archivedAt: new Date() }).where(eq(clients.id, acmeId));
    await updateEntry(id, entryInput({ description: "Sigue editable" }));
    const archivedId = await insertClient("Old", true);
    const other = await createEntry(entryInput({ clientId: globexId }));
    await expectEntryError(updateEntry(other, entryInput({ clientId: archivedId })), "clientNotAvailable");
  });

  it("reports missing entries", async () => {
    const missing = "00000000-0000-0000-0000-000000000000";
    await expectEntryError(updateEntry(missing, entryInput()), "notFound");
    await expectEntryError(deleteEntry(missing), "notFound");
  });
});

describe("server actions, called directly", () => {
  it("cannot edit or delete a locked entry", async () => {
    const id = await createEntry(entryInput());
    await putInReport(id, "sent");

    const saved = await saveEntryAction(
      {},
      form({
        entryId: id,
        clientId: acmeId,
        workDate: "2026-12-16",
        mode: "duration",
        minutes: "15",
        description: "Hackeado",
      }),
    );
    expect(saved).toEqual({ error: "locked" });
    expect(await deleteEntryAction(id)).toEqual({ error: "locked" });
    expect(await getEntry(id)).toMatchObject({ minutes: 60, description: "ACME-1 trabajo" });
  });

  it("creates an entry by start and end time, rounded", async () => {
    const saved = await saveEntryAction(
      {},
      form({
        clientId: acmeId,
        workDate: "2026-12-16",
        mode: "range",
        startTime: "09:00",
        endTime: "10:08",
        description: "ACME-2",
      }),
    );
    expect(saved.savedAt).toBeTypeOf("number");
    const [entry] = await db.select().from(timeEntries);
    expect(entry).toMatchObject({ minutes: 75, startTime: "09:00:00", endTime: "10:08:00" });
  });

  it("returns field errors without touching the database", async () => {
    const saved = await saveEntryAction(
      {},
      form({ clientId: acmeId, workDate: "2026-12-16", mode: "duration", minutes: "10", description: "" }),
    );
    expect(saved).toEqual({ fieldErrors: { minutes: "minutes", description: "required" } });
    expect(await db.select().from(timeEntries)).toHaveLength(0);
  });

  it("rejects a malformed entry id", async () => {
    expect(await deleteEntryAction("../etc")).toEqual({ error: "notFound" });
  });
});

describe("listEntries", () => {
  it("lists entries from a date, newest first, with status and editability", async () => {
    const old = await createEntry(entryInput({ workDate: "2026-11-01" }));
    const pending = await createEntry(entryInput({ workDate: "2026-12-15", description: "pendiente" }));
    await createEntry(
      entryInput({ workDate: "2026-12-16", clientId: globexId, startTime: "09:00", endTime: "10:00" }),
    );
    await putInReport(pending, "sent");

    const list = await listEntries({ from: "2026-12-01", to: "2026-12-31", clientId: null, status: null });
    expect(list.map((entry) => entry.workDate)).toEqual(["2026-12-16", "2026-12-15"]);
    expect(list[0]).toMatchObject({
      clientName: "Globex",
      status: "unsent",
      editable: true,
      inReport: false,
      startTime: "09:00",
      endTime: "10:00",
    });
    expect(list[1]).toMatchObject({
      clientName: "Acme",
      status: "pending",
      editable: false,
      inReport: true,
      jiraBaseUrl: null,
    });
    expect(list.some((entry) => entry.id === old)).toBe(false);
  });

  describe("filters", () => {
    const all = { from: "2026-12-01", to: "2026-12-31", clientId: null, status: null };
    let ids: Record<string, string> = {};

    beforeEach(async () => {
      ids = {
        before: await createEntry(entryInput({ workDate: "2026-11-30", description: "antes" })),
        first: await createEntry(entryInput({ workDate: "2026-12-01", description: "primero" })),
        last: await createEntry(entryInput({ workDate: "2026-12-31", description: "último" })),
        after: await createEntry(entryInput({ workDate: "2027-01-01", description: "después" })),
        globex: await createEntry(
          entryInput({ workDate: "2026-12-10", clientId: globexId, description: "globex" }),
        ),
        draft: await createEntry(entryInput({ workDate: "2026-12-11", description: "borrador" })),
        sent: await createEntry(entryInput({ workDate: "2026-12-12", description: "enviada" })),
        approved: await createEntry(entryInput({ workDate: "2026-12-13", description: "aprobada" })),
        changes: await createEntry(entryInput({ workDate: "2026-12-14", description: "cambios" })),
      };
      await putInReport(ids.draft!, "draft");
      await putInReport(ids.sent!, "sent");
      await putInReport(ids.approved!, "approved");
      await putInReport(ids.changes!, "changes_requested");
    });

    const described = async (filters: Parameters<typeof listEntries>[0]) =>
      (await listEntries(filters)).map((entry) => entry.description).sort();

    it("includes both ends of the date range and nothing outside it", async () => {
      expect(await described(all)).toEqual(
        ["aprobada", "borrador", "cambios", "enviada", "globex", "primero", "último"].sort(),
      );
      expect(await described({ ...all, from: "2026-12-31", to: "2026-12-31" })).toEqual(["último"]);
    });

    it("filters by client", async () => {
      expect(await described({ ...all, clientId: globexId })).toEqual(["globex"]);
    });

    it("filters by status, counting draft reports as unsent", async () => {
      expect(await described({ ...all, status: "unsent" })).toEqual(
        ["borrador", "globex", "primero", "último"].sort(),
      );
      expect(await described({ ...all, status: "pending" })).toEqual(["enviada"]);
      expect(await described({ ...all, status: "approved" })).toEqual(["aprobada"]);
      expect(await described({ ...all, status: "changes_requested" })).toEqual(["cambios"]);
    });

    it("combines client and status", async () => {
      expect(await described({ ...all, clientId: globexId, status: "pending" })).toEqual([]);
      expect(await described({ ...all, clientId: acmeId, status: "pending" })).toEqual(["enviada"]);
    });
  });
});

describe("duplicateDay", () => {
  const all = { from: "2026-12-01", to: "2026-12-31", clientId: null, status: null };

  it("copies a day's entries as new, unsent entries, in the same order", async () => {
    const first = await createEntry(entryInput({ workDate: "2026-12-15", description: "primera ABC-1" }));
    await createEntry(
      entryInput({
        workDate: "2026-12-15",
        clientId: globexId,
        startTime: "09:00",
        endTime: "10:00",
        description: "segunda",
      }),
    );
    await createEntry(entryInput({ workDate: "2026-12-14", description: "otro día" }));
    await putInReport(first, "approved");

    expect(await countCopyableEntries("2026-12-15")).toBe(2);
    expect(await duplicateDay({ from: "2026-12-15", to: "2026-12-16" })).toBe(2);

    const copies = await listEntries({ ...all, from: "2026-12-16", to: "2026-12-16" });
    // Newest first, like the originals.
    expect(copies.map((entry) => entry.description)).toEqual(["segunda", "primera ABC-1"]);
    expect(copies[0]).toMatchObject({
      clientId: globexId,
      minutes: 60,
      startTime: "09:00",
      endTime: "10:00",
    });
    expect(copies.every((entry) => entry.status === "unsent" && !entry.inReport)).toBe(true);
    // The originals are untouched.
    expect(await getEntry(first)).toMatchObject({ workDate: "2026-12-15" });
    expect((await getEntry(first))?.reportId).not.toBeNull();
  });

  it("skips entries of archived clients and copies nothing from an empty day", async () => {
    const archivedId = await insertClient("Archivado", true);
    await db.insert(timeEntries).values({
      clientId: archivedId,
      workDate: "2026-12-15",
      minutes: 30,
      description: "de un cliente archivado",
    });
    expect(await countCopyableEntries("2026-12-15")).toBe(0);
    expect(await duplicateDay({ from: "2026-12-15", to: "2026-12-16" })).toBe(0);
    expect(await duplicateDay({ from: "2026-12-10", to: "2026-12-16" })).toBe(0);
    expect(await listEntries({ ...all, from: "2026-12-16", to: "2026-12-16" })).toEqual([]);
  });

  it("duplicateYesterdayAction copies to today in the owner's time zone", async () => {
    const settings = await getSettings();
    const today = todayIn(settings.timezone, new Date());
    await createEntry(entryInput({ workDate: addDays(today, -1), description: "ayer" }));
    await createEntry(entryInput({ workDate: addDays(today, -2), description: "anteayer" }));

    expect(await duplicateYesterdayAction()).toEqual({ count: 1 });
    const copies = await listEntries({ ...all, from: today, to: today });
    expect(copies.map((entry) => entry.description)).toEqual(["ayer"]);
  });
});

describe("recentDescriptions", () => {
  it("lists distinct descriptions per client since a date, most recently written first", async () => {
    await createEntry(entryInput({ workDate: "2026-11-01", description: "vieja" }));
    await createEntry(entryInput({ workDate: "2026-12-10", description: "repetida" }));
    await createEntry(entryInput({ workDate: "2026-12-11", clientId: globexId, description: "repetida" }));
    await createEntry(entryInput({ workDate: "2026-12-12", description: "reciente" }));
    await createEntry(entryInput({ workDate: "2026-12-13", description: "repetida" }));

    expect(await recentDescriptions("2026-12-01")).toEqual([
      { clientId: acmeId, description: "repetida" },
      { clientId: acmeId, description: "reciente" },
      { clientId: globexId, description: "repetida" },
    ]);
    expect(await recentDescriptions("2026-12-01", 1)).toHaveLength(1);
  });
});
