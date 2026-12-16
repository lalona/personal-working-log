import { and, asc, count, desc, eq, gte, inArray, isNull, lte, max, or, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, reports, timeEntries } from "@/db/schema";
import type { EntryFilters } from "@/domain/entry-filters";
import {
  entryStatus,
  isEntryEditable,
  reportStatusesFor,
  type EntryStatus,
  type ReportStatus,
} from "@/domain/entry-status";
import type { EntryInput } from "@/domain/forms";

/** Why a change to an entry was refused. The UI shows a Spanish message for each. */
export type EntryErrorCode =
  /** The entry doesn't exist (or was deleted meanwhile). */
  | "notFound"
  /** Its report is pending or approved, so it can't be edited or deleted. */
  | "locked"
  /** The client doesn't exist or is archived. */
  | "clientNotAvailable"
  /** It's in a report, so its client can't change. */
  | "clientLocked";

export class EntryError extends Error {
  constructor(readonly code: EntryErrorCode) {
    super(`Entry change refused: ${code}`);
    this.name = "EntryError";
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function assertActiveClient(tx: Tx, clientId: string): Promise<void> {
  const [client] = await tx
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, clientId), isNull(clients.archivedAt)));
  if (!client) throw new EntryError("clientNotAvailable");
}

/**
 * Locks the entry and its report for the rest of the transaction, and checks the entry
 * can still change. The report is locked first (FOR SHARE), so sending a report, which
 * locks the report before its entries, can't run halfway through an edit.
 */
async function lockEditableEntry(tx: Tx, id: string) {
  const [current] = await tx
    .select({ reportId: timeEntries.reportId })
    .from(timeEntries)
    .where(eq(timeEntries.id, id));
  if (!current) throw new EntryError("notFound");

  let reportStatus: ReportStatus | null = null;
  if (current.reportId) {
    const [report] = await tx
      .select({ status: reports.status })
      .from(reports)
      .where(eq(reports.id, current.reportId))
      .for("share");
    reportStatus = report?.status ?? null;
  }

  const [entry] = await tx.select().from(timeEntries).where(eq(timeEntries.id, id)).for("update");
  if (!entry) throw new EntryError("notFound");
  // Moved to another report between the two reads: start again with the new one.
  if (entry.reportId !== current.reportId) return lockEditableEntry(tx, id);
  if (!isEntryEditable(reportStatus)) throw new EntryError("locked");
  return entry;
}

export async function createEntry(input: EntryInput): Promise<string> {
  return db.transaction(async (tx) => {
    await assertActiveClient(tx, input.clientId);
    const [row] = await tx.insert(timeEntries).values(input).returning({ id: timeEntries.id });
    if (!row) throw new Error("Entry could not be created");
    return row.id;
  });
}

/** Edits an entry unless its report is pending or approved. */
export async function updateEntry(id: string, input: EntryInput): Promise<void> {
  await db.transaction(async (tx) => {
    const entry = await lockEditableEntry(tx, id);
    if (input.clientId !== entry.clientId) {
      // A report holds entries of a single client.
      if (entry.reportId) throw new EntryError("clientLocked");
      await assertActiveClient(tx, input.clientId);
    }
    await tx.update(timeEntries).set(input).where(eq(timeEntries.id, id));
  });
}

/** Deletes an entry unless its report is pending or approved. */
export async function deleteEntry(id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockEditableEntry(tx, id);
    await tx.delete(timeEntries).where(eq(timeEntries.id, id));
  });
}

/** Entries on `date` whose client is still active: the ones duplicateDay() can copy. */
function copyableOn(date: string) {
  return and(eq(timeEntries.workDate, date), isNull(clients.archivedAt));
}

/** How many entries duplicateDay() would copy from `date`. */
export async function countCopyableEntries(date: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(timeEntries)
    .innerJoin(clients, eq(clients.id, timeEntries.clientId))
    .where(copyableOn(date));
  return row?.total ?? 0;
}

/**
 * Copies the entries of `from` to `to` as new, unsent entries (same client, duration,
 * times and description). Entries of archived clients are skipped, since archived
 * clients get no new entries. Returns how many were copied.
 */
export async function duplicateDay({ from, to }: { from: string; to: string }): Promise<number> {
  return db.transaction(async (tx) => {
    const source = await tx
      .select({
        clientId: timeEntries.clientId,
        minutes: timeEntries.minutes,
        startTime: timeEntries.startTime,
        endTime: timeEntries.endTime,
        description: timeEntries.description,
      })
      .from(timeEntries)
      .innerJoin(clients, eq(clients.id, timeEntries.clientId))
      .where(copyableOn(from))
      // Lock the clients so none is archived halfway through.
      .for("share", { of: clients })
      .orderBy(asc(timeEntries.createdAt), asc(timeEntries.id));
    if (source.length === 0) return 0;
    // One millisecond apart, so the copies list in the same order as the originals.
    const base = Date.now();
    await tx
      .insert(timeEntries)
      .values(source.map((entry, index) => ({ ...entry, workDate: to, createdAt: new Date(base + index) })));
    return source.length;
  });
}

/** A description used recently, for suggestions while typing. */
export type DescriptionSuggestion = { clientId: string; description: string };

/**
 * Distinct descriptions of entries dated `since` or later, per client, most recently
 * written first. Capped, since only the best few matches are ever shown.
 */
export async function recentDescriptions(since: string, limit = 300): Promise<DescriptionSuggestion[]> {
  const lastUsed = max(timeEntries.createdAt);
  return db
    .select({ clientId: timeEntries.clientId, description: timeEntries.description })
    .from(timeEntries)
    .where(gte(timeEntries.workDate, since))
    .groupBy(timeEntries.clientId, timeEntries.description)
    .orderBy(desc(lastUsed))
    .limit(limit);
}

export type EntryListItem = {
  id: string;
  clientId: string;
  clientName: string;
  jiraBaseUrl: string | null;
  workDate: string;
  minutes: number;
  startTime: string | null;
  endTime: string | null;
  description: string;
  status: EntryStatus;
  editable: boolean;
  /** In a report of any status: its client can no longer change. */
  inReport: boolean;
};

/** SQL condition for entries with `status`, which comes from their report (if any). */
function statusCondition(status: EntryStatus): SQL | undefined {
  const { reportStatuses, includesNoReport } = reportStatusesFor(status);
  const inStatuses = inArray(reports.status, reportStatuses);
  return includesNoReport ? or(isNull(timeEntries.reportId), inStatuses) : inStatuses;
}

/**
 * Entries between `from` and `to` (both included), optionally for one client and one
 * status. Newest day first, then newest entry first.
 */
export async function listEntries({ from, to, clientId, status }: EntryFilters): Promise<EntryListItem[]> {
  const rows = await db
    .select({
      id: timeEntries.id,
      clientId: timeEntries.clientId,
      clientName: clients.name,
      jiraBaseUrl: clients.jiraBaseUrl,
      workDate: timeEntries.workDate,
      minutes: timeEntries.minutes,
      startTime: timeEntries.startTime,
      endTime: timeEntries.endTime,
      description: timeEntries.description,
      reportId: timeEntries.reportId,
      reportStatus: reports.status,
    })
    .from(timeEntries)
    .innerJoin(clients, eq(clients.id, timeEntries.clientId))
    .leftJoin(reports, eq(reports.id, timeEntries.reportId))
    .where(
      and(
        gte(timeEntries.workDate, from),
        lte(timeEntries.workDate, to),
        clientId ? eq(timeEntries.clientId, clientId) : undefined,
        status ? statusCondition(status) : undefined,
      ),
    )
    .orderBy(desc(timeEntries.workDate), desc(timeEntries.createdAt));

  return rows.map(({ reportId, reportStatus, startTime, endTime, ...row }) => ({
    ...row,
    // Postgres returns "09:00:00"; the form works with "09:00".
    startTime: startTime?.slice(0, 5) ?? null,
    endTime: endTime?.slice(0, 5) ?? null,
    status: entryStatus(reportStatus),
    editable: isEntryEditable(reportStatus),
    inReport: reportId !== null,
  }));
}
