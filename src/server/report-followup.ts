import { and, desc, eq, inArray, sql } from "drizzle-orm";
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

/**
 * "Enviar recordatorio": a short reminder with the same link. When delivered, counts it
 * on the revision (the automatic reminders of Phase 11 use the same count).
 */
export async function sendReportReminder(reportId: string): Promise<SendResult> {
  const revision = await pendingRevision(reportId);
  const email = await reminderEmail({
    language: revision.emailLanguage,
    clientName: revision.clientName,
    reviewerName: revision.reviewerName,
    ownerName: (await getSettings()).ownerName,
    periodStart: revision.periodStart,
    periodEnd: revision.periodEnd,
    hours: toDecimalHours(revision.totalMinutes),
    totalMxn: revision.totalMxn,
    reviewUrl: reviewUrl(revision.token),
  });
  const result = await sendMail({
    kind: "reminder",
    revisionId: revision.id,
    to: revision.reviewerEmail,
    ...email,
  });
  if (result.status === "sent") {
    await db
      .update(reportRevisions)
      .set({ remindersSent: sql`${reportRevisions.remindersSent} + 1`, lastReminderAt: new Date() })
      .where(eq(reportRevisions.id, revision.id));
  }
  return result;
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
