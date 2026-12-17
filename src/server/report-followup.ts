import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { emailLog, reportRevisions, reports, timeEntries } from "@/db/schema";
import { toDecimalHours } from "@/domain/duration";
import { reminderEmail } from "@/emails/reminder-email";
import { sendMail, type SendResult } from "@/lib/mailer";
import { deliverRevisionEmail, reviewUrl } from "./report-send";
import { getRevision, ReportError, type RevisionDetail } from "./reports";
import { getSettings } from "./settings";

/** The pending report's current revision. Throws unless the report is sent and waiting. */
async function pendingRevision(reportId: string): Promise<RevisionDetail> {
  const [report] = await db
    .select({ status: reports.status, currentRevision: reports.currentRevision })
    .from(reports)
    .where(eq(reports.id, reportId));
  if (!report) throw new ReportError("notFound");
  if (report.status !== "sent") throw new ReportError("notPending");
  const revision = await getRevision(reportId, report.currentRevision);
  if (!revision) throw new ReportError("notPending");
  return revision;
}

/** "Reenviar correo": the same report email and link again. Logged like any send. */
export async function resendReportEmail(reportId: string): Promise<SendResult> {
  const revision = await pendingRevision(reportId);
  return deliverRevisionEmail(revision.id);
}

/** Emails the reviewer a short reminder with the revision's link. Logged as `reminder`. */
async function deliverReminder(revision: RevisionDetail, ownerName: string): Promise<SendResult> {
  const email = await reminderEmail({
    language: revision.emailLanguage,
    clientName: revision.clientName,
    reviewerName: revision.reviewerName,
    ownerName,
    periodStart: revision.periodStart,
    periodEnd: revision.periodEnd,
    hours: toDecimalHours(revision.totalMinutes),
    totalMxn: revision.totalMxn,
    reviewUrl: reviewUrl(revision.token),
  });
  return sendMail({ kind: "reminder", revisionId: revision.id, to: revision.reviewerEmail, ...email });
}

/**
 * "Enviar recordatorio": a short reminder with the same link. When delivered, counts it
 * on the revision, so the automatic reminder is skipped for that revision.
 */
export async function sendReportReminder(reportId: string): Promise<SendResult> {
  const revision = await pendingRevision(reportId);
  const result = await deliverReminder(revision, (await getSettings()).ownerName);
  if (result.status === "sent") {
    await db
      .update(reportRevisions)
      .set({ remindersSent: sql`${reportRevisions.remindersSent} + 1`, lastReminderAt: new Date() })
      .where(eq(reportRevisions.id, revision.id));
  }
  return result;
}

export interface ReminderRun {
  /** Revisions whose reminder was delivered. */
  sent: number;
  /** Revisions whose reminder failed; they are tried again on the next run. */
  failed: number;
}

/**
 * The daily job: one reminder for each pending revision whose email was delivered, that
 * got no reminder yet, and that was sent more than `reminder_after_days` days before `now`.
 *
 * Each revision is claimed (`reminders_sent` 0 → 1) before its email goes out, so a second
 * run, even a concurrent one, never sends a duplicate. A failed email gives the claim back.
 */
export async function sendDueReminders(now: Date = new Date()): Promise<ReminderRun> {
  const settings = await getSettings();
  const cutoff = new Date(now.getTime() - settings.reminderAfterDays * 24 * 60 * 60 * 1000);
  const due = await db
    .select({
      id: reportRevisions.id,
      reportId: reportRevisions.reportId,
      revision: reportRevisions.revision,
    })
    .from(reportRevisions)
    .innerJoin(
      reports,
      and(eq(reports.id, reportRevisions.reportId), eq(reports.currentRevision, reportRevisions.revision)),
    )
    .where(
      and(
        eq(reports.status, "sent"),
        eq(reportRevisions.status, "sent"),
        eq(reportRevisions.remindersSent, 0),
        eq(reportRevisions.emailSentOk, true),
        lte(reportRevisions.sentAt, cutoff),
      ),
    )
    .orderBy(asc(reportRevisions.sentAt));

  const run: ReminderRun = { sent: 0, failed: 0 };
  for (const candidate of due) {
    const [claimed] = await db
      .update(reportRevisions)
      .set({ remindersSent: 1, lastReminderAt: now })
      .where(
        and(
          eq(reportRevisions.id, candidate.id),
          eq(reportRevisions.status, "sent"),
          eq(reportRevisions.remindersSent, 0),
        ),
      )
      .returning({ id: reportRevisions.id });
    if (!claimed) continue;

    const revision = await getRevision(candidate.reportId, candidate.revision);
    const result = revision
      ? await deliverReminder(revision, settings.ownerName)
      : ({ status: "failed", error: "Revision not found" } satisfies SendResult);
    if (result.status === "sent") {
      run.sent += 1;
    } else {
      run.failed += 1;
      await db
        .update(reportRevisions)
        .set({ remindersSent: 0, lastReminderAt: null })
        .where(and(eq(reportRevisions.id, candidate.id), eq(reportRevisions.remindersSent, 1)));
    }
  }
  return run;
}

/**
 * "Cancelar reporte": only while pending. The report and its revision become cancelled,
 * so the link stops working, and the entries go back to unsent. The revision keeps its
 * snapshot for the history.
 */
export async function cancelReport(reportId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [report] = await tx.select().from(reports).where(eq(reports.id, reportId)).for("update");
    if (!report) throw new ReportError("notFound");
    if (report.status !== "sent") throw new ReportError("notPending");

    // Only a revision still waiting for its reviewer: a decision that got in first wins.
    const cancelled = await tx
      .update(reportRevisions)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(reportRevisions.reportId, reportId),
          eq(reportRevisions.revision, report.currentRevision),
          eq(reportRevisions.status, "sent"),
        ),
      )
      .returning({ id: reportRevisions.id });
    if (cancelled.length === 0) throw new ReportError("notPending");

    await tx.update(reports).set({ status: "cancelled" }).where(eq(reports.id, reportId));
    await tx.update(timeEntries).set({ reportId: null }).where(eq(timeEntries.reportId, reportId));
  });
}

export type EmailLogRow = typeof emailLog.$inferSelect;

/** Every revision of a report (newest first) and every email about it (newest first). */
export async function getReportHistory(reportId: string) {
  const revisions = await db
    .select()
    .from(reportRevisions)
    .where(eq(reportRevisions.reportId, reportId))
    .orderBy(desc(reportRevisions.revision));
  const emails =
    revisions.length === 0
      ? []
      : await db
          .select()
          .from(emailLog)
          .where(
            inArray(
              emailLog.revisionId,
              revisions.map((revision) => revision.id),
            ),
          )
          .orderBy(desc(emailLog.createdAt));
  return { revisions, emails };
}
