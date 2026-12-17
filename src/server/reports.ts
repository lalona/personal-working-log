import { and, asc, count, desc, eq, inArray, isNull, max, min, notInArray, or, sql, sum } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, reportRevisionItems, reportRevisions, reports, timeEntries } from "@/db/schema";
import { isReportEditable, type ReportStatus } from "@/domain/entry-status";
import type { ReportFilters } from "@/domain/reports";

/** Why a change to a report was refused. The UI shows a Spanish message for each. */
export type ReportErrorCode =
  /** The report doesn't exist (or was discarded meanwhile). */
  | "notFound"
  /** Only drafts (and reports with changes requested) can change their entries or be sent. */
  | "notDraft"
  /** The client doesn't exist or is archived. */
  | "clientNotAvailable"
  /** No entries were chosen. */
  | "noEntries"
  /** Some entry no longer exists, belongs to another client, or is in another report. */
  | "entriesUnavailable"
  /** The entries or the client changed after the preview was shown: preview again. */
  | "changedSincePreview"
  /** The report isn't pending (sent and waiting for the reviewer). */
  | "notPending";

export class ReportError extends Error {
  constructor(readonly code: ReportErrorCode) {
    super(`Report change refused: ${code}`);
    this.name = "ReportError";
  }
}

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** An entry as the report pages show it. */
export type ReportEntry = {
  id: string;
  workDate: string;
  minutes: number;
  startTime: string | null;
  endTime: string | null;
  description: string;
};

export const entryColumns = {
  id: timeEntries.id,
  workDate: timeEntries.workDate,
  minutes: timeEntries.minutes,
  startTime: timeEntries.startTime,
  endTime: timeEntries.endTime,
  description: timeEntries.description,
};

export function toReportEntry(row: ReportEntry): ReportEntry {
  // Postgres returns "09:00:00"; the pages show "09:00".
  return { ...row, startTime: row.startTime?.slice(0, 5) ?? null, endTime: row.endTime?.slice(0, 5) ?? null };
}

/** Oldest first, as the report and its email list them. */
export const chronological = [asc(timeEntries.workDate), asc(timeEntries.createdAt), asc(timeEntries.id)];

function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/**
 * Locks the report for the rest of the transaction and checks its entries can still be
 * chosen: a draft, or `changes_requested` with `allowChangesRequested` (to edit and resend).
 * Reports are locked before their entries, in the same order as entry edits use.
 */
export async function lockEditable(
  tx: Tx,
  id: string,
  { allowChangesRequested }: { allowChangesRequested: boolean },
) {
  const [report] = await tx.select().from(reports).where(eq(reports.id, id)).for("update");
  if (!report) throw new ReportError("notFound");
  const editable = allowChangesRequested ? isReportEditable(report.status) : report.status === "draft";
  if (!editable) throw new ReportError("notDraft");
  return report;
}

/**
 * Creates a draft for `clientId` holding `entryIds`. Each entry must belong to that
 * client and be in no report. Returns the new report's id.
 */
export async function createDraft({
  clientId,
  entryIds,
}: {
  clientId: string;
  entryIds: readonly string[];
}): Promise<string> {
  const ids = unique(entryIds);
  if (ids.length === 0) throw new ReportError("noEntries");

  return db.transaction(async (tx) => {
    const [client] = await tx
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, clientId), isNull(clients.archivedAt)))
      .for("share");
    if (!client) throw new ReportError("clientNotAvailable");

    const entries = await tx
      .select({ id: timeEntries.id, clientId: timeEntries.clientId, reportId: timeEntries.reportId })
      .from(timeEntries)
      .where(inArray(timeEntries.id, ids))
      .orderBy(asc(timeEntries.id))
      .for("update");
    if (
      entries.length !== ids.length ||
      entries.some((e) => e.clientId !== clientId || e.reportId !== null)
    ) {
      throw new ReportError("entriesUnavailable");
    }

    const [report] = await tx.insert(reports).values({ clientId }).returning({ id: reports.id });
    if (!report) throw new Error("Report could not be created");
    await tx.update(timeEntries).set({ reportId: report.id }).where(inArray(timeEntries.id, ids));
    return report.id;
  });
}

/**
 * Makes `entryIds` the draft's (or a changes-requested report's) entries: new ones are added (they must belong to the
 * report's client and be in no report), missing ones go back to unsent.
 */
export async function setDraftEntries(reportId: string, entryIds: readonly string[]): Promise<void> {
  const ids = unique(entryIds);
  if (ids.length === 0) throw new ReportError("noEntries");

  await db.transaction(async (tx) => {
    const report = await lockEditable(tx, reportId, { allowChangesRequested: true });
    const entries = await tx
      .select({ id: timeEntries.id, clientId: timeEntries.clientId, reportId: timeEntries.reportId })
      .from(timeEntries)
      .where(or(inArray(timeEntries.id, ids), eq(timeEntries.reportId, reportId)))
      .orderBy(asc(timeEntries.id))
      .for("update");

    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    const usable = ids.every((id) => {
      const entry = byId.get(id);
      return entry?.clientId === report.clientId && (entry.reportId === null || entry.reportId === reportId);
    });
    if (!usable) throw new ReportError("entriesUnavailable");

    await tx
      .update(timeEntries)
      .set({ reportId: null })
      .where(and(eq(timeEntries.reportId, reportId), notInArray(timeEntries.id, ids)));
    await tx.update(timeEntries).set({ reportId }).where(inArray(timeEntries.id, ids));
    await tx.update(reports).set({ updatedAt: new Date() }).where(eq(reports.id, reportId));
  });
}

/** Deletes a draft. Its entries go back to unsent. */
export async function discardDraft(reportId: string): Promise<void> {
  await db.transaction(async (tx) => {
    // Only drafts: a report the reviewer has seen keeps its history.
    await lockEditable(tx, reportId, { allowChangesRequested: false });
    await tx.update(timeEntries).set({ reportId: null }).where(eq(timeEntries.reportId, reportId));
    await tx.delete(reports).where(eq(reports.id, reportId));
  });
}

/** An active client and how much unsent work it has. */
export type ClientUnsentSummary = { id: string; name: string; entryCount: number; minutes: number };

/** Active clients, by name, with their unsent entries counted. */
export async function listClientsWithUnsent(): Promise<ClientUnsentSummary[]> {
  const rows = await db
    .select({
      id: clients.id,
      name: clients.name,
      entryCount: count(timeEntries.id),
      minutes: sum(timeEntries.minutes).mapWith(Number),
    })
    .from(clients)
    .leftJoin(timeEntries, and(eq(timeEntries.clientId, clients.id), isNull(timeEntries.reportId)))
    .where(isNull(clients.archivedAt))
    .groupBy(clients.id)
    .orderBy(asc(clients.name));
  return rows.map((row) => ({ ...row, minutes: row.minutes || 0 }));
}

/** The client's entries that are in no report, oldest first. */
export async function listUnsentEntries(clientId: string): Promise<ReportEntry[]> {
  const rows = await db
    .select(entryColumns)
    .from(timeEntries)
    .where(and(eq(timeEntries.clientId, clientId), isNull(timeEntries.reportId)))
    .orderBy(...chronological);
  return rows.map(toReportEntry);
}

export type ReportDetail = {
  id: string;
  status: ReportStatus;
  currentRevision: number;
  createdAt: Date;
  /** Last change; for a cancelled report, when it was cancelled (nothing changes after). */
  updatedAt: Date;
  client: { id: string; name: string; jiraBaseUrl: string | null; archived: boolean };
  /** The entries linked to the report now, oldest first. */
  entries: ReportEntry[];
  /** The latest send, with its snapshot. null for a draft. */
  revision: RevisionDetail | null;
};

/** An entry as it was sent: a snapshot that never changes. */
export type RevisionItem = { workDate: string; minutes: number; description: string };

export type RevisionDetail = typeof reportRevisions.$inferSelect & {
  /** In the order they were sent (oldest first). */
  items: RevisionItem[];
};

/** One send of a report, with its entries as they were sent. */
export async function getRevision(reportId: string, revision: number): Promise<RevisionDetail | null> {
  const [row] = await db
    .select()
    .from(reportRevisions)
    .where(and(eq(reportRevisions.reportId, reportId), eq(reportRevisions.revision, revision)));
  if (!row) return null;
  const items = await db
    .select({
      workDate: reportRevisionItems.workDate,
      minutes: reportRevisionItems.minutes,
      description: reportRevisionItems.description,
    })
    .from(reportRevisionItems)
    .where(eq(reportRevisionItems.revisionId, row.id))
    .orderBy(asc(reportRevisionItems.position));
  return { ...row, items };
}

export async function getReport(id: string): Promise<ReportDetail | null> {
  const [row] = await db
    .select({
      id: reports.id,
      status: reports.status,
      currentRevision: reports.currentRevision,
      createdAt: reports.createdAt,
      updatedAt: reports.updatedAt,
      clientId: clients.id,
      clientName: clients.name,
      jiraBaseUrl: clients.jiraBaseUrl,
      archivedAt: clients.archivedAt,
    })
    .from(reports)
    .innerJoin(clients, eq(clients.id, reports.clientId))
    .where(eq(reports.id, id));
  if (!row) return null;

  const entries = await db
    .select(entryColumns)
    .from(timeEntries)
    .where(eq(timeEntries.reportId, id))
    .orderBy(...chronological);

  return {
    id: row.id,
    status: row.status,
    currentRevision: row.currentRevision,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    client: {
      id: row.clientId,
      name: row.clientName,
      jiraBaseUrl: row.jiraBaseUrl,
      archived: row.archivedAt !== null,
    },
    entries: entries.map(toReportEntry),
    revision: row.currentRevision > 0 ? await getRevision(row.id, row.currentRevision) : null,
  };
}

export type ReportListItem = {
  id: string;
  status: ReportStatus;
  clientId: string;
  clientName: string;
  /** null for a draft with no entries. */
  periodStart: string | null;
  periodEnd: string | null;
  totalMinutes: number;
  /** Known once sent; a draft has no exchange rate yet. */
  totalMxn: string | null;
  sentAt: Date | null;
  decidedAt: Date | null;
};

/**
 * Reports, newest first (by send date, or creation for drafts). A sent report shows
 * what its latest revision recorded; a draft shows its entries as they are now.
 */
export async function listReports({ status, clientId }: ReportFilters): Promise<ReportListItem[]> {
  const entryTotals = db
    .select({
      reportId: timeEntries.reportId,
      minutes: sum(timeEntries.minutes).mapWith(Number).as("draft_minutes"),
      periodStart: min(timeEntries.workDate).as("draft_period_start"),
      periodEnd: max(timeEntries.workDate).as("draft_period_end"),
    })
    .from(timeEntries)
    .groupBy(timeEntries.reportId)
    .as("entry_totals");

  const rows = await db
    .select({
      id: reports.id,
      status: reports.status,
      clientId: clients.id,
      clientName: clients.name,
      revisionPeriodStart: reportRevisions.periodStart,
      revisionPeriodEnd: reportRevisions.periodEnd,
      revisionMinutes: reportRevisions.totalMinutes,
      totalMxn: reportRevisions.totalMxn,
      sentAt: reportRevisions.sentAt,
      decidedAt: reportRevisions.decidedAt,
      draftPeriodStart: entryTotals.periodStart,
      draftPeriodEnd: entryTotals.periodEnd,
      draftMinutes: entryTotals.minutes,
    })
    .from(reports)
    .innerJoin(clients, eq(clients.id, reports.clientId))
    .leftJoin(
      reportRevisions,
      and(eq(reportRevisions.reportId, reports.id), eq(reportRevisions.revision, reports.currentRevision)),
    )
    .leftJoin(entryTotals, eq(entryTotals.reportId, reports.id))
    .where(
      and(
        status ? eq(reports.status, status) : undefined,
        clientId ? eq(reports.clientId, clientId) : undefined,
      ),
    )
    .orderBy(desc(sql`coalesce(${reportRevisions.sentAt}, ${reports.createdAt})`), desc(reports.id));

  return rows.map((row) => {
    const sent = row.sentAt !== null;
    return {
      id: row.id,
      status: row.status,
      clientId: row.clientId,
      clientName: row.clientName,
      periodStart: sent ? row.revisionPeriodStart : row.draftPeriodStart,
      periodEnd: sent ? row.revisionPeriodEnd : row.draftPeriodEnd,
      totalMinutes: (sent ? row.revisionMinutes : row.draftMinutes) ?? 0,
      totalMxn: row.totalMxn,
      sentAt: row.sentAt,
      decidedAt: row.decidedAt,
    };
  });
}
