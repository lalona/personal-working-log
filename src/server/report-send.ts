import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clients, reportRevisionItems, reportRevisions, reports, timeEntries } from "@/db/schema";
import { toDecimalHours } from "@/domain/duration";
import { isReportEditable } from "@/domain/entry-status";
import { calculateTotals, type Totals } from "@/domain/money";
import { periodOf, type DateRange } from "@/domain/reports";
import { reportEmail, type ReportEmailData } from "@/emails/report-email";
import type { RenderedEmail } from "@/emails/render";
import { getEnv } from "@/env";
import { generateToken } from "@/lib/tokens";
import { sendMail, type SendResult } from "@/lib/mailer";
import { getSettings } from "@/server/settings";
import {
  chronological,
  entryColumns,
  getRevision,
  lockEditable,
  ReportError,
  toReportEntry,
  type ReportEntry,
  type RevisionDetail,
} from "./reports";

/** The exchange rate a report is sent with. */
export type SendFx = { rate: string; date: string; source: "banxico" | "manual" };

type Client = typeof clients.$inferSelect;

/**
 * A digest of everything the preview showed: the entries and the client's details. The
 * send compares it, so what goes out is exactly what the owner saw.
 */
function fingerprintOf(client: Client, entries: ReportEntry[]): string {
  const snapshot = {
    client: [
      client.name,
      client.reviewerName,
      client.reviewerEmail,
      client.emailLanguage,
      client.jiraBaseUrl,
      client.rateUsd,
      client.ivaPercent,
    ],
    entries: entries.map((entry) => [entry.id, entry.workDate, entry.minutes, entry.description]),
  };
  return createHash("sha256").update(JSON.stringify(snapshot)).digest("base64url");
}

function totalMinutesOf(entries: { minutes: number }[]): number {
  // Minutes are integers: a plain sum is exact.
  return entries.reduce((sum, entry) => sum + entry.minutes, 0);
}

export function reviewUrl(token: string): string {
  return `${getEnv().APP_URL}/r/${token}`;
}

/** Where the preview's button points: no token exists before sending. */
const PREVIEW_TOKEN = "vista-previa";

export type SendPreview = {
  reportId: string;
  client: { name: string; reviewerName: string; reviewerEmail: string; archived: boolean };
  entryCount: number;
  period: DateRange;
  rateUsd: string;
  ivaPercent: string;
  /** Sent back with the send, which refuses if anything changed meanwhile. */
  fingerprint: string;
  /** null while there's no exchange rate (Banxico down and none typed yet). */
  fx: SendFx | null;
  totals: Totals | null;
  email: RenderedEmail | null;
};

/**
 * What sending the draft would produce now: totals and the real email, with `fx` (or
 * without amounts when there's no rate yet). Nothing is saved.
 */
export async function getSendPreview(reportId: string, fx: SendFx | null): Promise<SendPreview> {
  const [row] = await db
    .select({ report: reports, client: clients })
    .from(reports)
    .innerJoin(clients, eq(clients.id, reports.clientId))
    .where(eq(reports.id, reportId));
  if (!row) throw new ReportError("notFound");
  if (!isReportEditable(row.report.status)) throw new ReportError("notDraft");

  const entries = (
    await db
      .select(entryColumns)
      .from(timeEntries)
      .where(eq(timeEntries.reportId, reportId))
      .orderBy(...chronological)
  ).map(toReportEntry);
  const period = periodOf(entries.map((entry) => entry.workDate));
  if (!period) throw new ReportError("noEntries");

  const { client } = row;
  const totals = fx
    ? calculateTotals({
        totalMinutes: totalMinutesOf(entries),
        rateUsd: client.rateUsd,
        fxRate: fx.rate,
        ivaPercent: client.ivaPercent,
      })
    : null;
  const email =
    fx && totals
      ? await reportEmail({
          language: client.emailLanguage,
          clientName: client.name,
          reviewerName: client.reviewerName,
          ownerName: (await getSettings()).ownerName,
          jiraBaseUrl: client.jiraBaseUrl,
          periodStart: period.from,
          periodEnd: period.to,
          entries,
          rateUsd: client.rateUsd,
          fxRate: fx.rate,
          fxDate: fx.date,
          fxManual: fx.source === "manual",
          ivaPercent: client.ivaPercent,
          totals,
          reviewUrl: reviewUrl(PREVIEW_TOKEN),
        })
      : null;

  return {
    reportId,
    client: {
      name: client.name,
      reviewerName: client.reviewerName,
      reviewerEmail: client.reviewerEmail,
      archived: client.archivedAt !== null,
    },
    entryCount: entries.length,
    period,
    rateUsd: client.rateUsd,
    ivaPercent: client.ivaPercent,
    fingerprint: fingerprintOf(client, entries),
    fx,
    totals,
    email,
  };
}

/**
 * Sends a draft, or resends a report with changes requested as revision N+1 (new token,
 * new rate; the old link then says the report was updated). In one transaction: checks nothing changed since the preview, saves
 * revision N+1 with the client snapshot, the rate, the totals, the entries and a new
 * token, and marks the report sent (its entries are locked from then on). After the
 * commit, emails the reviewer. A failed email leaves the report sent, to retry.
 */
export async function sendReport({
  reportId,
  fingerprint,
  fx,
}: {
  reportId: string;
  fingerprint: string;
  fx: SendFx;
}): Promise<{ revisionId: string; email: SendResult }> {
  const revisionId = await db.transaction(async (tx) => {
    const report = await lockEditable(tx, reportId, { allowChangesRequested: true });
    const [client] = await tx.select().from(clients).where(eq(clients.id, report.clientId)).for("share");
    if (!client || client.archivedAt) throw new ReportError("clientNotAvailable");

    const entries = (
      await tx
        .select({ ...entryColumns, clientId: timeEntries.clientId })
        .from(timeEntries)
        .where(eq(timeEntries.reportId, reportId))
        .orderBy(...chronological)
        .for("update")
    ).map(({ clientId, ...entry }) => ({ ...toReportEntry(entry), clientId }));
    const period = periodOf(entries.map((entry) => entry.workDate));
    if (!period) throw new ReportError("noEntries");
    if (entries.some((entry) => entry.clientId !== client.id)) throw new ReportError("entriesUnavailable");
    if (fingerprintOf(client, entries) !== fingerprint) throw new ReportError("changedSincePreview");

    const totalMinutes = totalMinutesOf(entries);
    const totals = calculateTotals({
      totalMinutes,
      rateUsd: client.rateUsd,
      fxRate: fx.rate,
      ivaPercent: client.ivaPercent,
    });
    const revision = report.currentRevision + 1;
    const [saved] = await tx
      .insert(reportRevisions)
      .values({
        reportId,
        revision,
        token: generateToken(),
        clientName: client.name,
        reviewerName: client.reviewerName,
        reviewerEmail: client.reviewerEmail,
        emailLanguage: client.emailLanguage,
        jiraBaseUrl: client.jiraBaseUrl,
        rateUsd: client.rateUsd,
        ivaPercent: client.ivaPercent,
        fxRate: fx.rate,
        fxDate: fx.date,
        fxSource: fx.source,
        totalMinutes,
        subtotalUsd: totals.subtotalUsd,
        subtotalMxn: totals.subtotalMxn,
        ivaMxn: totals.ivaMxn,
        totalMxn: totals.totalMxn,
        periodStart: period.from,
        periodEnd: period.to,
      })
      .returning({ id: reportRevisions.id });
    if (!saved) throw new Error("Revision could not be created");

    await tx.insert(reportRevisionItems).values(
      entries.map((entry, position) => ({
        revisionId: saved.id,
        timeEntryId: entry.id,
        workDate: entry.workDate,
        minutes: entry.minutes,
        description: entry.description,
        position,
      })),
    );
    await tx
      .update(reports)
      .set({ status: "sent", currentRevision: revision })
      .where(eq(reports.id, reportId));
    return saved.id;
  });

  return { revisionId, email: await deliverRevisionEmail(revisionId) };
}

/** The report email for a saved revision: built from its snapshot, never the live data. */
export async function revisionEmailData(revision: RevisionDetail): Promise<ReportEmailData> {
  return {
    language: revision.emailLanguage,
    clientName: revision.clientName,
    reviewerName: revision.reviewerName,
    ownerName: (await getSettings()).ownerName,
    jiraBaseUrl: revision.jiraBaseUrl,
    periodStart: revision.periodStart,
    periodEnd: revision.periodEnd,
    entries: revision.items,
    rateUsd: revision.rateUsd,
    fxRate: revision.fxRate,
    fxDate: revision.fxDate,
    fxManual: revision.fxSource === "manual",
    ivaPercent: revision.ivaPercent,
    totals: {
      hours: toDecimalHours(revision.totalMinutes),
      subtotalUsd: revision.subtotalUsd,
      subtotalMxn: revision.subtotalMxn,
      ivaMxn: revision.ivaMxn,
      totalMxn: revision.totalMxn,
    },
    reviewUrl: reviewUrl(revision.token),
  };
}

/** Emails a revision to its reviewer and records whether it went out. */
export async function deliverRevisionEmail(revisionId: string): Promise<SendResult> {
  const [ref] = await db
    .select({ reportId: reportRevisions.reportId, revision: reportRevisions.revision })
    .from(reportRevisions)
    .where(eq(reportRevisions.id, revisionId));
  const revision = ref && (await getRevision(ref.reportId, ref.revision));
  if (!revision) throw new Error(`Revision ${revisionId} not found`);

  const email = await reportEmail(await revisionEmailData(revision));
  const result = await sendMail({ kind: "report", revisionId, to: revision.reviewerEmail, ...email });
  if (result.status === "sent") {
    await db.update(reportRevisions).set({ emailSentOk: true }).where(eq(reportRevisions.id, revisionId));
  }
  return result;
}

/**
 * "Reintentar envío": sends the pending report's email again when the first attempt
 * failed. Same revision and link. Does nothing if it already went out.
 */
export async function retryReportEmail(reportId: string): Promise<SendResult> {
  const [row] = await db
    .select({
      status: reports.status,
      revisionId: reportRevisions.id,
      emailSentOk: reportRevisions.emailSentOk,
    })
    .from(reports)
    .leftJoin(
      reportRevisions,
      and(eq(reportRevisions.reportId, reports.id), eq(reportRevisions.revision, reports.currentRevision)),
    )
    .where(eq(reports.id, reportId));
  if (!row) throw new ReportError("notFound");
  if (row.status !== "sent" || !row.revisionId) throw new ReportError("notPending");
  if (row.emailSentOk) return { status: "sent" };
  return deliverRevisionEmail(row.revisionId);
}
