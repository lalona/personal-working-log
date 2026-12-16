import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { reportRevisions, reports } from "@/db/schema";
import { isWellFormedToken, type DecisionInput } from "@/domain/decision";
import { toDecimalHours } from "@/domain/duration";
import type { EmailLanguage } from "@/domain/format";
import { ownerDecisionEmail } from "@/emails/owner-decision-email";
import { getEnv } from "@/env";
import { sendMail } from "@/lib/mailer";
import { getRevision, type RevisionDetail } from "./reports";
import { getSettings } from "./settings";

/**
 * What a review link shows. An unknown token and a cancelled report look the same, so the
 * page reveals nothing about which reports exist.
 */
export type ReviewState =
  | { kind: "invalid" }
  | { kind: "updated"; language: EmailLanguage }
  | { kind: "pending" | "decided"; reportId: string; revision: RevisionDetail };

export async function getReviewState(token: string): Promise<ReviewState> {
  if (!isWellFormedToken(token)) return { kind: "invalid" };
  const [row] = await db
    .select({
      reportId: reportRevisions.reportId,
      revision: reportRevisions.revision,
      revisionStatus: reportRevisions.status,
      language: reportRevisions.emailLanguage,
      reportStatus: reports.status,
      currentRevision: reports.currentRevision,
    })
    .from(reportRevisions)
    .innerJoin(reports, eq(reports.id, reportRevisions.reportId))
    .where(eq(reportRevisions.token, token));
  if (!row || row.revisionStatus === "cancelled" || row.reportStatus === "cancelled")
    return { kind: "invalid" };
  if (row.revision !== row.currentRevision) return { kind: "updated", language: row.language };

  const revision = await getRevision(row.reportId, row.revision);
  if (!revision) return { kind: "invalid" };
  return { kind: revision.status === "sent" ? "pending" : "decided", reportId: row.reportId, revision };
}

/** Records the reviewer's first visit. Later visits keep the first time. */
export async function markOpened(revisionId: string): Promise<void> {
  await db
    .update(reportRevisions)
    .set({ firstOpenedAt: new Date() })
    .where(and(eq(reportRevisions.id, revisionId), isNull(reportRevisions.firstOpenedAt)));
}

/** Why a decision wasn't recorded. */
export type ReviewErrorCode =
  /** Unknown token, or the report was cancelled. */
  | "invalid"
  /** A newer revision was sent: this link is out of date. */
  | "updated"
  /** Someone already decided (for example a double submit). */
  | "alreadyDecided";

export class ReviewError extends Error {
  constructor(readonly code: ReviewErrorCode) {
    super(`Decision refused: ${code}`);
    this.name = "ReviewError";
  }
}

/**
 * Records the reviewer's decision on the whole report, once. In a transaction: locks the
 * report, checks this is its current revision and still pending, then updates the revision
 * only if its status is still "sent" (so a double submit or a cancel racing it can't both
 * win). Afterwards emails the owner. Throws ReviewError when nothing was recorded.
 */
export async function decideReview({
  token,
  input,
  ip,
  userAgent,
}: {
  token: string;
  input: DecisionInput;
  ip: string | null;
  userAgent: string | null;
}): Promise<void> {
  if (!isWellFormedToken(token)) throw new ReviewError("invalid");
  const decidedAt = new Date();

  const decided = await db.transaction(async (tx) => {
    const [found] = await tx
      .select({
        id: reportRevisions.id,
        reportId: reportRevisions.reportId,
        revision: reportRevisions.revision,
      })
      .from(reportRevisions)
      .where(eq(reportRevisions.token, token));
    if (!found) throw new ReviewError("invalid");

    const [report] = await tx.select().from(reports).where(eq(reports.id, found.reportId)).for("update");
    if (!report || report.status === "cancelled") throw new ReviewError("invalid");
    if (report.currentRevision !== found.revision) throw new ReviewError("updated");

    const [updated] = await tx
      .update(reportRevisions)
      .set({
        status: input.decision,
        decidedAt,
        decisionByName: input.name,
        decisionComment: input.comment,
        decisionIp: ip,
        decisionUserAgent: userAgent?.slice(0, 500) ?? null,
      })
      .where(and(eq(reportRevisions.id, found.id), eq(reportRevisions.status, "sent")))
      .returning({ id: reportRevisions.id });
    if (!updated) throw new ReviewError(report.status === "sent" ? "invalid" : "alreadyDecided");

    await tx.update(reports).set({ status: input.decision }).where(eq(reports.id, report.id));
    return found;
  });

  await notifyOwner(decided.reportId, decided.revision);
}

/** Emails the owner the decision (requirements §4.9). A failure is logged, not thrown. */
async function notifyOwner(reportId: string, revisionNumber: number): Promise<void> {
  const revision = await getRevision(reportId, revisionNumber);
  if (!revision?.decidedAt || (revision.status !== "approved" && revision.status !== "changes_requested"))
    return;
  const { APP_URL, OWNER_EMAIL } = getEnv();
  const { timezone } = await getSettings();
  const email = await ownerDecisionEmail({
    decision: revision.status,
    reviewerName: revision.decisionByName ?? revision.reviewerName,
    comment: revision.decisionComment,
    clientName: revision.clientName,
    periodStart: revision.periodStart,
    periodEnd: revision.periodEnd,
    hours: toDecimalHours(revision.totalMinutes),
    totalMxn: revision.totalMxn,
    decidedAt: revision.decidedAt,
    timeZone: timezone,
    reportUrl: `${APP_URL}/reportes/${reportId}`,
  });
  await sendMail({ kind: "owner_decision", revisionId: revision.id, to: OWNER_EMAIL, ...email });
}
